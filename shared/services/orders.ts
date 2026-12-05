import { z } from 'zod';
import { applyStock } from '../inventory';
import {
  assertTransition, customerCanCancel, FULFILMENT_TRANSITIONS, ORDER_TRANSITIONS, orderStatusForFulfilment, PAYMENT_TRANSITIONS,
  RETURN_TRANSITIONS, returnWindowOpen, TransitionError,
} from '../order-state';
import { firstError, id as idSchema, returnRequest, trackRequest, phone as phoneSchema } from '../schemas';
import type { CustomerOrder, FulfilmentStatus, Order, ProductVariant, ReturnRequest, ReturnStatus, StatusEvent } from '../types';
import type { Tx } from './db';
import { audit, fail, loadSettings, requirePermission, requireUser, type Actor, type ServiceContext } from './context';
import { returnPolicyForOrder } from '../settings';
import { enqueueNotification } from './notifications';

export type StoredOrder = Order & { customerKey?: string; couponRedemptionId?: string | null; paymentId?: string; deliveredAt?: number; notes?: { at: number; by: string; text: string }[] };

export function toCustomerOrder(o: StoredOrder): CustomerOrder {
  const { guestTokenHash: _g, idempotencyKey: _i, attribution: _a, purchaseEventSent: _p, razorpayOrderId: _r, ...rest } = o as StoredOrder & Record<string, unknown>;
  void _g; void _i; void _a; void _p; void _r;
  const clean = { ...rest } as Record<string, unknown>;
  delete clean.fingerprint;
  delete clean.customerKey;
  delete clean.couponRedemptionId;
  delete clean.paymentId;
  delete clean.notes;
  clean.history = (o.history ?? []).filter((h) => h.type !== 'note');
  return clean as unknown as CustomerOrder;
}

/** Loads an order the actor is allowed to see: their own (uid) or a guest order with the matching token. */
export async function loadOwnedOrder(ctx: ServiceContext, actor: Actor, orderId: string, guestToken?: string): Promise<StoredOrder> {
  const o = await ctx.db.get<StoredOrder>('orders', orderId);
  if (!o) fail('not-found', 'Order not found.');
  const ownsByUid = !!actor.uid && o.uid === actor.uid;
  const ownsByToken = !!guestToken && !!o.guestTokenHash && (await ctx.sha256(guestToken)) === o.guestTokenHash;
  // Same "not found" message for unauthorised access, so order ids cannot be probed.
  if (!ownsByUid && !ownsByToken) fail('not-found', 'Order not found.');
  return o;
}

const getSchema = z.object({ orderId: idSchema, guestToken: z.string().max(128).optional() });
export async function getOrder(ctx: ServiceContext, actor: Actor, raw: unknown): Promise<CustomerOrder> {
  const p = getSchema.safeParse(raw);
  if (!p.success) fail('invalid-argument', firstError(p.error));
  return toCustomerOrder(await loadOwnedOrder(ctx, actor, p.data.orderId, p.data.guestToken));
}

export async function listMyOrders(ctx: ServiceContext, actor: Actor): Promise<CustomerOrder[]> {
  requireUser(actor);
  const orders = await ctx.db.query<StoredOrder>('orders', { where: [['uid', '==', actor.uid]], orderBy: [['createdAt', 'desc']], limit: 50 });
  return orders.filter((o) => o.orderStatus !== 'expired').map(toCustomerOrder);
}

/** Public order tracking by order number + matching email or phone. Returns a minimal view. */
export async function trackOrder(ctx: ServiceContext, raw: unknown) {
  const p = trackRequest.safeParse(raw);
  if (!p.success) fail('invalid-argument', firstError(p.error));
  const mapping = await ctx.db.get<{ orderId: string }>('orderNumbers', p.data.orderNumber);
  const o = mapping ? await ctx.db.get<StoredOrder>('orders', mapping.orderId) : null;
  const contact = p.data.contact.trim().toLowerCase();
  const phone = phoneSchema.safeParse(contact);
  const matches = !!o && (o.customer.email.toLowerCase() === contact || (phone.success && phone.data === o.customer.phone));
  if (!o || !matches) fail('not-found', 'We could not find an order with those details.');
  return {
    number: o.number,
    createdAt: o.createdAt,
    orderStatus: o.orderStatus,
    paymentStatus: o.paymentStatus,
    fulfilmentStatus: o.fulfilmentStatus,
    shipment: o.shipment ? { courier: o.shipment.courier, awb: o.shipment.awb, trackingUrl: o.shipment.trackingUrl, estimatedDelivery: o.shipment.estimatedDelivery } : null,
    items: o.lines.map((l) => ({ name: l.name, colour: l.colour, size: l.size, quantity: l.quantity, image: l.image })),
    history: o.history.filter((h) => h.type === 'order' || h.type === 'fulfilment').map((h) => ({ at: h.at, status: h.status, note: h.note ?? '' })),
  };
}

