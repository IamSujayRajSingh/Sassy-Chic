import type { PublicSettings, QrSettings, ReturnPolicySnapshot, StoreSettings } from './types';

/** Effective date of the client's current Shipping & Returns Policy. */
export const RETURN_POLICY_VERSION = '2026-12-01';

/**
 * Business rules. Return/exchange windows, processing and delivery estimates follow the client's
 * Shipping & Returns Policy and Terms & Conditions (references/, last updated 1 December 2026).
 * Shipping fees, the free-shipping threshold, COD and coupons are unchanged from the earlier approved
 * configuration — the policy documents do not set new values for them.
 * All values are editable in Admin → Settings (`policiesApproved` records the client's confirmation).
 */
export const DEFAULT_SETTINGS: StoreSettings = {
  currency: 'INR',
  freeShippingThresholdPaise: 299_900,
  standardShippingPaise: 14_900,
  codEnabled: true,
  codLimitPaise: 1_000_000,
  codFeePaise: 0,
  exchangeDays: 7,
  returnDays: 7,
  cancellationWindowHours: 24,
  // Used only where a refund is due (cancelled paid orders, or a remedy under consumer law).
  refundProcessingDays: '5–7 business days',
  metroDeliveryText: '4–6 business days',
  otherDeliveryText: '6–8 business days',
  manualZones: [],
  taxInclusive: true,
  // Apparel GST slabs as understood at build time. Confirm with the client's accountant.
  taxSlabs: [
    { maxUnitPricePaise: 250_000, ratePercent: 5 },
    { maxUnitPricePaise: null, ratePercent: 18 },
  ],
  gstin: '',
  reservationMinutes: 30,
  lowStockDefault: 3,
  // Customer support email named in the client's Terms & Conditions and Shipping & Returns Policy.
  // WhatsApp stays empty (and hidden) until the client supplies an official number.
  contact: { email: 'info@sassychic.co.in', phone: '', whatsapp: '', address: '', hours: '' },
  social: {},
  promoMessage: 'Extra 10% off with code SASSY10 at checkout',
  // Revision 3: homepage-only fixed QR widget. Stays off until a real destination exists.
  qr: { enabled: false, imageUrl: '', destinationUrl: '', caption: 'Scan to shop on your phone', mode: 'auto', showOnMobile: false },
  processingTimeText: '1–3 business days',
  returnPolicyVersion: RETURN_POLICY_VERSION,
  changeOfMindRefunds: false,
  // Name and designation must come from the client — never placeholders. Missing values block launch.
  grievanceOfficer: { name: '', designation: '', email: '', phone: '', address: '' },
  policiesApproved: false,
  codPurchaseMilestone: 'order_confirmed',
};

/**
 * Rules that applied to orders placed before return policies were versioned (the provisional 15-day
 * windows shown on the site at the time). Used so existing customers keep the rights they bought with.
 */
export const LEGACY_RETURN_POLICY: ReturnPolicySnapshot = { version: 'legacy', returnDays: 15, exchangeDays: 15, changeOfMindRefunds: true };

/** Snapshot stored on a new order. */
export function returnPolicySnapshot(s: Pick<StoreSettings, 'returnPolicyVersion' | 'returnDays' | 'exchangeDays' | 'changeOfMindRefunds'>): ReturnPolicySnapshot {
  return { version: s.returnPolicyVersion, returnDays: s.returnDays, exchangeDays: s.exchangeDays, changeOfMindRefunds: s.changeOfMindRefunds };
}

/** The return/exchange rules for an order: its own snapshot, or the legacy rules for older orders. */
export function returnPolicyForOrder(order: { returnPolicy?: ReturnPolicySnapshot }): ReturnPolicySnapshot {
  return order.returnPolicy ?? LEGACY_RETURN_POLICY;
}

/** Grievance Officer details required before commercial launch that are still missing. */
export function missingGrievanceDetails(g: StoreSettings['grievanceOfficer'], supportEmail: string): string[] {
  const missing: string[] = [];
  if (!g.name.trim()) missing.push('name');
  if (!g.designation.trim()) missing.push('designation');
  if (!(g.email.trim() || supportEmail.trim())) missing.push('email');
  return missing;
}

