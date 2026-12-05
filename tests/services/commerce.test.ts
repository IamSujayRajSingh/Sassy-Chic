import { describe, expect, it } from 'vitest';
import { quote, placeOrder } from '../../shared/services/checkout';
import { startPayment, verifyPayment, settlePaid, handleRazorpayWebhook, expireReservations, reportPaymentFailure } from '../../shared/services/payments';
import { getOrder, trackOrder, adminOrderAction, requestReturn, adminUpdateReturn } from '../../shared/services/orders';
import { hmacSha256Hex, ServiceError } from '../../shared/services/context';
import type { ProductVariant, Order, Coupon } from '../../shared/types';
import { address, checkout, createEnv, customerA, customerB, guest, superAdmin, support, variantWithStock } from './helpers';

const expectError = async (p: Promise<unknown>, code: ServiceError['code']) => {
  await expect(p).rejects.toSatisfy((e: unknown) => e instanceof ServiceError && e.code === code);
};

describe('server-side pricing', () => {
  it('ignores prices sent by the browser and uses database prices', async () => {
    const env = await createEnv();
    const v = variantWithStock(2);
    const q = await quote(env.ctx, guest, { lines: [{ productId: v.productId, variantId: v.id, quantity: 2, unitPricePaise: 1, sellingPricePaise: 1 }] });
    expect(q.lines[0]?.unitPricePaise).toBe(v.sellingPricePaise);
    expect(q.subtotalPaise).toBe(v.sellingPricePaise * 2);
  });

  it('rejects an order whose expected total does not match the server total (forged price)', async () => {
    const env = await createEnv();
    const v = variantWithStock(1);
    await expectError(
      placeOrder(env.ctx, guest, {
        idempotencyKey: crypto.randomUUID(), lines: [{ productId: v.productId, variantId: v.id, quantity: 1 }], paymentMethod: 'cod',
        customer: { name: 'Mallory', email: 'm@example.com', phone: '9876543210' }, shippingAddress: address, billingSameAsShipping: true,
        expectedTotalPaise: 100, consent: { analytics: false, marketing: false, whatsapp: false }, attribution: {},
      }),
      'aborted',
    );
  });

  it('applies SASSY10 and rejects unknown coupons', async () => {
    const env = await createEnv();
    const v = variantWithStock(1);
    const ok = await quote(env.ctx, guest, { lines: [{ productId: v.productId, variantId: v.id, quantity: 1 }], couponCode: 'sassy10', email: 'x@example.com' });
    expect(ok.couponCode).toBe('SASSY10');
    expect(ok.couponDiscountPaise).toBe(Math.floor((v.sellingPricePaise * 10 + 50) / 100));
    const bad = await quote(env.ctx, guest, { lines: [{ productId: v.productId, variantId: v.id, quantity: 1 }], couponCode: 'FREEMONEY' });
    expect(bad.couponCode).toBeNull();
    expect(bad.couponDiscountPaise).toBe(0);
    expect(bad.couponMessage).toMatch(/not valid/);
  });

  it('enforces the per-customer coupon limit', async () => {
    const env = await createEnv();
    const v = variantWithStock(3);
    await checkout(env, customerA, { variantId: v.id, productId: v.productId, coupon: 'SASSY10' });
    // A second redemption is refused by the server even if the browser submits the code again.
    await expectError(checkout(env, customerA, { variantId: v.id, productId: v.productId, coupon: 'SASSY10' }), 'failed-precondition');
    const q = await quote(env.ctx, customerA, { lines: [{ productId: v.productId, variantId: v.id, quantity: 1 }], couponCode: 'SASSY10' });
    expect(q.couponCode).toBeNull();
    expect(q.couponMessage).toMatch(/already used/);
  });
});