function ev(ctx: ServiceContext, type: StatusEvent['type'], status: string, note: string, actor: Actor | string): StatusEvent {
  return { at: ctx.now(), type, status, note, actor: typeof actor === 'string' ? actor : (actor.email ?? actor.uid ?? 'system') };
}

/** Restores stock for an order being cancelled, whether it was reserved or committed. Reads must be done by caller. */
function restoreStock(tx: Tx, ctx: ServiceContext, o: StoredOrder, variants: (ProductVariant | null)[], reservationState: string | null, reason: string) {
  const now = ctx.now();
  o.lines.forEach((line, i) => {
    const v = variants[i];
    if (!v) return;
    const action = reservationState === 'active' ? 'release' : 'restock';
    const next = applyStock(v, action, line.quantity);
    tx.update('productVariants', v.id, { availableStock: next.availableStock, reservedStock: next.reservedStock, updatedAt: now });
    tx.set('inventoryMovements', `${o.id}_${v.id}_${action}`, { variantId: v.id, sku: v.sku, productId: v.productId, orderId: o.id, action, quantity: line.quantity, delta: action === 'restock' ? line.quantity : 0, reason, actor: 'system', at: now });
  });
}

async function cancelInTx(ctx: ServiceContext, actor: Actor, orderId: string, reason: string, by: 'customer' | 'admin') {
  return ctx.db.transaction(async (tx) => {
    const o = await tx.get<StoredOrder>('orders', orderId);
    if (!o) fail('not-found', 'Order not found.');
    if (o.orderStatus === 'cancelled') return toCustomerOrder(o);
    if (!['pending_payment', 'placed', 'confirmed', 'processing'].includes(o.orderStatus) || !['unfulfilled', 'packed'].includes(o.fulfilmentStatus)) {
      fail('failed-precondition', 'This order has already shipped and can no longer be cancelled.');
    }
    const reservation = await tx.get<{ state: string }>('inventoryReservations', orderId);
    const variants = await tx.getMany<ProductVariant>('productVariants', o.lines.map((l) => l.variantId));
    const coupon = o.coupon ? await tx.get<{ usedCount: number }>('coupons', o.coupon.code) : null;
    const redemption = o.couponRedemptionId ? await tx.get<{ count: number }>('couponRedemptions', o.couponRedemptionId) : null;
    const now = ctx.now();
    const stockWasTaken = reservation?.state === 'active' || o.paymentMethod === 'cod' || o.paymentStatus === 'paid';
    if (stockWasTaken) restoreStock(tx, ctx, o, variants, reservation?.state ?? null, by === 'customer' ? 'customer_cancellation' : 'admin_cancellation');
    if (reservation?.state === 'active') tx.update('inventoryReservations', orderId, { state: 'released', releasedAt: now });
    if (o.coupon && coupon) tx.update('coupons', o.coupon.code, { usedCount: Math.max(0, coupon.usedCount - 1) });
    if (o.couponRedemptionId && redemption) tx.update('couponRedemptions', o.couponRedemptionId, { count: Math.max(0, redemption.count - 1) });
    const paid = o.paymentStatus === 'paid';
    const paymentStatus = paid ? 'refund_pending' : o.paymentMethod === 'cod' ? 'not_required' : o.paymentStatus;
    const history = [...o.history, ev(ctx, 'order', 'cancelled', reason, actor)];
    if (paid) history.push(ev(ctx, 'payment', 'refund_pending', 'Refund to be issued to the original payment method', 'system'));
    const update = { orderStatus: 'cancelled', fulfilmentStatus: 'cancelled', paymentStatus, history, updatedAt: now };
    tx.update('orders', orderId, update);
    enqueueNotification(tx, ctx, o, 'order_cancelled');
    return toCustomerOrder({ ...o, ...update } as StoredOrder);
  });
}

