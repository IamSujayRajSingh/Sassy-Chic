import { onRequest } from 'firebase-functions/v2/https';
import { handleRazorpayWebhook } from '../../shared/services/payments';
import { applyShippingUpdate } from '../../shared/services/orders';
import { safeEqualHex, webSha256, ServiceError } from '../../shared/services/context';
import { AlreadyExistsError } from '../../shared/services/db';
import { context, db, REGION, RAZORPAY_WEBHOOK_SECRET, RAZORPAY_KEY_SECRET, SHIPPING_WEBHOOK_SECRET, SHIPROCKET_CREDENTIALS, configured } from './lib/runtime';
import { mapShiprocketStatus } from './shipping/shiprocket';

/**
 * Razorpay webhook: verifies X-Razorpay-Signature over the exact raw body, de-duplicates by event id,
 * then settles payments idempotently. Configure in Razorpay Dashboard → Webhooks with events:
 * payment.authorized, payment.captured, payment.failed, order.paid, refund.processed, refund.failed.
 */
export const razorpayWebhook = onRequest({ region: REGION, secrets: [RAZORPAY_WEBHOOK_SECRET, RAZORPAY_KEY_SECRET], maxInstances: 10 }, async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).send('Method not allowed');
    return;
  }
  const secret = RAZORPAY_WEBHOOK_SECRET.value();
  if (!configured(secret)) {
    res.status(503).send('Not configured');
    return;
  }
  try {
    const result = await handleRazorpayWebhook(context(), {
      rawBody: req.rawBody.toString('utf8'),
      signature: String(req.get('x-razorpay-signature') ?? ''),
      secret,
      eventId: req.get('x-razorpay-event-id') ?? null,
    });
    res.status(200).json(result);
  } catch (e) {
    if (e instanceof ServiceError && e.code === 'permission-denied') {
      res.status(401).send('Invalid signature');
      return;
    }
    console.error('razorpay_webhook_error', { message: (e as Error).message?.slice(0, 200) });
    res.status(500).send('Error'); // Razorpay retries non-2xx responses
  }
});

/**
 * Shipping status webhook (Shiprocket). Shiprocket sends a static token header (`x-api-key`) configured
 * in its dashboard; we compare it with SHIPPING_WEBHOOK_SECRET in constant time and de-duplicate updates.
 */
export const shippingWebhook = onRequest({ region: REGION, secrets: [SHIPPING_WEBHOOK_SECRET, SHIPROCKET_CREDENTIALS], maxInstances: 10 }, async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).send('Method not allowed');
    return;
  }
  const secret = SHIPPING_WEBHOOK_SECRET.value();
  const supplied = String(req.get('x-api-key') ?? '').trim();
  if (!configured(secret) || !supplied || !safeEqualHex(await webSha256(secret.trim()), await webSha256(supplied))) {
    // Enough to tell "no token sent" from "wrong or shortened token" without logging the token itself.
    console.warn('shipping_webhook_unauthorized', { configured: configured(secret), tokenSent: !!supplied, tokenLength: supplied.length, expectedLength: secret.trim().length });
    res.status(401).send('Unauthorized');
    return;
  }
  const body = req.body as { awb?: string; current_status?: string; shipment_status?: string; current_timestamp?: string };
  const awb = String(body.awb ?? '').slice(0, 40);
  const statusText = String(body.current_status ?? body.shipment_status ?? '');
  const mapped = mapShiprocketStatus(statusText);
  if (!awb || !mapped) {
    res.status(200).json({ status: 'ignored' });
    return;
  }
  const eventKey = (await webSha256(`${awb}|${statusText}|${body.current_timestamp ?? ''}`)).slice(0, 40);
  try {
    await db.create('webhookEvents', `ship_${eventKey}`, { provider: 'shiprocket', awb, status: mapped, receivedAt: Date.now() });
  } catch (e) {
    if (e instanceof AlreadyExistsError) {
      res.status(200).json({ status: 'duplicate' });
      return;
    }
    throw e;
  }
  const outcome = await applyShippingUpdate(context(), awb, mapped, statusText);
  res.status(200).json({ status: outcome });
});
