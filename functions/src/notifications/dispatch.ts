import { onSchedule } from 'firebase-functions/v2/scheduler';
import { formatINR } from '../../../shared/money';
import { ORDER_STATUS_LABEL } from '../../../shared/order-state';
import type { Order } from '../../../shared/types';
import { db, REGION, EMAIL_PROVIDER, EMAIL_FROM, EMAIL_PROVIDER_API_KEY, WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_TEMPLATE_LANG, META_CAPI_ACCESS_TOKEN, META_PIXEL_ID, SITE_URL, configured, isEmulator } from '../lib/runtime';

interface QueuedNotification {
  id: string;
  orderId: string;
  kind: string;
  channels: string[];
  state: 'queued' | 'sent' | 'failed' | 'skipped';
  attempts: number;
  nextAttemptAt: number;
  sent?: string[];
}

const SUBJECTS: Record<string, (o: Order) => string> = {
  order_confirmation: (o) => `Your Sassy Chic order ${o.number} is confirmed`,
  payment_failed: (o) => `Payment pending for order ${o.number}`,
  order_shipped: (o) => `Your order ${o.number} is on its way`,
  order_delivered: (o) => `Your order ${o.number} was delivered`,
  order_cancelled: (o) => `Your order ${o.number} was cancelled`,
  refund_initiated: (o) => `Refund initiated for order ${o.number}`,
  return_update: (o) => `Update on your return for ${o.number}`,
};

function escape(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}

function emailHtml(o: Order, kind: string): string {
  const rows = o.lines.map((l) => `<tr><td style="padding:6px 0">${escape(l.name)} · ${escape(l.colour)} · ${escape(l.size)} × ${l.quantity}</td><td style="text-align:right">${formatINR(l.lineTotalPaise - l.discountPaise)}</td></tr>`).join('');
  const track = o.shipment?.trackingUrl ? `<p><a href="${escape(o.shipment.trackingUrl)}">Track your parcel (${escape(o.shipment.courier)} · ${escape(o.shipment.awb)})</a></p>` : '';
  return `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#12151f">
  <p style="letter-spacing:.3em;text-transform:uppercase;font-family:Georgia,serif">Sassy · Chic</p>
  <h1 style="font-weight:500;font-family:Georgia,serif">${escape(SUBJECTS[kind]?.(o) ?? `Update on ${o.number}`)}</h1>
  <p>Hi ${escape(o.customer.name.split(' ')[0] ?? '')}, your order status is <strong>${escape(ORDER_STATUS_LABEL[o.orderStatus])}</strong>.</p>
  ${track}
  <table style="width:100%;border-collapse:collapse">${rows}<tr><td style="padding-top:8px;border-top:1px solid #ddd"><strong>Total</strong></td><td style="text-align:right;padding-top:8px;border-top:1px solid #ddd"><strong>${formatINR(o.totalPaise)}</strong></td></tr></table>
  <p><a href="${escape(SITE_URL.value())}/track-order">Track your order</a> · Need help? Reply to this email.</p></div>`;
}

async function sendEmail(o: Order, kind: string): Promise<'sent' | 'skipped'> {
  const provider = EMAIL_PROVIDER.value();
  const key = EMAIL_PROVIDER_API_KEY.value();
  if (provider === 'none' || !configured(key) || !EMAIL_FROM.value()) return 'skipped';
  const subject = SUBJECTS[kind]?.(o) ?? `Update on your order ${o.number}`;
  const html = emailHtml(o, kind);
  const res = provider === 'sendgrid'
    ? await fetch('https://api.sendgrid.com/v3/mail/send', { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ personalizations: [{ to: [{ email: o.customer.email }] }], from: { email: EMAIL_FROM.value(), name: 'Sassy Chic' }, subject, content: [{ type: 'text/html', value: html }] }) })
    : await fetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ from: `Sassy Chic <${EMAIL_FROM.value()}>`, to: [o.customer.email], subject, html }) });
  if (!res.ok) throw new Error(`email_${res.status}`);
  return 'sent';
}