describe('inventory', () => {
  it('rejects orders for unavailable stock', async () => {
    const env = await createEnv();
    const out = (await env.db.query<ProductVariant>('productVariants', { where: [['availableStock', '==', 0]], limit: 1 }))[0]!;
    await expectError(checkout(env, guest, { variantId: out.id, productId: out.productId }), 'failed-precondition');
  });

  it('does not oversell under concurrent checkouts', async () => {
    const env = await createEnv();
    const v = variantWithStock(3);
    await env.db.update('productVariants', v.id, { availableStock: 3, reservedStock: 0 });
    const q = await quote(env.ctx, guest, { lines: [{ productId: v.productId, variantId: v.id, quantity: 1 }], pin: address.pin, paymentMethod: 'razorpay' });
    const attempts = Array.from({ length: 8 }, (_, i) =>
      placeOrder(env.ctx, guest, {
        idempotencyKey: crypto.randomUUID(), lines: [{ productId: v.productId, variantId: v.id, quantity: 1 }], paymentMethod: 'razorpay',
        customer: { name: 'Buyer', email: `buyer${i}@example.com`, phone: '9876543210' }, shippingAddress: address, billingSameAsShipping: true,
        expectedTotalPaise: q.totalPaise, consent: { analytics: false, marketing: false, whatsapp: false }, attribution: {},
      }),
    );
    const results = await Promise.allSettled(attempts);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(3);
    const after = await env.db.get<ProductVariant>('productVariants', v.id);
    expect(after?.reservedStock).toBe(3);
    expect(after?.availableStock).toBe(3);
  });

  it('releases expired reservations and restores coupon usage', async () => {
    const env = await createEnv();
    const v = variantWithStock(2);
    const before = await env.db.get<ProductVariant>('productVariants', v.id);
    const order = await checkout(env, guest, { variantId: v.id, productId: v.productId, method: 'razorpay', coupon: 'SASSY10', email: 'exp@example.com' });
    expect((await env.db.get<ProductVariant>('productVariants', v.id))?.reservedStock).toBe((before?.reservedStock ?? 0) + 1);
    expect((await env.db.get<Coupon>('coupons', 'SASSY10'))?.usedCount).toBe(1);
    env.clock.now += 31 * 60_000;
    expect(await expireReservations(env.ctx)).toBe(1);
    const after = await env.db.get<ProductVariant>('productVariants', v.id);
    expect(after?.reservedStock).toBe(before?.reservedStock);
    expect(after?.availableStock).toBe(before?.availableStock);
    expect((await env.db.get<Order>('orders', order.orderId))?.orderStatus).toBe('expired');
    expect((await env.db.get<Coupon>('coupons', 'SASSY10'))?.usedCount).toBe(0);
    expect(await expireReservations(env.ctx)).toBe(0); // idempotent
  });
});