const cancelSchema = z.object({ orderId: idSchema, guestToken: z.string().max(128).optional(), reason: z.string().trim().max(300).default('Cancelled by customer') });
export async function cancelByCustomer(ctx: ServiceContext, actor: Actor, raw: unknown) {
  const p = cancelSchema.safeParse(raw);
  if (!p.success) fail('invalid-argument', firstError(p.error));
  const o = await loadOwnedOrder(ctx, actor, p.data.orderId, p.data.guestToken);
  const settings = await loadSettings(ctx.db);
  if (!customerCanCancel(o, settings.cancellationWindowHours, ctx.now())) fail('failed-precondition', 'This order can no longer be cancelled online. Please contact customer care.');
  return cancelInTx(ctx, actor, o.id, p.data.reason, 'customer');
}

/* ---------------- Returns ---------------- */

const REQUEST_LABEL = { return: 'Return', exchange: 'Exchange', issue: 'Damaged/defective/incorrect item review' } as const;

export async function requestReturn(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requireUser(actor);
  const p = returnRequest.safeParse(raw);
  if (!p.success) fail('invalid-argument', firstError(p.error));
  const o = await loadOwnedOrder(ctx, actor, p.data.orderId);
  // Rules come from the order's own snapshot (older orders keep the windows they were sold with).
  const policy = returnPolicyForOrder(o);
  if (o.fulfilmentStatus !== 'delivered') fail('failed-precondition', 'Requests can be made once your order has been delivered.');
  if (p.data.type === 'return' && !policy.changeOfMindRefunds) fail('failed-precondition', 'Change-of-mind returns are handled as exchanges. Please request an exchange, or report a damaged, defective or incorrect item.');
  // Damaged, defective or incorrect items are always reviewed by our team: the 48-hour reporting preference
  // and the return window do not remove consumer-law remedies, so these reports are not time-barred here.
  if (p.data.type !== 'issue') {
    const days = p.data.type === 'exchange' ? policy.exchangeDays : policy.returnDays;
    if (!returnWindowOpen(o.deliveredAt ?? null, days, ctx.now())) fail('failed-precondition', `Requests must be made within ${days} days of delivery. If your item is damaged, defective or incorrect, please report it so our team can review it.`);
  }
  const existing = await ctx.db.query<ReturnRequest>('returns', { where: [['orderId', '==', o.id]] });
  for (const line of p.data.lines) {
    const bought = o.lines.find((l) => l.variantId === line.variantId);
    if (!bought) fail('invalid-argument', 'That item is not part of this order.');
    const already = existing.filter((r) => r.status !== 'rejected').flatMap((r) => r.lines).filter((l) => l.variantId === line.variantId).reduce((a, l) => a + l.quantity, 0);
    if (line.quantity + already > bought.quantity) fail('invalid-argument', 'You have already requested a return for this item.');
  }
  const id = ctx.newId();
  const now = ctx.now();
  const ret: ReturnRequest = { id, orderId: o.id, orderNumber: o.number, uid: actor.uid, type: p.data.type, lines: p.data.lines, status: 'requested', note: p.data.note, refundPaise: 0, createdAt: now, updatedAt: now };
  await ctx.db.transaction(async (tx) => {
    const current = await tx.get<StoredOrder>('orders', o.id);
    tx.create('returns', id, ret as unknown as Record<string, unknown>);
    tx.update('orders', o.id, { history: [...(current?.history ?? []), ev(ctx, 'return', 'requested', `${REQUEST_LABEL[p.data.type]} requested`, actor)], updatedAt: now });
  });
  return ret;
}

export async function listMyReturns(ctx: ServiceContext, actor: Actor) {
  requireUser(actor);
  return ctx.db.query<ReturnRequest>('returns', { where: [['uid', '==', actor.uid]], orderBy: [['createdAt', 'desc']], limit: 50 });
}

/* ---------------- Admin operations ---------------- */

