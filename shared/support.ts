import { fillPolicyTokens } from './policy';
import type { ContentPage, PublicSettings, SupportFaq, SupportSettings } from './types';

/**
 * Revision 3 — "Sassy Chic Concierge". A rule-based assistant: answers come only from FAQs the store
 * publishes, live policy settings and the catalogue. Nothing is generated or invented; anything it
 * cannot answer is handed to a person (configured contact channels or the support message form).
 * A future AI provider can replace `answerQuestion` behind the same interface (see src/lib/support).
 */

export const SUPPORT_ACTIONS: SupportSettings['quickActions'] = [
  { id: 'track', label: 'Track your order', enabled: true },
  { id: 'returns', label: 'Return & exchange', enabled: true },
  { id: 'fit', label: 'Find your fit', enabled: true },
  { id: 'shipping', label: 'Shipping information', enabled: true },
  { id: 'productQuestions', label: 'Product questions', enabled: true },
  { id: 'contact', label: 'Contact customer support', enabled: true },
];

export const DEFAULT_SUPPORT: SupportSettings = {
  enabled: true,
  name: 'Sassy Chic Concierge',
  logoUrl: '',
  welcomeMessage: 'Welcome to Sassy Chic. How can we help you today?',
  quickActions: SUPPORT_ACTIONS,
  // Store-wide FAQs are added by the team in Admin → Support assistant. Questions on the Contact page
  // (### headings) are also searched, so existing FAQ content is reused rather than duplicated.
  faqs: [],
  email: '',
  phone: '',
  whatsapp: '',
  hours: '',
  escalationUrl: '',
};

export function mergeSupport(stored: Partial<SupportSettings> | null | undefined): SupportSettings {
  const s = { ...DEFAULT_SUPPORT, ...(stored ?? {}) };
  // Keep every known quick action (new ones appear for older records), in the stored order.
  const known = new Map(s.quickActions.map((a) => [a.id, a]));
  const actions = [...s.quickActions.filter((a) => SUPPORT_ACTIONS.some((d) => d.id === a.id)), ...SUPPORT_ACTIONS.filter((d) => !known.has(d.id))];
  return { ...s, quickActions: actions, faqs: (s.faqs ?? []).slice(0, 40) };
}

/** Contact channels shown for human support: assistant overrides first, then the store contact. */
export function supportContact(support: SupportSettings, settings: Pick<PublicSettings, 'contact'>) {
  return {
    email: support.email || settings.contact.email,
    phone: support.phone || settings.contact.phone,
    whatsapp: support.whatsapp || settings.contact.whatsapp,
    hours: support.hours || settings.contact.hours,
    escalationUrl: support.escalationUrl,
  };
}

/** Turns "### Question" + paragraphs in a markdown page (e.g. Contact & FAQs) into FAQ entries. */
export function faqsFromPage(page: Pick<ContentPage, 'body' | 'slug'> | null, settings?: PublicSettings): SupportFaq[] {
  if (!page) return [];
  const out: SupportFaq[] = [];
  const body = settings ? fillPolicyTokens(page.body, settings) : page.body;
  const parts = body.split(/^###\s+/m).slice(1);
  parts.forEach((part, i) => {
    const [first = '', ...rest] = part.split('\n');
    const answer = rest.join('\n').split(/^##\s/m)[0]?.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*\*/g, '').trim() ?? '';
    if (first.trim() && answer) out.push({ id: `${page.slug}-${i + 1}`, question: first.trim(), answer, keywords: [], href: `/${page.slug}`, enabled: true });
  });
  return out;
}

const STOP = new Set(['a', 'an', 'the', 'is', 'are', 'do', 'does', 'i', 'my', 'me', 'you', 'your', 'can', 'how', 'what', 'when', 'where', 'to', 'of', 'for', 'on', 'in', 'it', 'and', 'or', 'with', 'be', 'will', 'there', 'any', 'have', 'has', 'please', 'hi', 'hello']);

function terms(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map((w) => (w.length > 4 && w.endsWith('s') ? w.slice(0, -1) : w));
}

/**
 * Finds the best matching FAQ by term overlap with the question, answer start and keywords.
 * Returns null when nothing is a reasonable match, so the assistant escalates instead of guessing.
 */
export function matchFaq(question: string, faqs: SupportFaq[]): { faq: SupportFaq; score: number } | null {
  const q = [...new Set(terms(question))];
  if (!q.length) return null;
  let best: { faq: SupportFaq; score: number } | null = null;
  for (const faq of faqs.filter((f) => f.enabled)) {
    const strong = new Set([...terms(faq.question), ...faq.keywords.flatMap(terms)]);
    const weak = new Set(terms(faq.answer.slice(0, 400)));
    let score = 0;
    for (const t of q) score += strong.has(t) ? 2 : weak.has(t) ? 0.5 : 0;
    const norm = score / Math.max(2, q.length);
    if (score >= 2 && (!best || norm > best.score)) best = { faq, score: norm };
  }
  return best && best.score >= 0.5 ? best : null;
}

/** Policy answers built from live settings, so numbers always match checkout. */
export function policyAnswer(topic: 'shipping' | 'returns', s: PublicSettings): string {
  const inr = (p: number) => `₹${(p / 100).toLocaleString('en-IN')}`;
  if (topic === 'shipping') {
    return [
      s.freeShippingThresholdPaise > 0 ? `Shipping is free on orders above ${inr(s.freeShippingThresholdPaise)}; below that a ${inr(s.standardShippingPaise)} fee applies.` : `Standard shipping is ${inr(s.standardShippingPaise)}.`,
      `Orders are generally processed within ${s.processingTimeText} (excluding Sundays and public holidays). Estimated delivery: metro cities ${s.metroDeliveryText}, other serviceable locations ${s.otherDeliveryText}; remote locations may take longer. These are estimates, not guaranteed dates.`,
      s.codEnabled ? 'Cash on delivery is available on eligible orders and PIN codes.' : '',
    ].filter(Boolean).join(' ');
  }
  return [
    s.exchangeDays > 0 ? `Exchange requests must be made within ${s.exchangeDays} days of delivery.` : '',
    s.returnDays > 0 ? `Return requests must be made within ${s.returnDays} days of delivery${s.changeOfMindRefunds ? '' : '; change-of-mind returns are handled as exchanges, subject to availability (no change-of-mind refunds)'}.` : '',
    'Items must be unused, unworn and unwashed, with original tags and packaging intact. Start a request from your account (Orders) or contact us with your order number, and wait for our return instructions before sending anything back.',
    'If an item arrives damaged, defective or incorrect, please tell us as soon as possible, preferably within 48 hours, with photographs. This does not affect your rights under consumer law.',
  ].filter(Boolean).join(' ');
}
