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
  qr: { enabled: false, imageUrl: '', destinationUrl: '', caption: 'Scan to shop on your phone' },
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

/** The QR card is shown only when an image and a valid https destination are both supplied. */
export function qrVisible(qr: StoreSettings['qr']): boolean {
  if (!qr.enabled || !qr.imageUrl) return false;
  try {
    const u = new URL(qr.destinationUrl);
    return u.protocol === 'https:';
  } catch {
    return false;
  }
}

export function mergeSettings(stored: Partial<StoreSettings> | undefined): StoreSettings {
  return { ...DEFAULT_SETTINGS, ...(stored ?? {}), contact: { ...DEFAULT_SETTINGS.contact, ...(stored?.contact ?? {}) }, qr: { ...DEFAULT_SETTINGS.qr, ...(stored?.qr ?? {}) } };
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
