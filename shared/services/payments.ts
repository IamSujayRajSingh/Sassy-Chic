import { z } from 'zod';
import { applyStock, StockError } from '../inventory';
import { assertTransition, PAYMENT_TRANSITIONS } from '../order-state';
import { firstError, id as idSchema, razorpayVerification } from '../schemas';
import type { Order, Product, ProductVariant, StatusEvent } from '../types';
import type { Tx } from './db';
import { AlreadyExistsError } from './db';
import { fail, hmacSha256Hex, safeEqualHex, type Actor, type ProviderPayment, type ServiceContext } from './context';
import { recordSale, type CustomerStats } from './checkout';
import { enqueueNotification } from './notifications';
import { loadOwnedOrder } from './orders';

type StoredOrder = Order & { customerKey?: string; couponRedemptionId?: string | null; paymentId?: string };
interface Reservation {
  orderId: string;
  state: 'active' | 'committed' | 'released';
  expiresAt: number;
  lines: { variantId: string; quantity: number }[];
}

const startSchema = z.object({ orderId: idSchema, guestToken: z.string().max(128).optional() });

/** Creates (or reuses) the Razorpay order for an unpaid checkout. Amount always comes from the stored order. */
export async function startPayment(ctx: ServiceContext, actor: Actor, raw: unknown) {
  const parsed = startSchema.safeParse(raw);
  if (!parsed.success) fail('invalid-argument', firstError(parsed.error));
  const order = await loadOwnedOrder(ctx, actor, parsed.data.orderId, parsed.data.guestToken);
  if (order.paymentMethod !== 'razorpay') fail('failed-precondition', 'This order does not need online payment.');
  if (order.paymentStatus === 'paid') fail('failed-precondition', 'This order is already paid.');
  if (order.orderStatus !== 'pending_payment') fail('failed-precondition', 'This payment window has closed. Please place the order again.');
  const reservation = await ctx.db.get<Reservation>('inventoryReservations', order.id);
  if (!reservation || reservation.state !== 'active' || reservation.expiresAt <= ctx.now()) fail('failed-precondition', 'Your reserved items have been released. Please place the order again.');

  let providerOrderId = order.razorpayOrderId;
  if (!providerOrderId) {
    const created = await ctx.payments.createOrder({ amountPaise: order.totalPaise, receipt: order.number, notes: { orderId: order.id, orderNumber: order.number } });
    providerOrderId = created.providerOrderId;
    await ctx.db.transaction(async (tx) => {
      const current = await tx.get<StoredOrder>('orders', order.id);
      if (current?.razorpayOrderId) {
        providerOrderId = current.razorpayOrderId; // another request won the race; reuse it
        return;
      }
      tx.update('orders', order.id, { razorpayOrderId: providerOrderId, updatedAt: ctx.now() });
      tx.set('payments', providerOrderId as string, { orderId: order.id, provider: ctx.payments.name, providerOrderId, amountPaise: order.totalPaise, status: 'created', createdAt: ctx.now() });
    });
  }
  return {
    provider: ctx.payments.name,
    testMode: ctx.payments.testMode,
    keyId: ctx.payments.publicKeyId(),
    providerOrderId: providerOrderId as string,
    amountPaise: order.totalPaise,
    currency: 'INR' as const,
    orderNumber: order.number,
    prefill: { name: order.customer.name, email: order.customer.email, contact: order.customer.phone },
  };
}

/**
 * Called by the browser after Razorpay Checkout returns. The signature proves the response came from
 * Razorpay, and the payment status is then confirmed server-to-server before the order is marked paid.
 */