export const orderActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('confirm'), orderId: idSchema }),
  z.object({ action: z.literal('fulfilment'), orderId: idSchema, status: z.enum(['packed', 'shipment_created', 'in_transit', 'out_for_delivery', 'delivered', 'ndr', 'rto_initiated', 'rto_delivered']), note: z.string().max(300).default('') }),
  z.object({ action: z.literal('create_shipment'), orderId: idSchema, manual: z.object({ courier: z.string().min(2).max(60), awb: z.string().min(4).max(40), trackingUrl: z.url().max(300).or(z.literal('')) }).optional() }),
  z.object({ action: z.literal('cod_collected'), orderId: idSchema }),
  z.object({ action: z.literal('cancel'), orderId: idSchema, reason: z.string().trim().min(3).max(300) }),
  z.object({ action: z.literal('refund'), orderId: idSchema, amountPaise: z.number().int().positive(), reason: z.string().trim().min(3).max(300) }),
  z.object({ action: z.literal('note'), orderId: idSchema, text: z.string().trim().min(1).max(1000) }),
]);

export async function adminOrderAction(ctx: ServiceContext, actor: Actor, raw: unknown) {
  const p = orderActionSchema.safeParse(raw);
  if (!p.success) fail('invalid-argument', firstError(p.error));
  const a = p.data;
  requirePermission(actor, a.action === 'refund' ? 'orders:refund' : a.action === 'note' ? 'orders:read' : 'orders:write');
  try {
    switch (a.action) {
      case 'cancel': {
        const r = await cancelInTx(ctx, actor, a.orderId, a.reason, 'admin');
        await audit(ctx, actor, 'order.cancel', a.orderId, { reason: a.reason });
        return r;
      }
      case 'refund':
        return await refundOrder(ctx, actor, a.orderId, a.amountPaise, a.reason);
      case 'create_shipment':
        return await createShipment(ctx, actor, a.orderId, a.manual);
      default:
        return await simpleTransition(ctx, actor, a);
    }
  } catch (e) {
    if (e instanceof TransitionError) fail('failed-precondition', e.message);
    throw e;
  }
}

async function simpleTransition(ctx: ServiceContext, actor: Actor, a: z.infer<typeof orderActionSchema>) {
  const result = await ctx.db.transaction(async (tx) => {
    const o = await tx.get<StoredOrder>('orders', a.orderId);
    if (!o) fail('not-found', 'Order not found.');
    const now = ctx.now();
    const history = [...o.history];
    const update: Record<string, unknown> = { updatedAt: now };
    if (a.action === 'confirm') {
      assertTransition('order', ORDER_TRANSITIONS, o.orderStatus, 'confirmed');
      update.orderStatus = 'confirmed';
      history.push(ev(ctx, 'order', 'confirmed', o.paymentMethod === 'cod' ? 'COD order verified and confirmed' : 'Order confirmed', actor));
      // COD purchase milestone (docs/integrations.md#purchase-events)
      if (o.paymentMethod === 'cod') enqueueNotification(tx, ctx, o, 'capi_purchase');
    } else if (a.action === 'fulfilment') {
      const to = a.status as FulfilmentStatus;
      assertTransition('fulfilment', FULFILMENT_TRANSITIONS, o.fulfilmentStatus, to);
      const nextOrder = orderStatusForFulfilment(o.orderStatus === 'placed' ? 'confirmed' : o.orderStatus, to);
      if (o.orderStatus === 'placed' && nextOrder !== 'placed') assertTransition('order', ORDER_TRANSITIONS, 'placed', 'confirmed');
      update.fulfilmentStatus = to;
      update.orderStatus = nextOrder;
      history.push(ev(ctx, 'fulfilment', to, a.note || '', actor));
      if (nextOrder !== o.orderStatus) history.push(ev(ctx, 'order', nextOrder, '', actor));
      if (to === 'delivered') update.deliveredAt = now;
      if (to === 'in_transit' && o.fulfilmentStatus !== 'in_transit') enqueueNotification(tx, ctx, o, 'order_shipped');
      if (to === 'delivered') enqueueNotification(tx, ctx, o, 'order_delivered');
      // Goods back in the warehouse are restocked right after this transaction.
      if (to === 'rto_delivered') update.rtoRestockPending = true;
    } else if (a.action === 'cod_collected') {
      if (o.paymentMethod !== 'cod') fail('failed-precondition', 'Not a cash on delivery order.');
      assertTransition('payment', PAYMENT_TRANSITIONS, o.paymentStatus, 'cod_collected');
      update.paymentStatus = 'cod_collected';
      history.push(ev(ctx, 'payment', 'cod_collected', 'Cash collected by courier', actor));
    } else if (a.action === 'note') {
      update.notes = [...(o.notes ?? []), { at: now, by: actor.email ?? actor.uid ?? '', text: a.text }];
      history.push(ev(ctx, 'note', 'note', a.text.slice(0, 120), actor));
    }
    update.history = history;
    tx.update('orders', o.id, update);
    return { ...o, ...update } as StoredOrder;
  });
  if (a.action === 'fulfilment' && a.status === 'rto_delivered') await restockOrder(ctx, actor, a.orderId, 'rto_received');
  await audit(ctx, actor, `order.${a.action}`, a.orderId, a.action === 'fulfilment' ? { status: a.status } : {});
  return toCustomerOrder(result);
}

