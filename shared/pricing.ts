import { allocate, includedTax, percentOf } from './money';
import type { Coupon, PaymentMethod, Paise, Quote, QuoteLine, StoreSettings, TaxSlab } from './types';

/** Authoritative line input — prices and stock read from the database by the caller, never from the browser. */
export interface PricedLineInput {
  productId: string;
  variantId: string;
  sku: string;
  name: string;
  colour: string;
  size: string;
  image: string;
  categoryId: string;
  collectionIds: string[];
  quantity: number;
  unitPricePaise: Paise;
  unitMrpPaise: Paise;
  /** availableStock − reservedStock at read time. */
  sellable: number;
  purchasable: boolean;
  lowStockThreshold: number;
}

export interface CouponContext {
  now: number;
  /** Completed orders the customer has placed (by uid or verified email hash). */
  priorOrders: number;
  /** Times this customer already redeemed this coupon. */
  priorRedemptions: number;
}

export type CouponResult =
  | { ok: true; discountPaise: Paise; eligibleSubtotalPaise: Paise; perLine: Paise[] }
  | { ok: false; reason: string };

export const MAX_LINE_QUANTITY = 10;
export const MAX_CART_LINES = 30;

export function normaliseCouponCode(code: string): string {
  return code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
}

/** Validates coupon eligibility and computes the discount. Pure; callers enforce redemption atomically. */
export function evaluateCoupon(coupon: Coupon | null | undefined, lines: PricedLineInput[], ctx: CouponContext): CouponResult {
  if (!coupon || !coupon.active) return { ok: false, reason: 'This code is not valid.' };
  if (coupon.startsAt && ctx.now < coupon.startsAt) return { ok: false, reason: 'This code is not active yet.' };
  if (coupon.endsAt && ctx.now > coupon.endsAt) return { ok: false, reason: 'This code has expired.' };
  if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) return { ok: false, reason: 'This code has reached its usage limit.' };
  if (coupon.perCustomerLimit !== null && ctx.priorRedemptions >= coupon.perCustomerLimit) return { ok: false, reason: 'You have already used this code.' };
  if (coupon.firstOrderOnly && ctx.priorOrders > 0) return { ok: false, reason: 'This code is for first orders only.' };

  const scoped = coupon.productIds.length > 0 || coupon.collectionIds.length > 0 || coupon.categoryIds.length > 0;
  const eligible = lines.map((l) =>
    !scoped ||
    coupon.productIds.includes(l.productId) ||
    coupon.categoryIds.includes(l.categoryId) ||
    l.collectionIds.some((c) => coupon.collectionIds.includes(c)),
  );
  const lineTotals = lines.map((l) => l.unitPricePaise * l.quantity);
  const eligibleSubtotal = lineTotals.reduce((sum, t, i) => sum + (eligible[i] ? t : 0), 0);
  const cartSubtotal = lineTotals.reduce((a, b) => a + b, 0);
  if (eligibleSubtotal <= 0) return { ok: false, reason: 'This code does not apply to the items in your bag.' };
  if (cartSubtotal < coupon.minOrderPaise) return { ok: false, reason: `Add items worth ₹${Math.ceil((coupon.minOrderPaise - cartSubtotal) / 100).toLocaleString('en-IN')} more to use this code.` };

  let discount = coupon.type === 'percent' ? percentOf(eligibleSubtotal, Math.min(Math.max(coupon.value, 0), 90)) : Math.min(coupon.value, eligibleSubtotal);
  if (coupon.maxDiscountPaise !== null) discount = Math.min(discount, coupon.maxDiscountPaise);
  discount = Math.max(0, Math.min(discount, eligibleSubtotal));
  const perLine = allocate(discount, lineTotals.map((t, i) => (eligible[i] ? t : 0)));
  return { ok: true, discountPaise: discount, eligibleSubtotalPaise: eligibleSubtotal, perLine };
}

export function taxRateFor(unitPricePaise: Paise, slabs: TaxSlab[]): number {
  const sorted = [...slabs].sort((a, b) => (a.maxUnitPricePaise ?? Infinity) - (b.maxUnitPricePaise ?? Infinity));
  for (const s of sorted) if (s.maxUnitPricePaise === null || unitPricePaise <= s.maxUnitPricePaise) return s.ratePercent;
  return 0;
}