export function publicSettings(s: StoreSettings): PublicSettings {
  return {
    currency: s.currency,
    freeShippingThresholdPaise: s.freeShippingThresholdPaise,
    standardShippingPaise: s.standardShippingPaise,
    codEnabled: s.codEnabled,
    codLimitPaise: s.codLimitPaise,
    exchangeDays: s.exchangeDays,
    returnDays: s.returnDays,
    refundProcessingDays: s.refundProcessingDays,
    metroDeliveryText: s.metroDeliveryText,
    otherDeliveryText: s.otherDeliveryText,
    contact: s.contact,
    social: s.social,
    promoMessage: s.promoMessage,
    qr: qrVisible(s.qr) ? s.qr : { ...s.qr, enabled: false },
    processingTimeText: s.processingTimeText,
    changeOfMindRefunds: s.changeOfMindRefunds,
    grievanceOfficer: s.grievanceOfficer,
  };
}

/**
 * The QR widget is shown only when enabled with a valid https destination, and — for an uploaded code —
 * an image. Automatic codes are generated from the destination itself, so they always encode it.
 */
export function qrVisible(qr: StoreSettings['qr']): boolean {
  if (!qr.enabled) return false;
  if ((qr.mode ?? 'image') === 'image' && !qr.imageUrl) return false;
  try {
    const u = new URL(qr.destinationUrl);
    return u.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Built into the site at the client's request (10 Dec 2026): the homepage QR opens the client's Bold & Blend
 * Android app (Bold & Blend is the Sassy Chic client's own brand). Tablets and larger only, like the admin default.
 */
export const BUILT_IN_QR: QrSettings = {
  enabled: true,
  imageUrl: '',
  destinationUrl: 'https://play.google.com/store/apps/details?id=com.b2c.boldandblend',
  caption: 'Scan to get the Bold & Blend app on Android',
  mode: 'auto',
  showOnMobile: false,
};

/**
 * The homepage QR: the code set up in Admin → Homepage → Homepage QR widget when it is switched on and valid,
 * otherwise the built-in Bold & Blend code. Applied where the homepage renders, so it needs no data change.
 */
export function homepageQr(qr: QrSettings): QrSettings {
  return qrVisible(qr) ? qr : BUILT_IN_QR;
}

/** App-store hosts that make an "app" label truthful. */
const APP_HOSTS = ['apps.apple.com', 'itunes.apple.com', 'play.google.com', 'onelink.me', 'app.link', 'page.link'];

/** True when the destination is an app download link (App Store, Google Play or a store smart link). */
export function isAppDownloadUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && APP_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

/** A caption may mention an app only when the code actually points to an app download. */
export function qrCaptionProblem(caption: string, destinationUrl: string): string | null {
  return /\bapps?\b/i.test(caption) && !isAppDownloadUrl(destinationUrl)
    ? 'Only mention an app when the destination is an App Store or Google Play link.'
    : null;
}

export function mergeSettings(stored: Partial<StoreSettings> | undefined): StoreSettings {
  return { ...DEFAULT_SETTINGS, ...(stored ?? {}), contact: { ...DEFAULT_SETTINGS.contact, ...(stored?.contact ?? {}) }, grievanceOfficer: { ...DEFAULT_SETTINGS.grievanceOfficer, ...(stored?.grievanceOfficer ?? {}) }, qr: { ...DEFAULT_SETTINGS.qr, ...(stored?.qr ?? {}), mode: stored?.qr?.mode ?? (stored?.qr?.imageUrl ? 'image' : DEFAULT_SETTINGS.qr.mode) } };
}

/** Business date (Asia/Kolkata) for reporting, e.g. "2026-11-27". */
export function businessDate(epochMs: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(epochMs));
}

/** Start of the Asia/Kolkata business day containing epochMs, as UTC epoch ms. */
export function startOfBusinessDay(epochMs: number): number {
  const IST = 330 * 60_000;
  const local = epochMs + IST;
  return local - (local % 86_400_000) - IST;
}

export function formatDateIST(epochMs: number, withTime = false): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}),
  }).format(new Date(epochMs));
}
