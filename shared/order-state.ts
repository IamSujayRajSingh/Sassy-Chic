import type { FulfilmentStatus, OrderStatus, PaymentStatus, ReturnStatus } from './types';

/**
 * Validated state machines. Order, payment and fulfilment statuses are independent
 * but some transitions are only meaningful together (enforced in Functions).
 */
export const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending_payment: ['placed', 'cancelled', 'expired'],
  placed: ['confirmed', 'cancelled'],
  confirmed: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered', 'returned'],
  delivered: ['returned'],
  cancelled: [],
  expired: ['placed'], // late verified payment after reservation expiry, only if stock can be re-reserved
  returned: [],
};

export const PAYMENT_TRANSITIONS: Record<PaymentStatus, PaymentStatus[]> = {
  pending: ['authorized', 'paid', 'failed'],
  authorized: ['paid', 'failed'],
  failed: ['pending', 'authorized', 'paid'],
  paid: ['refund_pending', 'partially_refunded', 'refunded'],
  cod_pending: ['cod_collected', 'not_required'],
  cod_collected: ['refund_pending', 'partially_refunded', 'refunded'],
  refund_pending: ['partially_refunded', 'refunded', 'paid', 'cod_collected'],
  partially_refunded: ['refund_pending', 'refunded'],
  refunded: [],
  not_required: [],
};

export const FULFILMENT_TRANSITIONS: Record<FulfilmentStatus, FulfilmentStatus[]> = {
  unfulfilled: ['packed', 'shipment_created', 'cancelled'],
  packed: ['shipment_created', 'unfulfilled', 'cancelled'],
  shipment_created: ['in_transit', 'cancelled', 'packed'],
  in_transit: ['out_for_delivery', 'delivered', 'ndr', 'rto_initiated'],
  out_for_delivery: ['delivered', 'ndr', 'rto_initiated'],
  ndr: ['out_for_delivery', 'in_transit', 'rto_initiated', 'delivered'],
  rto_initiated: ['rto_delivered'],
  rto_delivered: [],
  delivered: [],
  cancelled: [],
};

export const RETURN_TRANSITIONS: Record<ReturnStatus, ReturnStatus[]> = {
  requested: ['approved', 'rejected'],
  approved: ['pickup_scheduled', 'received', 'closed'],
  pickup_scheduled: ['received', 'closed'],
  received: ['refunded', 'exchanged', 'closed'],
  refunded: ['closed'],
  exchanged: ['closed'],
  rejected: [],
  closed: [],
};

export function canTransition<T extends string>(map: Record<T, T[]>, from: T, to: T): boolean {
  return from === to || (map[from]?.includes(to) ?? false);
}

export class TransitionError extends Error {
  constructor(kind: string, from: string, to: string) {
    super(`Cannot move ${kind} from ${from} to ${to}`);
    this.name = 'TransitionError';
  }
}

export function assertTransition<T extends string>(kind: string, map: Record<T, T[]>, from: T, to: T): void {
  if (!canTransition(map, from, to)) throw new TransitionError(kind, from, to);
}

/** Fulfilment change → implied order status. */
export function orderStatusForFulfilment(current: OrderStatus, f: FulfilmentStatus): OrderStatus {
  switch (f) {
    case 'packed':
    case 'shipment_created':
      return current === 'confirmed' ? 'processing' : current;
    case 'in_transit':
    case 'out_for_delivery':
    case 'ndr':
      return current === 'processing' || current === 'confirmed' ? 'shipped' : current;
    case 'delivered':
      return current === 'shipped' || current === 'processing' ? 'delivered' : current;
    case 'rto_delivered':
      return 'returned';
    case 'cancelled':
      return ['placed', 'confirmed', 'processing'].includes(current) ? 'cancelled' : current;
    default:
      return current;
  }
}

/** Customer may cancel before shipment within the configured window. */
export function customerCanCancel(order: { orderStatus: OrderStatus; fulfilmentStatus: FulfilmentStatus; createdAt: number }, windowHours: number, now: number): boolean {
  return ['pending_payment', 'placed', 'confirmed'].includes(order.orderStatus) && ['unfulfilled'].includes(order.fulfilmentStatus) && now - order.createdAt <= windowHours * 3_600_000;
}

export function returnWindowOpen(deliveredAt: number | null, days: number, now: number): boolean {
  return deliveredAt !== null && now - deliveredAt <= days * 86_400_000;
}

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pending_payment: 'Awaiting payment',
  placed: 'Placed',
  confirmed: 'Confirmed',
  processing: 'Processing',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  expired: 'Payment window expired',
  returned: 'Returned',
};

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  pending: 'Pending',
  authorized: 'Authorised',
  paid: 'Paid',
  failed: 'Failed',
  cod_pending: 'Cash on delivery',
  cod_collected: 'COD collected',
  refund_pending: 'Refund pending',
  partially_refunded: 'Partially refunded',
  refunded: 'Refunded',
  not_required: 'Not required',
};

export const FULFILMENT_STATUS_LABEL: Record<FulfilmentStatus, string> = {
  unfulfilled: 'Not yet shipped',
  packed: 'Packed',
  shipment_created: 'Shipment created',
  in_transit: 'In transit',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  ndr: 'Delivery attempt failed',
  rto_initiated: 'Returning to origin',
  rto_delivered: 'Returned to origin',
  cancelled: 'Cancelled',
};
