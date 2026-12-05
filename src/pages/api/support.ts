import type { APIRoute } from 'astro';
import { supportContact } from '@shared/support';
import { catalogue } from '../../lib/catalogue/source';

/**
 * Support assistant configuration (FAQs, quick actions, contact channels, live policy values).
 * Loaded only when a shopper opens the assistant. Public, non-personal data — cacheable.
 */
export const GET: APIRoute = async () => {
  try {
    const content = await catalogue().content();
    if (!content.support) return Response.json({ support: null }, { status: 404, headers: { 'cache-control': 'public, max-age=60' } });
    const s = content.settings;
    const body = {
      support: content.support,
      contact: supportContact(content.support, s),
      settings: {
        currency: s.currency, freeShippingThresholdPaise: s.freeShippingThresholdPaise, standardShippingPaise: s.standardShippingPaise, codEnabled: s.codEnabled, codLimitPaise: s.codLimitPaise,
        exchangeDays: s.exchangeDays, returnDays: s.returnDays, refundProcessingDays: s.refundProcessingDays, metroDeliveryText: s.metroDeliveryText, otherDeliveryText: s.otherDeliveryText,
        contact: s.contact, social: s.social, promoMessage: s.promoMessage, qr: s.qr,
        processingTimeText: s.processingTimeText, changeOfMindRefunds: s.changeOfMindRefunds, grievanceOfficer: s.grievanceOfficer,
      },
    };
    return new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=60' } });
  } catch {
    return Response.json({ support: null }, { status: 503 });
  }
};