async function restockOrder(ctx: ServiceContext, actor: Actor, orderId: string, reason: string) {
  await ctx.db.transaction(async (tx) => {
    const o = await tx.get<StoredOrder>('orders', orderId);
    if (!o) return;
    const variants = await tx.getMany<ProductVariant>('productVariants', o.lines.map((l) => l.variantId));
    restoreStock(tx, ctx, o, variants, null, reason);
    tx.update('orders', orderId, { rtoRestockPending: false, updatedAt: ctx.now() });
  });
  void actor;
}

async function createShipment(ctx: ServiceContext, actor: Actor, orderId: string, manual?: { courier: string; awb: string; trackingUrl: string }) {
  const o = await ctx.db.get<StoredOrder>('orders', orderId);
  if (!o) fail('not-found', 'Order not found.');
  if (!['confirmed', 'processing', 'placed'].includes(o.orderStatus) || !['unfulfilled', 'packed'].includes(o.fulfilmentStatus)) fail('failed-precondition', 'Shipment can only be created for confirmed orders that have not shipped.');
  if (o.paymentMethod === 'razorpay' && o.paymentStatus !== 'paid') fail('failed-precondition', 'Prepaid orders must be paid before shipping.');
  const shipment = manual
    ? { provider: 'manual', awb: manual.awb, courier: manual.courier, trackingUrl: manual.trackingUrl, labelUrl: '', estimatedDelivery: '' }
    : await ctx.shipping.createShipment(o);
  await ctx.db.transaction(async (tx) => {
    const cur = await tx.get<StoredOrder>('orders', orderId);
    if (!cur) return;
    const now = ctx.now();
    tx.update('orders', orderId, {
      shipment, fulfilmentStatus: 'shipment_created', orderStatus: cur.orderStatus === 'placed' || cur.orderStatus === 'confirmed' ? 'processing' : cur.orderStatus,
      history: [...cur.history, ev(ctx, 'fulfilment', 'shipment_created', `${shipment.courier} · AWB ${shipment.awb}`, actor)], updatedAt: now,
    });
    tx.set('shipments', shipment.awb, { orderId, provider: shipment.provider, awb: shipment.awb, courier: shipment.courier, createdAt: now });
  });
  await audit(ctx, actor, 'order.shipment', orderId, { awb: shipment.awb, provider: shipment.provider });
  return shipment;
}

/** Applies a verified courier status update (from the shipping webhook) by AWB. */
export async function applyShippingUpdate(ctx: ServiceContext, awb: string, status: FulfilmentStatus, description: string) {
  const mapping = await ctx.db.get<{ orderId: string }>('shipments', awb);
  if (!mapping) return 'unknown_awb';
  const o = await ctx.db.get<StoredOrder>('orders', mapping.orderId);
  if (!o || o.fulfilmentStatus === status) return 'no_change';
  if (!FULFILMENT_TRANSITIONS[o.fulfilmentStatus].includes(status)) return 'ignored_transition';
  const system: Actor = { uid: 'system', email: 'courier-webhook', emailVerified: true, phone: null, role: 'super_admin' };
  await simpleTransition(ctx, system, { action: 'fulfilment', orderId: o.id, status: status as 'in_transit', note: description.slice(0, 300) });
  return 'updated';
}

