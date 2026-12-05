import { matchFaq, policyAnswer } from '@shared/support';
import type { PublicSettings, SupportActionId, SupportSettings } from '@shared/types';

/**
 * How the support assistant answers a free-text question. Today: rule-based (FAQs, live policies and the
 * catalogue search). To add an approved AI provider later, implement `SupportResponder` behind a server
 * endpoint and return the same `SupportReply` shape — the panel does not change.
 */
export interface SupportReply {
  text: string;
  links?: { label: string; href: string }[];
  /** Suggest one of the quick actions (e.g. order tracking). */
  action?: SupportActionId;
  /** Products from the catalogue search. */
  products?: { label: string; href: string; image?: string }[];
  /** True when nothing matched — the panel offers human support. */
  escalate?: boolean;
}

export interface SupportResponder {
  answer(question: string): Promise<SupportReply>;
}

const INTENTS: { action: SupportActionId; words: RegExp }[] = [
  { action: 'track', words: /\b(track|tracking|where('?s| is) my (order|parcel|package)|order status|awb|shipped yet)\b/i },
  { action: 'returns', words: /\b(return|returns|exchange|refund|replace|cancel)\b/i },
  { action: 'shipping', words: /\b(shipping|delivery|deliver|dispatch|courier|cod|cash on delivery|pin ?code)\b/i },
  { action: 'fit', words: /\b(size|sizing|fit|measure|measurement|bust|waist|hip)\b/i },
];

const GENERIC = new Set(['tell', 'about', 'what', 'which', 'have', 'does', 'this', 'that', 'there', 'with', 'want', 'need', 'looking', 'show', 'please', 'more', 'info', 'information', 'details', 'product', 'products', 'something', 'anything', 'available', 'your', 'from', 'like', 'would']);

export function ruleBasedResponder(support: SupportSettings, settings: PublicSettings, search: (q: string) => Promise<{ label: string; href: string; image?: string; type: string }[]>): SupportResponder {
  return {
    async answer(question) {
      const q = question.trim().slice(0, 300);
      const faq = matchFaq(q, support.faqs);
      if (faq) return { text: faq.faq.answer, links: faq.faq.href ? [{ label: 'Read more', href: faq.faq.href }] : [] };
      const intent = INTENTS.find((i) => i.words.test(q));
      if (intent?.action === 'shipping') return { text: policyAnswer('shipping', settings), links: [{ label: 'Shipping policy', href: '/pages/shipping-and-returns-policy' }] };
      if (intent?.action === 'returns') return { text: policyAnswer('returns', settings), links: [{ label: 'Returns & exchanges policy', href: '/pages/shipping-and-returns-policy#returns-policy' }, { label: 'Your orders', href: '/account' }] };
      if (intent?.action === 'track') return { text: 'I can look that up — enter your order number and the email or mobile number used at checkout.', action: 'track' };
      if (intent?.action === 'fit') return { text: 'Each product page has a size guide and a Discover your size tool that uses that product’s measurements.', links: [{ label: 'Find your fit', href: '/find-your-fit' }, { label: 'Size guide', href: '/size-guide' }] };
      // Catalogue search: the whole question first, then its most specific words ("corset", "linen"…).
      let products: SupportReply['products'] = [];
      const words = [...new Set(q.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').split(/\s+/).filter((w) => w.length >= 4 && !GENERIC.has(w)))].sort((a, b) => b.length - a.length);
      for (const term of [q, ...words].slice(0, 4)) {
        try {
          products = (await search(term)).filter((s) => s.type === 'product').slice(0, 4).map(({ label, href, image }) => ({ label, href, ...(image ? { image } : {}) }));
        } catch {
          products = [];
        }
        if (products.length) break;
      }
      if (products.length) return { text: 'These pieces match what you asked about:', products, escalate: true };
      return { text: 'I don’t have an answer for that yet. Our team can help — send us a message and we’ll reply by email.', escalate: true };
    },
  };
}