describe('guest checkout and order access', () => {
  it('places a COD guest order, commits stock and allows token-based access only', async () => {
    const env = await createEnv();
    const v = variantWithStock(2);
    const res = await checkout(env, guest, { variantId: v.id, productId: v.productId, method: 'cod', email: 'g@example.com' });
    expect(res.guestToken).toBeTruthy();
    const after = await env.db.get<ProductVariant>('productVariants', v.id);
    expect(after?.availableStock).toBe(v.availableStock - 1);
    const order = await getOrder(env.ctx, guest, { orderId: res.orderId, guestToken: res.guestToken! });
    expect(order.orderStatus).toBe('placed');
    expect(order.paymentStatus).toBe('cod_pending');
    expect('guestTokenHash' in order).toBe(false);
    await expectError(getOrder(env.ctx, guest, { orderId: res.orderId, guestToken: 'wrong' }), 'not-found');
    await expectError(getOrder(env.ctx, customerB, { orderId: res.orderId }), 'not-found');
  });

  it("prevents a customer from reading another customer's order", async () => {
    const env = await createEnv();
    const v = variantWithStock(1);
    const res = await checkout(env, customerA, { variantId: v.id, productId: v.productId });
    await expect(getOrder(env.ctx, customerA, { orderId: res.orderId })).resolves.toBeTruthy();
    await expectError(getOrder(env.ctx, customerB, { orderId: res.orderId }), 'not-found');
  });

  it('is idempotent for retried submissions', async () => {
    const env = await createEnv();
    const v = variantWithStock(2);
    const key = crypto.randomUUID();
    const a = await checkout(env, customerA, { variantId: v.id, productId: v.productId, key });
    const b = await checkout(env, customerA, { variantId: v.id, productId: v.productId, key });
    expect(b.orderId).toBe(a.orderId);
    expect((await env.db.get<ProductVariant>('productVariants', v.id))?.availableStock).toBe(v.availableStock - 1);
  });

  it('tracks an order only with matching contact details', async () => {
    const env = await createEnv();
    const v = variantWithStock(1);
    const res = await checkout(env, guest, { variantId: v.id, productId: v.productId, email: 'track@example.com' });
    const t = await trackOrder(env.ctx, { orderNumber: res.orderNumber, contact: 'track@example.com' });
    expect(t.number).toBe(res.orderNumber);
    expect(JSON.stringify(t)).not.toContain('560001');
    await expectError(trackOrder(env.ctx, { orderNumber: res.orderNumber, contact: 'someone@else.com' }), 'not-found');
  });
});