export async function refundOrder(ctx: ServiceContext, actor: Actor, orderId: string, amountPaise: number, reason: string) {
  requirePermission(actor, 'orders:refund');
  const o = await ctx.db.get<StoredOrder>('orders', orderId);
  if (!o) fail('not-found', 'Order not found.');
  const refundable = o.totalPaise - (o.refundedPaise ?? 0);
  if (amountPaise > refundable) fail('invalid-argument', `At most ₹${(refundable / 100).toFixed(2)} can be refunded.`);
  if (!['paid', 'refund_pending', 'partially_refunded', 'cod_collected'].includes(o.paymentStatus)) fail('failed-precondition', 'Only collected payments can be refunded.');
  let refundId: string;
  let status: 'pending' | 'processed';
  if (o.paymentMethod === 'razorpay') {
    if (!o.paymentId) fail('failed-precondition', 'No captured payment found for this order.');
    const r = await ctx.payments.refund({ paymentId: o.paymentId, amountPaise, notes: { orderId, reason: reason.slice(0, 200) } });
    refundId = r.refundId;
    status = r.status;
  } else {
    refundId = `manual_${ctx.newId()}`;
    status = 'processed'; // COD refunds are paid out manually (bank transfer); this records it.
  }
  await ctx.db.transaction(async (tx) => {
    const cur = await tx.get<StoredOrder>('orders', orderId);
    if (!cur) return;
    const refunded = (cur.refundedPaise ?? 0) + amountPaise;
    const paymentStatus = refunded >= cur.totalPaise ? 'refunded' : 'partially_refunded';
    tx.create('refunds', refundId, { orderId, amountPaise, reason, status, provider: cur.paymentMethod === 'razorpay' ? ctx.payments.name : 'manual', by: actor.email, at: ctx.now() });
    tx.update('orders', orderId, { refundedPaise: refunded, paymentStatus, history: [...cur.history, ev(ctx, 'payment', paymentStatus, `Refund ₹${(amountPaise / 100).toFixed(2)}: ${reason}`, actor)], updatedAt: ctx.now() });
    enqueueNotification(tx, ctx, cur, 'refund_initiated', { refundId });
  });
  await audit(ctx, actor, 'order.refund', orderId, { amountPaise, refundId, reason });
  return { refundId, status };
}

const returnUpdate = z.object({ returnId: idSchema, status: z.enum(['approved', 'rejected', 'pickup_scheduled', 'received', 'refunded', 'exchanged', 'closed']), note: z.string().max(500).default(''), refundPaise: z.number().int().min(0).optional() });

export async function adminUpdateReturn(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'returns:write');
  const p = returnUpdate.safeParse(raw);
  if (!p.success) fail('invalid-argument', firstError(p.error));
  const r = await ctx.db.get<ReturnRequest>('returns', p.data.returnId);
  if (!r) fail('not-found', 'Return not found.');
  try {
    assertTransition('return', RETURN_TRANSITIONS, r.status, p.data.status as ReturnStatus);
  } catch (e) {
    if (e instanceof TransitionError) fail('failed-precondition', e.message);
    throw e;
  }
  if (p.data.status === 'refunded') {
    if (!p.data.refundPaise) fail('invalid-argument', 'Enter the refund amount.');
    await refundOrder(ctx, actor, r.orderId, p.data.refundPaise, `Return ${r.id}`);
  }
  await ctx.db.transaction(async (tx) => {
    const order = await tx.get<StoredOrder>('orders', r.orderId);
    const variants = p.data.status === 'received' ? await tx.getMany<ProductVariant>('productVariants', r.lines.map((l) => l.variantId)) : [];
    const now = ctx.now();
    if (p.data.status === 'received') {
      r.lines.forEach((line, i) => {
        const v = variants[i];
        if (!v) return;
        const next = applyStock(v, 'restock', line.quantity);
        tx.update('productVariants', v.id, { availableStock: next.availableStock, updatedAt: now });
        tx.set('inventoryMovements', `${r.id}_${v.id}_restock`, { variantId: v.id, sku: v.sku, productId: v.productId, orderId: r.orderId, action: 'restock', quantity: line.quantity, delta: line.quantity, reason: 'customer_return_restock', actor: actor.email, at: now });
      });
    }
    tx.update('returns', r.id, { status: p.data.status, note: p.data.note || r.note, ...(p.data.refundPaise ? { refundPaise: p.data.refundPaise } : {}), updatedAt: now });
    if (order) {
      tx.update('orders', order.id, { history: [...order.history, ev(ctx, 'return', p.data.status, p.data.note, actor)], updatedAt: now });
      enqueueNotification(tx, ctx, order, 'return_update', { returnId: r.id, status: p.data.status });
    }
  });
  await audit(ctx, actor, 'return.update', r.id, { status: p.data.status });
  return { ...r, status: p.data.status };
}
