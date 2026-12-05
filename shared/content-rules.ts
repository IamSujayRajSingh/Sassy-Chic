import { formatINR } from './money';
import type { Announcement, HomepageSection, MessageRequirement, PublicSettings, SiteMessage } from './types';

/**
 * Makes promotional copy truthful: a message that depends on a business setting is shown only when
 * that setting is actually on, and placeholders are filled from the live values (never shown raw).
 */
export interface MessageContext {
  settings: Pick<PublicSettings, 'freeShippingThresholdPaise' | 'exchangeDays' | 'returnDays' | 'codEnabled'>;
  /** Coupon codes that are active and within their validity window right now. */
  activeCoupons: Set<string>;
}

export function requirementMet(req: MessageRequirement, ctx: MessageContext): boolean {
  switch (req) {
    case 'freeShipping':
      return ctx.settings.freeShippingThresholdPaise > 0;
    case 'returns':
      return ctx.settings.returnDays > 0;
    case 'exchanges':
      return ctx.settings.exchangeDays > 0;
    case 'cod':
      return ctx.settings.codEnabled;
    default:
      return req.startsWith('coupon:') && ctx.activeCoupons.has(req.slice(7).toUpperCase());
  }
}

export function fillTokens(text: string, ctx: MessageContext): string {
  return text
    .replace(/\{freeShippingThreshold\}/g, formatINR(ctx.settings.freeShippingThresholdPaise))
    .replace(/\{exchangeDays\}/g, String(ctx.settings.exchangeDays))
    .replace(/\{returnDays\}/g, String(ctx.settings.returnDays));
}

/** True if the text still contains an unresolved placeholder such as ₹X or {token}. */
export function hasPlaceholder(text: string): boolean {
  return /\{[a-zA-Z]+\}|₹\s?X\b/.test(text);
}

export function resolveMessages<T extends { text: string; detail?: string; enabled: boolean; requires?: MessageRequirement[] }>(items: T[], ctx: MessageContext): T[] {
  return items
    .filter((m) => m.enabled && (m.requires ?? []).every((r) => requirementMet(r, ctx)))
    .map((m) => ({ ...m, text: fillTokens(m.text, ctx), ...(m.detail !== undefined ? { detail: fillTokens(m.detail, ctx) } : {}) }))
    .filter((m) => m.text.trim() && !hasPlaceholder(m.text));
}

export function resolveAnnouncements(items: Announcement[], ctx: MessageContext): Announcement[] {
  return resolveMessages(items, ctx);
}

/** Applies message rules to marquee/trust sections. Sections left with no messages keep their legacy text. */
export function resolveSections(sections: HomepageSection[], ctx: MessageContext): HomepageSection[] {
  return sections.map((s) => (s.messages ? { ...s, messages: resolveMessages<SiteMessage>(s.messages, ctx) } : s));
}

export function activeCouponCodes(coupons: { code: string; active: boolean; startsAt: number | null; endsAt: number | null; usageLimit: number | null; usedCount: number }[], now: number): Set<string> {
  return new Set(
    coupons
      .filter((c) => c.active && (!c.startsAt || c.startsAt <= now) && (!c.endsAt || c.endsAt >= now) && (c.usageLimit === null || c.usedCount < c.usageLimit))
      .map((c) => c.code.toUpperCase()),
  );
}

/** Exact newsletter consent wording approved by the client. Stored with each subscription. */
export const NEWSLETTER_CONSENT = {
  version: '2026-11-r2',
  text: 'I agree to receive marketing emails from Sassy Chic. Unsubscribe anytime. Privacy policy.',
} as const;

/** A promotion that names a coupon code ("… with code SASSY10 …") is shown only while that coupon is active. */
export function truthfulPromo(text: string, activeCoupons: Set<string>): string {
  const code = /\bcode\s+([A-Za-z0-9_-]{3,24})\b/i.exec(text)?.[1];
  return code && !activeCoupons.has(code.toUpperCase()) ? '' : text;
}
