import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { z } from 'zod';
import { ACCOUNT_OPS, ADMIN_OPS, STORE_OPS } from '../../shared/services/api';
import { DemoPaymentProvider } from '../../shared/services/providers';
import { callable, context, isEmulator, PAYMENT_SECRETS, REGION, SHIPPING_SECRETS } from './lib/runtime';

/* ---------- Storefront (guest or signed-in) — one callable per operation for per-op rate limits ---------- */
const withShipping = [...SHIPPING_SECRETS];
const withPayments = [...PAYMENT_SECRETS];
const withBoth = [...PAYMENT_SECRETS, ...SHIPPING_SECRETS];

export const quote = callable({ name: 'quote', perMinute: 60, secrets: withShipping }, (ctx, actor, data) => STORE_OPS.quote(ctx, actor, data));
export const serviceability = callable({ name: 'serviceability', perMinute: 20, secrets: withShipping }, (ctx, actor, data) => STORE_OPS.serviceability(ctx, actor, data));
export const placeOrder = callable({ name: 'placeOrder', perMinute: 8, secrets: withBoth, timeoutSeconds: 60 }, (ctx, actor, data) => STORE_OPS.placeOrder(ctx, actor, data));
export const startPayment = callable({ name: 'startPayment', perMinute: 10, secrets: withPayments }, (ctx, actor, data) => STORE_OPS.startPayment(ctx, actor, data));
export const verifyPayment = callable({ name: 'verifyPayment', perMinute: 10, secrets: withPayments }, (ctx, actor, data) => STORE_OPS.verifyPayment(ctx, actor, data));
export const paymentFailed = callable({ name: 'paymentFailed', perMinute: 10 }, (ctx, actor, data) => STORE_OPS.paymentFailed(ctx, actor, data));
export const getOrder = callable({ name: 'getOrder', perMinute: 30 }, (ctx, actor, data) => STORE_OPS.getOrder(ctx, actor, data));
export const cancelOrder = callable({ name: 'cancelOrder', perMinute: 5 }, (ctx, actor, data) => STORE_OPS.cancelOrder(ctx, actor, data));
export const trackOrder = callable({ name: 'trackOrder', perMinute: 6 }, (ctx, actor, data) => STORE_OPS.trackOrder(ctx, actor, data));
export const subscribe = callable({ name: 'subscribe', perMinute: 4 }, (ctx, actor, data) => STORE_OPS.subscribe(ctx, actor, data));
export const unsubscribe = callable({ name: 'unsubscribe', perMinute: 6 }, (ctx, actor, data) => STORE_OPS.unsubscribe(ctx, actor, data));
// Revision 3: product questions / support messages — strict per-client rate limit (plus honeypot and de-duplication in the service).
export const askQuestion = callable({ name: 'askQuestion', perMinute: 3 }, (ctx, actor, data) => STORE_OPS.askQuestion(ctx, actor, data));

/* ---------- Signed-in customer ---------- */
const opSchema = z.object({ op: z.string().max(40), data: z.unknown().optional() });

export const account = callable({ name: 'account', perMinute: 60 }, async (ctx, actor, raw) => {
  const { op, data } = opSchema.parse(raw);
  const fn = (ACCOUNT_OPS as Record<string, (c: typeof ctx, a: typeof actor, d: unknown) => Promise<unknown>>)[op];
  if (!fn) throw new HttpsError('not-found', 'Unknown operation');
  return fn(ctx, actor, data ?? {});
});

/* ---------- Admin (every handler checks the caller's role server-side) ---------- */
export const admin = callable({ name: 'admin', perMinute: 240, secrets: withBoth, timeoutSeconds: 120 }, async (ctx, actor, raw) => {
  const { op, data } = opSchema.parse(raw);
  if (!actor.uid) throw new HttpsError('unauthenticated', 'Please sign in.');
  if (!actor.role) throw new HttpsError('permission-denied', 'You do not have admin access.');
  const fn = (ADMIN_OPS as Record<string, (c: typeof ctx, a: typeof actor, d: unknown) => Promise<unknown>>)[op];
  if (!fn) throw new HttpsError('not-found', 'Unknown operation');
  return fn(ctx, actor, data ?? {});
});

/**
 * EMULATOR ONLY: completes the demo payment dialog for local end-to-end testing.
 * Refuses to run in any deployed environment.
 */
export const emulatorDemoPay = onCall({ region: REGION }, async (request) => {
  if (!isEmulator) throw new HttpsError('permission-denied', 'Not available.');
  const p = z.object({ providerOrderId: z.string().max(60), amountPaise: z.number().int().positive(), outcome: z.enum(['success', 'failure']) }).parse(request.data);
  const provider = context().payments;
  if (!(provider instanceof DemoPaymentProvider)) throw new HttpsError('failed-precondition', 'Razorpay test keys are configured — use Razorpay test mode instead.');
  return provider.simulate(p.providerOrderId, p.amountPaise, p.outcome);
});
