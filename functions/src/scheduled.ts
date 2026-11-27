import { onSchedule } from 'firebase-functions/v2/scheduler';
import { expireReservations, settlePaid } from '../../shared/services/payments';
import { reprojectAll } from '../../shared/services/catalogue';
import type { Order } from '../../shared/types';
import { context, db, REGION, PAYMENT_SECRETS } from './lib/runtime';
import { RazorpayProvider } from './payments/razorpay';

/** Releases stock held by unpaid checkouts after the reservation window. */
export const releaseExpiredReservations = onSchedule({ schedule: 'every 5 minutes', region: REGION, timeZone: 'Asia/Kolkata', retryCount: 1 }, async () => {
  const released = await expireReservations(context(), 200);
  if (released) console.info('reservations_released', { released });
});

/**
 * Payment reconciliation: for orders still awaiting payment that have a gateway order, ask Razorpay
 * directly whether a payment was captured (covers lost callbacks and delayed webhooks). Runs before expiry.
 */
export const reconcilePayments = onSchedule({ schedule: 'every 10 minutes', region: REGION, timeZone: 'Asia/Kolkata', secrets: PAYMENT_SECRETS }, async () => {
  const ctx = context();
  if (!(ctx.payments instanceof RazorpayProvider)) return;
  const pending = await db.query<Order>('orders', { where: [['orderStatus', '==', 'pending_payment'], ['createdAt', '>=', Date.now() - 6 * 3600_000]], limit: 100 });
  for (const o of pending.filter((x) => x.razorpayOrderId)) {
    try {
      const payments = await ctx.payments.paymentsForOrder(o.razorpayOrderId as string);
      const captured = payments.find((p) => p.status === 'captured' && p.amountPaise === o.totalPaise);
      if (captured) await settlePaid(ctx, o.id, captured, 'reconciliation');
    } catch (e) {
      console.error('reconcile_failed', { order: o.id, message: (e as Error).message?.slice(0, 120) });
    }
  }
});

/** Nightly refresh of the public projection (bestseller ranks, rule collections with date rules). */
export const nightlyReprojection = onSchedule({ schedule: 'every day 03:30', region: REGION, timeZone: 'Asia/Kolkata', timeoutSeconds: 540 }, async () => {
  const n = await reprojectAll(context());
  console.info('reprojected', { products: n });
});