describe('payments', () => {
  async function paidFlow() {
    const env = await createEnv();
    const v = variantWithStock(2);
    const res = await checkout(env, guest, { variantId: v.id, productId: v.productId, method: 'razorpay', email: 'pay@example.com' });
    const start = await startPayment(env.ctx, guest, { orderId: res.orderId, guestToken: res.guestToken! });
    return { env, v, res, start };
  }

  it('marks an order paid only after signature and server-side confirmation', async () => {
    const { env, v, res, start } = await paidFlow();
    expect(start.amountPaise).toBe(res.totalPaise);
    const sim = await env.payments.simulate(start.providerOrderId, start.amountPaise, 'success');
    await verifyPayment(env.ctx, guest, { orderId: res.orderId, guestToken: res.guestToken!, ...sim });
    const order = await env.db.get<Order>('orders', res.orderId);
    expect(order?.paymentStatus).toBe('paid');
    expect(order?.orderStatus).toBe('placed');
    const after = await env.db.get<ProductVariant>('productVariants', v.id);
    expect(after?.availableStock).toBe(v.availableStock - 1);
    expect(after?.reservedStock).toBe(v.reservedStock);
  });

  it('rejects a forged payment signature', async () => {
    const { env, res, start } = await paidFlow();
    const sim = await env.payments.simulate(start.providerOrderId, start.amountPaise, 'success');
    await expectError(verifyPayment(env.ctx, guest, { orderId: res.orderId, guestToken: res.guestToken!, ...sim, razorpay_signature: 'a'.repeat(64) }), 'permission-denied');
    expect((await env.db.get<Order>('orders', res.orderId))?.paymentStatus).toBe('pending');
  });

  it('records failed payments without marking the order paid and allows retry', async () => {
    const { env, res, start } = await paidFlow();
    const sim = await env.payments.simulate(start.providerOrderId, start.amountPaise, 'failure');
    await verifyPayment(env.ctx, guest, { orderId: res.orderId, guestToken: res.guestToken!, ...sim });
    await reportPaymentFailure(env.ctx, guest, { orderId: res.orderId, guestToken: res.guestToken!, reason: 'Customer closed the payment window' });
    let order = await env.db.get<Order>('orders', res.orderId);
    expect(order?.paymentStatus).toBe('failed');
    expect(order?.orderStatus).toBe('pending_payment');
    const retry = await startPayment(env.ctx, guest, { orderId: res.orderId, guestToken: res.guestToken! });
    const ok = await env.payments.simulate(retry.providerOrderId, retry.amountPaise, 'success');
    await verifyPayment(env.ctx, guest, { orderId: res.orderId, guestToken: res.guestToken!, ...ok });
    order = await env.db.get<Order>('orders', res.orderId);
    expect(order?.paymentStatus).toBe('paid');
  });

  it('verifies webhook signatures and ignores replayed webhooks (no double stock deduction)', async () => {
    const { env, v, res, start } = await paidFlow();
    const secret = 'whsec_test';
    const body = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_WEBHOOK123456', order_id: start.providerOrderId, status: 'captured', amount: start.amountPaise, method: 'upi', notes: { orderId: res.orderId } } } } });
    const sig = await hmacSha256Hex(secret, body);
    await expectError(handleRazorpayWebhook(env.ctx, { rawBody: body, signature: 'f'.repeat(64), secret, eventId: 'evt_1' }), 'permission-denied');
    const first = await handleRazorpayWebhook(env.ctx, { rawBody: body, signature: sig, secret, eventId: 'evt_1' });
    const replay = await handleRazorpayWebhook(env.ctx, { rawBody: body, signature: sig, secret, eventId: 'evt_1' });
    const dupDifferentId = await handleRazorpayWebhook(env.ctx, { rawBody: body, signature: sig, secret, eventId: 'evt_2' });
    expect(first.status).toBe('processed');
    expect(replay.status).toBe('duplicate');
    expect(dupDifferentId).toMatchObject({ status: 'processed', outcome: 'already_paid' });
    const after = await env.db.get<ProductVariant>('productVariants', v.id);
    expect(after?.availableStock).toBe(v.availableStock - 1);
  });

  it('never resurrects or oversells when payment arrives after the reservation expired and stock is gone', async () => {
    const env = await createEnv();
    const v = variantWithStock(1);
    await env.db.update('productVariants', v.id, { availableStock: 1, reservedStock: 0 });
    const res = await checkout(env, guest, { variantId: v.id, productId: v.productId, method: 'razorpay', email: 'late@example.com' });
    const start = await startPayment(env.ctx, guest, { orderId: res.orderId, guestToken: res.guestToken! });
    env.clock.now += 40 * 60_000;
    await expireReservations(env.ctx);
    await checkout(env, guest, { variantId: v.id, productId: v.productId, method: 'cod', email: 'other@example.com' }); // takes the last unit
    const outcome = await settlePaid(env.ctx, res.orderId, { id: 'pay_LATE1234567', orderId: start.providerOrderId, status: 'captured', amountPaise: start.amountPaise, method: 'card' }, 'webhook');
    expect(outcome).toBe('paid_after_expiry');
    const order = await env.db.get<Order>('orders', res.orderId);
    expect(order?.orderStatus).toBe('cancelled');
    expect(order?.paymentStatus).toBe('refund_pending');
    expect((await env.db.get<ProductVariant>('productVariants', v.id))?.availableStock).toBe(0);
  });
});