/** WhatsApp Cloud API template message. Templates must be approved in Meta Business Manager with these names. */
async function sendWhatsApp(o: Order, kind: string): Promise<'sent' | 'skipped'> {
  const token = WHATSAPP_ACCESS_TOKEN.value();
  const phoneId = WHATSAPP_PHONE_NUMBER_ID.value();
  if (!configured(token) || !configured(phoneId) || !o.consent.whatsapp) return 'skipped';
  const template = `sassy_${kind}`;
  const res = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(phoneId)}/messages`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to: `91${o.customer.phone}`, type: 'template', template: { name: template, language: { code: WHATSAPP_TEMPLATE_LANG.value() }, components: [{ type: 'body', parameters: [{ type: 'text', text: o.customer.name.split(' ')[0] ?? '' }, { type: 'text', text: o.number }] }] } }),
  });
  if (!res.ok) throw new Error(`whatsapp_${res.status}`);
  return 'sent';
}

async function sha(v: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v.trim().toLowerCase()));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Meta Conversions API Purchase. event_id = order id (matches the browser Pixel event for de-duplication).
 * Only hashed email/phone (as Meta requires) and order value/content ids are sent — never addresses or payment data.
 */
async function sendCapiPurchase(o: Order): Promise<'sent' | 'skipped'> {
  const token = META_CAPI_ACCESS_TOKEN.value();
  const pixel = META_PIXEL_ID.value();
  if (!configured(token) || !pixel || !o.consent.marketing) return 'skipped';
  const res = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(pixel)}/events?access_token=${encodeURIComponent(token)}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      data: [{
        event_name: 'Purchase', event_time: Math.floor(Date.now() / 1000), event_id: o.id, action_source: 'website', event_source_url: `${SITE_URL.value()}/order-confirmation`,
        user_data: { em: [await sha(o.customer.email)], ph: [await sha(`91${o.customer.phone}`)], ...(o.attribution.fbp ? { fbp: o.attribution.fbp } : {}), ...(o.attribution.fbc ? { fbc: o.attribution.fbc } : {}) },
        custom_data: { currency: 'INR', value: o.totalPaise / 100, content_type: 'product', content_ids: o.lines.map((l) => l.productId), contents: o.lines.map((l) => ({ id: l.productId, quantity: l.quantity })), order_id: o.number },
      }],
    }),
  });
  if (!res.ok) throw new Error(`capi_${res.status}`);
  return 'sent';
}

/** Delivers the transactional outbox with retries and exponential backoff. */
export const dispatchNotifications = onSchedule({ schedule: 'every 2 minutes', region: REGION, timeZone: 'Asia/Kolkata', secrets: [EMAIL_PROVIDER_API_KEY, WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, META_CAPI_ACCESS_TOKEN] }, async () => {
  const due = await db.query<QueuedNotification>('notifications', { where: [['state', '==', 'queued'], ['nextAttemptAt', '<=', Date.now()]], orderBy: [['nextAttemptAt', 'asc']], limit: 50 });
  for (const n of due) {
    const order = await db.get<Order>('orders', n.orderId);
    if (!order) {
      await db.update('notifications', n.id, { state: 'skipped', reason: 'order_missing' });
      continue;
    }
    const sent = new Set(n.sent ?? []);
    try {
      for (const channel of n.channels) {
        if (sent.has(channel)) continue;
        if (isEmulator) {
          console.info('notification_emulated', { kind: n.kind, channel }); // never contacts real providers locally
          sent.add(channel);
          continue;
        }
        const r = channel === 'email' ? await sendEmail(order, n.kind) : channel === 'whatsapp' ? await sendWhatsApp(order, n.kind) : channel === 'meta_capi' ? await sendCapiPurchase(order) : 'skipped';
        if (r) sent.add(channel);
      }
      await db.update('notifications', n.id, { state: 'sent', sent: [...sent], sentAt: Date.now() });
      if (n.kind === 'capi_purchase') await db.update('orders', order.id, { purchaseEventSent: true });
    } catch (e) {
      const attempts = n.attempts + 1;
      await db.update('notifications', n.id, { attempts, sent: [...sent], state: attempts >= 6 ? 'failed' : 'queued', nextAttemptAt: Date.now() + 2 ** attempts * 60_000, lastError: (e as Error).message.slice(0, 80) });
    }
  }
});