export async function verifyPayment(ctx: ServiceContext, actor: Actor, raw: unknown) {
  const parsed = razorpayVerification.safeParse(raw);
  if (!parsed.success) fail('invalid-argument', firstError(parsed.error));
  const d = parsed.data;
  const order = await loadOwnedOrder(ctx, actor, d.orderId, d.guestToken);
  if (!order.razorpayOrderId || order.razorpayOrderId !== d.razorpay_order_id) fail('failed-precondition', 'Payment does not match this order.');
  const valid = await ctx.payments.verifyCheckoutSignature({ providerOrderId: d.razorpay_order_id, paymentId: d.razorpay_payment_id, signature: d.razorpay_signature });
  if (!valid) fail('permission-denied', 'Payment verification failed.');
  const payment = await ctx.payments.fetchPayment(d.razorpay_payment_id);
  if (payment.orderId !== order.razorpayOrderId) fail('failed-precondition', 'Payment does not match this order.');
  if (payment.amountPaise !== order.totalPaise) fail('failed-precondition', 'Payment amount does not match the order total.');
  if (payment.status === 'captured') await settlePaid(ctx, order.id, payment, 'checkout_callback');
  else if (payment.status === 'authorized') await markAuthorized(ctx, order.id, payment);
  else if (payment.status === 'failed') await markFailed(ctx, order.id, 'Payment failed at the bank', 'checkout_callback');
  return { orderId: order.id, status: payment.status };
}

export async function markAuthorized(ctx: ServiceContext, orderId: string, payment: ProviderPayment) {
  await ctx.db.transaction(async (tx) => {
    const o = await tx.get<StoredOrder>('orders', orderId);
    if (!o || o.paymentStatus === 'paid' || o.paymentStatus === 'authorized') return;
    tx.update('orders', orderId, { paymentStatus: 'authorized', paymentId: payment.id, updatedAt: ctx.now(), history: [...o.history, event(ctx, 'payment', 'authorized', 'Payment authorised; awaiting capture', 'razorpay')] });
  });
}

function event(ctx: ServiceContext, type: StatusEvent['type'], status: string, note: string, actor: string): StatusEvent {
  return { at: ctx.now(), type, status, note, actor };
}

/**
 * Idempotently marks an order as paid. Safe to call from the browser callback, webhooks and
 * reconciliation — duplicate calls are no-ops, so stock is never deducted twice.
 */
export async function settlePaid(ctx: ServiceContext, orderId: string, payment: ProviderPayment, source: string): Promise<'settled' | 'already_paid' | 'paid_after_expiry'> {
  return ctx.db.transaction(async (tx) => {
    const o = await tx.get<StoredOrder>('orders', orderId);
    if (!o) fail('not-found', 'Order not found');
    if (o.paymentStatus === 'paid' || o.paymentStatus === 'refund_pending' || o.paymentStatus === 'refunded' || o.paymentStatus === 'partially_refunded') return 'already_paid';
    if (payment.amountPaise !== o.totalPaise) fail('failed-precondition', 'Captured amount differs from order total');
    const reservation = await tx.get<Reservation>('inventoryReservations', orderId);
    const variants = await tx.getMany<ProductVariant>('productVariants', o.lines.map((l) => l.variantId));
    const productDocs = await tx.getMany<Product>('products', [...new Set(o.lines.map((l) => l.productId))]);
    const products = new Map(productDocs.filter((p): p is Product => !!p).map((p) => [p.id, p]));
    const stats = o.customerKey ? await tx.get<CustomerStats>('customerStats', o.customerKey) : null;
    const now = ctx.now();
    const history = [...o.history];

    // A cancelled order must never be resurrected by a late payment.
    let ok = o.orderStatus !== 'cancelled';
    const action = reservation?.state === 'active' ? 'commit' : 'commit_direct';
    const updates: { id: string; availableStock: number; reservedStock: number }[] = [];
    o.lines.forEach((line, i) => {
      const v = variants[i];
      if (!v) {
        ok = false;
        return;
      }
      try {
        const next = applyStock(v, action, line.quantity);
        updates.push({ id: v.id, ...next });
      } catch (e) {
        if (e instanceof StockError) ok = false;
        else throw e;
      }
    });

    tx.set('payments', payment.id, { orderId, provider: ctx.payments.name, providerOrderId: payment.orderId, amountPaise: payment.amountPaise, method: payment.method, status: 'captured', source, at: now });

    if (!ok) {
      // Paid after the reservation lapsed and stock is gone: never oversell — cancel and flag for refund.
      assertTransition('payment', PAYMENT_TRANSITIONS, o.paymentStatus, 'paid');
      history.push(event(ctx, 'payment', 'paid', `Payment captured (${source})`, 'razorpay'));
      history.push(event(ctx, 'order', 'cancelled', 'Paid after reservation expired and stock was unavailable — refund required', 'system'));
      tx.update('orders', orderId, { paymentStatus: 'refund_pending', paymentId: payment.id, orderStatus: 'cancelled', fulfilmentStatus: 'cancelled', history, updatedAt: now });
      enqueueNotification(tx, ctx, o, 'order_cancelled');
      return 'paid_after_expiry';
    }

    for (const u of updates) {
      tx.update('productVariants', u.id, { availableStock: u.availableStock, reservedStock: u.reservedStock, updatedAt: now });
      const line = o.lines.find((l) => l.variantId === u.id);
      tx.set('inventoryMovements', `${orderId}_${u.id}_commit`, { variantId: u.id, sku: line?.sku, productId: line?.productId, orderId, action, quantity: line?.quantity, delta: -(line?.quantity ?? 0), reason: 'prepaid_order', actor: 'system', at: now });
    }
    if (reservation) tx.update('inventoryReservations', orderId, { state: 'committed', committedAt: now });
    history.push(event(ctx, 'payment', 'paid', `Payment captured (${source})`, 'razorpay'));
    history.push(event(ctx, 'order', 'placed', 'Order placed', 'system'));
    tx.update('orders', orderId, { paymentStatus: 'paid', paymentId: payment.id, orderStatus: 'placed', reservationExpiresAt: null, history, updatedAt: now });
    recordSale(tx, o, products, stats, now);
    enqueueNotification(tx, ctx, o, 'order_confirmation');
    enqueueNotification(tx, ctx, o, 'capi_purchase');
    return reservation?.state === 'active' ? 'settled' : 'paid_after_expiry';
  });
}

