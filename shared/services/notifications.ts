import type { Order } from '../types';
import type { Tx } from './db';
import type { ServiceContext } from './context';

export type NotificationKind =
  | 'order_confirmation'
  | 'payment_failed'
  | 'order_shipped'
  | 'order_delivered'
  | 'order_cancelled'
  | 'refund_initiated'
  | 'return_update'
  | 'capi_purchase';

/**
 * Queues a notification inside the same transaction as the state change (transactional outbox).
 * A scheduled function delivers queued messages with retries; the document id makes enqueueing idempotent.
 * Only the order id is stored — senders read the order at delivery time, so no PII is duplicated here.
 */
export function enqueueNotification(tx: Tx, ctx: ServiceContext, order: Pick<Order, 'id' | 'consent'>, kind: NotificationKind, extra: Record<string, unknown> = {}): void {
  if (kind === 'capi_purchase' && !order.consent.marketing) return;
  const now = ctx.now();
  const channels = kind === 'capi_purchase' ? ['meta_capi'] : ['email', ...(order.consent.whatsapp ? ['whatsapp'] : [])];
  tx.set('notifications', `${order.id}_${kind}`, { orderId: order.id, kind, channels, state: 'queued', attempts: 0, nextAttemptAt: now, createdAt: now, ...extra });
}