describe('admin authorisation and workflows', () => {
  it('denies admin operations to customers and limits support staff', async () => {
    const env = await createEnv();
    const v = variantWithStock(1);
    const res = await checkout(env, customerA, { variantId: v.id, productId: v.productId });
    await expectError(adminOrderAction(env.ctx, customerA, { action: 'confirm', orderId: res.orderId }), 'permission-denied');
    await expectError(adminOrderAction(env.ctx, support, { action: 'refund', orderId: res.orderId, amountPaise: 100, reason: 'test' }), 'permission-denied');
    await expect(adminOrderAction(env.ctx, support, { action: 'note', orderId: res.orderId, text: 'Called customer' })).resolves.toBeTruthy();
  });

  it('runs COD fulfilment, delivery, return and refund with stock restored', async () => {
    const env = await createEnv();
    const v = variantWithStock(2);
    const res = await checkout(env, customerA, { variantId: v.id, productId: v.productId });
    await adminOrderAction(env.ctx, superAdmin, { action: 'confirm', orderId: res.orderId });
    await adminOrderAction(env.ctx, superAdmin, { action: 'create_shipment', orderId: res.orderId, manual: { courier: 'Test Courier', awb: 'AWB12345', trackingUrl: '' } });
    await expectError(adminOrderAction(env.ctx, superAdmin, { action: 'fulfilment', orderId: res.orderId, status: 'delivered', note: '' }), 'failed-precondition');
    await adminOrderAction(env.ctx, superAdmin, { action: 'fulfilment', orderId: res.orderId, status: 'in_transit', note: '' });
    await adminOrderAction(env.ctx, superAdmin, { action: 'fulfilment', orderId: res.orderId, status: 'delivered', note: '' });
    await adminOrderAction(env.ctx, superAdmin, { action: 'cod_collected', orderId: res.orderId });
    let order = await env.db.get<Order>('orders', res.orderId);
    expect(order?.orderStatus).toBe('delivered');
    expect(order?.paymentStatus).toBe('cod_collected');
    // New orders follow the 1 Dec 2026 policy: change-of-mind returns are exchanges; damaged items are reviewed.
    expect(order?.returnPolicy).toEqual({ version: '2026-12-01', returnDays: 7, exchangeDays: 7, changeOfMindRefunds: false });
    await expectError(requestReturn(env.ctx, customerA, { orderId: res.orderId, type: 'return', lines: [{ variantId: v.id, quantity: 1, reason: 'Changed my mind' }] }), 'failed-precondition');
    const ret = await requestReturn(env.ctx, customerA, { orderId: res.orderId, type: 'issue', lines: [{ variantId: v.id, quantity: 1, reason: 'Arrived with a torn seam' }] });
    await expectError(requestReturn(env.ctx, customerA, { orderId: res.orderId, type: 'issue', lines: [{ variantId: v.id, quantity: 1, reason: 'Again' }] }), 'invalid-argument');
    await adminUpdateReturn(env.ctx, superAdmin, { returnId: ret.id, status: 'approved' });
    await adminUpdateReturn(env.ctx, superAdmin, { returnId: ret.id, status: 'received' });
    expect((await env.db.get<ProductVariant>('productVariants', v.id))?.availableStock).toBe(v.availableStock);
    await adminUpdateReturn(env.ctx, superAdmin, { returnId: ret.id, status: 'refunded', refundPaise: order!.totalPaise });
    order = await env.db.get<Order>('orders', res.orderId);
    expect(order?.paymentStatus).toBe('refunded');
    expect(order?.refundedPaise).toBe(order?.totalPaise);
    await expectError(adminOrderAction(env.ctx, superAdmin, { action: 'refund', orderId: res.orderId, amountPaise: 100, reason: 'double refund' }), 'invalid-argument');
    const audits = await env.db.query('auditLogs', {});
    expect(audits.length).toBeGreaterThan(3);
  });

  it('cancels a prepaid order before shipment, restocks, and flags refund', async () => {
    const env = await createEnv();
    const v = variantWithStock(2);
    const res = await checkout(env, customerA, { variantId: v.id, productId: v.productId, method: 'razorpay' });
    const start = await startPayment(env.ctx, customerA, { orderId: res.orderId });
    const sim = await env.payments.simulate(start.providerOrderId, start.amountPaise, 'success');
    await verifyPayment(env.ctx, customerA, { orderId: res.orderId, ...sim });
    await adminOrderAction(env.ctx, superAdmin, { action: 'cancel', orderId: res.orderId, reason: 'Customer request' });
    const order = await env.db.get<Order>('orders', res.orderId);
    expect(order?.orderStatus).toBe('cancelled');
    expect(order?.paymentStatus).toBe('refund_pending');
    expect((await env.db.get<ProductVariant>('productVariants', v.id))?.availableStock).toBe(v.availableStock);
  });
});