export async function markFailed(ctx: ServiceContext, orderId: string, reason: string, source: string) {
  await ctx.db.transaction(async (tx) => {
    const o = await tx.get<StoredOrder>('orders', orderId);
    if (!o || !['pending', 'failed', 'authorized'].includes(o.paymentStatus)) return;
    // Reservation is kept until it expires so the customer can retry payment.
    tx.update('orders', orderId, { paymentStatus: 'failed', history: [...o.history, event(ctx, 'payment', 'failed', reason.slice(0, 200), source)], updatedAt: ctx.now() });
  });
}

const failureSchema = z.object({ orderId: idSchema, guestToken: z.string().max(128).optional(), reason: z.string().max(200).default('Payment was not completed') });

/** Browser-reported failure or cancellation (informational; never marks an order paid). */
export async function reportPaymentFailure(ctx: ServiceContext, actor: Actor, raw: unknown) {
  const parsed = failureSchema.safeParse(raw);
  if (!parsed.success) fail('invalid-argument', firstError(parsed.error));
  const order = await loadOwnedOrder(ctx, actor, parsed.data.orderId, parsed.data.guestToken);
  await markFailed(ctx, order.id, parsed.data.reason, 'customer');
  return { ok: true };
}

/** Verifies and applies a Razorpay webhook. Duplicate deliveries are ignored via webhookEvents. */
export async function handleRazorpayWebhook(ctx: ServiceContext, input: { rawBody: string; signature: string; secret: string; eventId: string | null }) {
  if (!input.secret) fail('failed-precondition', 'Webhook secret not configured');
  const expected = await hmacSha256Hex(input.secret, input.rawBody);
  if (!input.signature || !safeEqualHex(expected, input.signature.toLowerCase())) fail('permission-denied', 'Invalid webhook signature');
  const eventKey = input.eventId || (await ctx.sha256(input.rawBody));
  try {
    await ctx.db.create('webhookEvents', `rzp_${eventKey}`, { provider: 'razorpay', receivedAt: ctx.now(), state: 'processing' });
  } catch (e) {
    if (e instanceof AlreadyExistsError || (e as { code?: unknown }).code === 6 || (e as { code?: unknown }).code === 'already-exists') return { status: 'duplicate' as const };
    throw e;
  }
  const body = JSON.parse(input.rawBody) as { event: string; payload?: { payment?: { entity?: Record<string, unknown> }; refund?: { entity?: Record<string, unknown> } } };
  const p = body.payload?.payment?.entity;
  let outcome = 'ignored';
  if (p && typeof p.order_id === 'string') {
    const mapping = await ctx.db.get<{ orderId: string }>('payments', p.order_id);
    const orderId = mapping?.orderId ?? (typeof (p.notes as Record<string, unknown> | undefined)?.orderId === 'string' ? ((p.notes as Record<string, string>).orderId as string) : null);
    if (orderId) {
      const payment: ProviderPayment = { id: String(p.id), orderId: p.order_id, status: String(p.status) as ProviderPayment['status'], amountPaise: Number(p.amount), method: String(p.method ?? '') };
      if (body.event === 'payment.captured' || body.event === 'order.paid') outcome = await settlePaid(ctx, orderId, { ...payment, status: 'captured' }, 'webhook');
      else if (body.event === 'payment.authorized') {
        await markAuthorized(ctx, orderId, payment);
        outcome = 'authorized';
      } else if (body.event === 'payment.failed') {
        await markFailed(ctx, orderId, String(p.error_description ?? 'Payment failed'), 'webhook');
        outcome = 'failed';
      }
    }
  }
  const r = body.payload?.refund?.entity;
  if (r && (body.event === 'refund.processed' || body.event === 'refund.failed')) {
    const refund = await ctx.db.get<{ orderId: string; amountPaise: number }>('refunds', String(r.id));
    if (refund) {
      await ctx.db.update('refunds', String(r.id), { status: body.event === 'refund.processed' ? 'processed' : 'failed', updatedAt: ctx.now() });
      outcome = body.event;
    }
  }
  await ctx.db.update('webhookEvents', `rzp_${eventKey}`, { state: 'done', event: body.event, outcome });
  return { status: 'processed' as const, outcome };
}

