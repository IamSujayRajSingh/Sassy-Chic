import type { PublicSettings, StoreSettings } from './types';

/**
 * PROVISIONAL business rules taken from the client prototype.
 * They are seeded as editable settings and must be approved by the client before launch
 * (`policiesApproved` stays false until an admin confirms them).
 */
export const DEFAULT_SETTINGS: StoreSettings = {
  currency: 'INR',
  freeShippingThresholdPaise: 299_900,
  standardShippingPaise: 14_900,
  codEnabled: true,
  codLimitPaise: 1_000_000,
  codFeePaise: 0,
  exchangeDays: 15,
  returnDays: 15,
  cancellationWindowHours: 24,
  refundProcessingDays: '5–7 business days',
  metroDeliveryText: '2–4 business days',
  otherDeliveryText: '4–7 business days',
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
  contact: { email: '', phone: '', whatsapp: '', address: '', hours: '' },
  social: {},
  promoMessage: 'Extra 10% off with code SASSY10 at checkout',
  // Revision 3: homepage-only fixed QR widget. Stays off until a real destination exists.
  qr: { enabled: false, imageUrl: '', destinationUrl: '', caption: 'Scan to shop on your phone', mode: 'auto', showOnMobile: false },
  policiesApproved: false,
  codPurchaseMilestone: 'order_confirmed',
};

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
  return { ...DEFAULT_SETTINGS, ...(stored ?? {}), contact: { ...DEFAULT_SETTINGS.contact, ...(stored?.contact ?? {}) }, qr: { ...DEFAULT_SETTINGS.qr, ...(stored?.qr ?? {}), mode: stored?.qr?.mode ?? (stored?.qr?.imageUrl ? 'image' : DEFAULT_SETTINGS.qr.mode) } };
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
