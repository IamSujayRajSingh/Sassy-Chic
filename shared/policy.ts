import { anchor, escapeHtml, renderMarkdown } from './markdown';
import type { PublicSettings } from './types';

/**
 * Policy pages (Terms & Conditions, Shipping & Returns, Privacy): admin-managed markdown split into numbered
 * sections, with business values filled from Settings so the policy text, checkout, the support assistant
 * and return eligibility always state the same numbers.
 */

type PolicySettings = Pick<PublicSettings, 'contact' | 'returnDays' | 'exchangeDays' | 'processingTimeText' | 'metroDeliveryText' | 'otherDeliveryText' | 'grievanceOfficer'>;

/** Canonical routes of the brand and policy pages. */
export const POLICY_ROUTES = {
  about: '/pages/about-us',
  terms: '/pages/terms-and-conditions',
  shipping: '/pages/shipping-and-returns-policy',
  privacy: '/pages/privacy-policy',
} as const;

/** Slugs served under /pages/{slug} (stored as `pages/{slug}`). */
export const POLICY_PAGE_SLUGS = ['about-us', 'terms-and-conditions', 'shipping-and-returns-policy', 'privacy-policy'] as const;

/** Older URLs (earlier site versions, the client's HTML files) → canonical routes (301). */
export const LEGACY_PAGE_REDIRECTS: Record<string, string> = {
  '/about': POLICY_ROUTES.about,
  '/about-us': POLICY_ROUTES.about,
  '/terms': POLICY_ROUTES.terms,
  '/terms-and-conditions': POLICY_ROUTES.terms,
  '/policies/terms': POLICY_ROUTES.terms,
  '/shipping': POLICY_ROUTES.shipping,
  '/returns': POLICY_ROUTES.shipping,
  '/shipping-and-returns': POLICY_ROUTES.shipping,
  '/shipping-and-returns-policy': POLICY_ROUTES.shipping,
  '/pages/shipping-and-returns': POLICY_ROUTES.shipping,
  '/policies/shipping': POLICY_ROUTES.shipping,
  '/policies/returns': `${POLICY_ROUTES.shipping}#returns-policy`,
  '/privacy': POLICY_ROUTES.privacy,
  '/privacy-policy': POLICY_ROUTES.privacy,
  '/policies/privacy': POLICY_ROUTES.privacy,
};

/** Rewrites a stored link that points at an old policy URL (footer, announcements, FAQs) to its canonical route. */
export function canonicalPolicyHref(href: string): string {
  const [path = '', hash] = href.split('#');
  const target = LEGACY_PAGE_REDIRECTS[path];
  if (!target) return href;
  return hash && !target.includes('#') ? `${target}#${hash}` : target;
}

/** Fills {supportEmail}, {returnDays}, {exchangeDays}, {processingTime}, {metroDelivery}, {otherDelivery}. */
export function fillPolicyTokens(text: string, s: PolicySettings): string {
  return text
    .replace(/\{supportEmail\}/g, s.contact.email)
    .replace(/\{returnDays\}/g, String(s.returnDays))
    .replace(/\{exchangeDays\}/g, String(s.exchangeDays))
    .replace(/\{processingTime\}/g, s.processingTimeText)
    .replace(/\{metroDelivery\}/g, s.metroDeliveryText)
    .replace(/\{otherDelivery\}/g, s.otherDeliveryText);
}

export interface PolicySection {
  id: string;
  /** Two-digit section number, e.g. "07". */
  number: string;
  title: string;
  html: string;
}

/** Splits a policy body into its introduction and `## ` sections (each rendered safely). */
export function renderPolicy(body: string, s: PolicySettings, options: { widgets?: Record<string, string> } = {}): { introHtml: string; sections: PolicySection[] } {
  const text = fillPolicyTokens(body.replace(/\r\n/g, '\n'), s);
  const parts = text.split(/\n(?=## )/);
  const first = parts[0] ?? '';
  const intro = first.startsWith('## ') ? '' : first;
  const sections = parts.filter((p) => p.startsWith('## ')).map((part, i) => {
    const nl = part.indexOf('\n');
    const title = (nl === -1 ? part : part.slice(0, nl)).slice(3).trim();
    const rest = nl === -1 ? '' : part.slice(nl + 1);
    return { id: anchor(title) || `section-${i + 1}`, number: String(i + 1).padStart(2, '0'), title, html: renderMarkdown(rest, options) };
  });
  return { introHtml: renderMarkdown(intro, options), sections };
}

/** Grievance Officer details table. Only configured rows are shown — never placeholders. */
export function grievanceOfficerHtml(s: PolicySettings): string {
  const g = s.grievanceOfficer;
  const email = g.email.trim() || s.contact.email.trim();
  const rows: [string, string][] = [];
  if (g.name.trim()) rows.push(['Name', escapeHtml(g.name.trim())]);
  if (g.designation.trim()) rows.push(['Designation', escapeHtml(g.designation.trim())]);
  if (email) rows.push(['Email', `<a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a>`]);
  if (g.phone.trim()) rows.push(['Phone', `<a href="tel:${escapeHtml(g.phone.replace(/[^\d+]/g, ''))}">${escapeHtml(g.phone.trim())}</a>`]);
  if (g.address.trim()) rows.push(['Address', escapeHtml(g.address.trim())]);
  if (!rows.length) return '';
  return `<div class="table-scroll"><table class="table-details"><tbody>${rows.map(([k, v]) => `<tr><th scope="row">${k}</th><td>${v}</td></tr>`).join('')}</tbody></table></div>`;
}

/** Normalised WhatsApp link, or null when no valid official number is configured. */
export function whatsappHref(number: string): string | null {
  const digits = number.replace(/[^\d]/g, '');
  if (digits.length < 10 || digits.length > 15) return null;
  return `https://wa.me/${digits.length === 10 ? `91${digits}` : digits}`;
}

/** Customer support card used at the end of policies. Shows only configured channels. */
export function supportContactHtml(s: PolicySettings, siteUrl: string): string {
  const host = siteUrl.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const rows = [`<p><strong>Website:</strong> <a href="${escapeHtml(siteUrl)}">${escapeHtml(host)}</a></p>`];
  if (s.contact.email) rows.push(`<p><strong>Email:</strong> <a href="mailto:${escapeHtml(s.contact.email)}">${escapeHtml(s.contact.email)}</a></p>`);
  const wa = whatsappHref(s.contact.whatsapp);
  if (wa) rows.push(`<p><strong>WhatsApp:</strong> <a href="${wa}" rel="noopener noreferrer" target="_blank">${escapeHtml(s.contact.whatsapp)}</a></p>`);
  if (s.contact.phone) rows.push(`<p><strong>Phone:</strong> <a href="tel:${escapeHtml(s.contact.phone.replace(/[^\d+]/g, ''))}">${escapeHtml(s.contact.phone)}</a></p>`);
  if (s.contact.hours) rows.push(`<p><strong>Hours:</strong> ${escapeHtml(s.contact.hours)}</p>`);
  return `<div class="contact-card"><p class="contact-card-title">Sassy Chic Customer Support</p>${rows.join('')}</div>`;
}

/** "1 December 2026" from "2026-12-01" (dates are calendar dates, not instants). */
export function formatPolicyDate(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!m) return isoDate;
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return `${Number(m[3])} ${months[Number(m[2]) - 1] ?? ''} ${m[1]}`;
}