export interface PriceOptions {
  coupon: Coupon | null;
  couponCode: string | null;
  couponContext: CouponContext;
  paymentMethod: PaymentMethod | null;
  /** Shipping cost returned by a provider; null = use settings. */
  providerShippingPaise: Paise | null;
  /** From the serviceability check; null = unknown/not checked. */
  codServiceable: boolean | null;
}

/**
 * Computes an authoritative quote. Tax is GST included in tax-inclusive selling prices,
 * computed on the post-discount line value.
 */
export function priceCart(lines: PricedLineInput[], settings: StoreSettings, opts: PriceOptions): Quote {
  const quoteLines: QuoteLine[] = lines.map((l) => {
    const available = l.purchasable ? Math.max(0, l.sellable) : 0;
    const problem: QuoteLine['problem'] = !l.purchasable || available === 0 ? 'unavailable' : l.quantity > available ? 'insufficient_stock' : undefined;
    return {
      productId: l.productId,
      variantId: l.variantId,
      sku: l.sku,
      name: l.name,
      colour: l.colour,
      size: l.size,
      image: l.image,
      quantity: l.quantity,
      unitPricePaise: l.unitPricePaise,
      unitMrpPaise: Math.max(l.unitMrpPaise, l.unitPricePaise),
      lineTotalPaise: l.unitPricePaise * l.quantity,
      discountPaise: 0,
      taxRatePercent: 0,
      taxPaise: 0,
      availability: available <= 0 ? 'out_of_stock' : available <= l.lowStockThreshold ? 'low_stock' : 'in_stock',
      maxQuantity: Math.min(MAX_LINE_QUANTITY, available),
      ...(problem ? { problem } : {}),
    };
  });

  const subtotal = quoteLines.reduce((a, l) => a + l.lineTotalPaise, 0);
  const mrpTotal = quoteLines.reduce((a, l) => a + l.unitMrpPaise * l.quantity, 0);

  let couponDiscount = 0;
  let couponMessage: string | null = null;
  let couponCode: string | null = null;
  if (opts.couponCode) {
    const result = evaluateCoupon(opts.coupon, lines, opts.couponContext);
    if (result.ok) {
      couponDiscount = result.discountPaise;
      couponCode = opts.coupon?.code ?? null;
      couponMessage = opts.coupon?.description || 'Code applied.';
      result.perLine.forEach((d, i) => {
        const line = quoteLines[i];
        if (line) line.discountPaise = d;
      });
    } else {
      couponMessage = result.reason;
    }
  }

  let tax = 0;
  for (const line of quoteLines) {
    line.taxRatePercent = taxRateFor(line.unitPricePaise, settings.taxSlabs);
    line.taxPaise = includedTax(line.lineTotalPaise - line.discountPaise, line.taxRatePercent);
    tax += line.taxPaise;
  }

  const merchandise = subtotal - couponDiscount;
  const freeShipping = merchandise >= settings.freeShippingThresholdPaise || subtotal === 0;
  const shipping = freeShipping ? 0 : (opts.providerShippingPaise ?? settings.standardShippingPaise);

  let codAllowed = settings.codEnabled;
  let codReason: string | null = settings.codEnabled ? null : 'Cash on delivery is currently unavailable.';
  const preCodTotal = merchandise + shipping;
  if (codAllowed && preCodTotal > settings.codLimitPaise) {
    codAllowed = false;
    codReason = `Cash on delivery is available on orders up to ₹${(settings.codLimitPaise / 100).toLocaleString('en-IN')}.`;
  }
  if (codAllowed && opts.codServiceable === false) {
    codAllowed = false;
    codReason = 'Cash on delivery is not available for this PIN code.';
  }
  const codFee = opts.paymentMethod === 'cod' && codAllowed ? settings.codFeePaise : 0;

  return {
    lines: quoteLines,
    subtotalPaise: subtotal,
    mrpTotalPaise: mrpTotal,
    couponCode,
    couponDiscountPaise: couponDiscount,
    couponMessage,
    shippingPaise: shipping,
    codFeePaise: codFee,
    taxPaise: tax,
    totalPaise: merchandise + shipping + codFee,
    freeShippingRemainingPaise: freeShipping ? 0 : settings.freeShippingThresholdPaise - merchandise,
    codAllowed,
    codReason,
    currency: 'INR',
  };
}

export function quoteHasProblems(q: Quote): boolean {
  return q.lines.some((l) => l.problem !== undefined);
}