/** Releases stock for unpaid checkouts whose reservation expired. Run every few minutes. */
export async function expireReservations(ctx: ServiceContext, limit = 100): Promise<number> {
  const due = await ctx.db.query<Reservation>('inventoryReservations', { where: [['state', '==', 'active'], ['expiresAt', '<=', ctx.now()]], orderBy: [['expiresAt', 'asc']], limit });
  let released = 0;
  for (const r of due) {
    const done = await ctx.db.transaction(async (tx) => {
      const res = await tx.get<Reservation>('inventoryReservations', r.id);
      if (!res || res.state !== 'active' || res.expiresAt > ctx.now()) return false;
      const o = await tx.get<StoredOrder>('orders', res.orderId);
      if (o && (o.paymentStatus === 'paid' || o.paymentStatus === 'authorized')) return false; // settle path will commit
      const variants = await tx.getMany<ProductVariant>('productVariants', res.lines.map((l) => l.variantId));
      const coupon = o?.coupon ? await tx.get<{ usedCount: number }>('coupons', o.coupon.code) : null;
      const redemption = o?.couponRedemptionId ? await tx.get<{ count: number }>('couponRedemptions', o.couponRedemptionId) : null;
      const now = ctx.now();
      res.lines.forEach((line, i) => {
        const v = variants[i];
        if (!v) return;
        const next = applyStock(v, 'release', line.quantity);
        tx.update('productVariants', v.id, { reservedStock: next.reservedStock, updatedAt: now });
        tx.set('inventoryMovements', `${res.orderId}_${v.id}_release`, { variantId: v.id, sku: v.sku, productId: v.productId, orderId: res.orderId, action: 'release', quantity: line.quantity, delta: 0, reason: 'reservation_expired', actor: 'system', at: now });
      });
      tx.update('inventoryReservations', r.id, { state: 'released', releasedAt: now });
      if (o) {
        if (o.coupon && coupon) tx.update('coupons', o.coupon.code, { usedCount: Math.max(0, coupon.usedCount - 1) });
        if (o.couponRedemptionId && redemption) tx.update('couponRedemptions', o.couponRedemptionId, { count: Math.max(0, redemption.count - 1) });
        tx.update('orders', o.id, { orderStatus: 'expired', history: [...o.history, event(ctx, 'order', 'expired', 'Payment not completed in time; items released', 'system')], updatedAt: now });
      }
      return true;
    });
    if (done) released++;
  }
  return released;
}

export type { Tx };
