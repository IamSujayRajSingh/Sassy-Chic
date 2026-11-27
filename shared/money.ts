import type { Paise } from './types';

const formatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
});
const precise = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
  minimumFractionDigits: 2,
});

/** Formats integer paise as Indian Rupees, e.g. 329900 → "₹3,299". */
export function formatINR(paise: Paise): string {
  assertPaise(paise);
  return paise % 100 === 0 ? formatter.format(paise / 100) : precise.format(paise / 100);
}

export function rupeesToPaise(rupees: number | string): Paise {
  const value = typeof rupees === 'string' ? Number(rupees.replace(/[₹,\s]/g, '')) : rupees;
  if (!Number.isFinite(value) || value < 0) throw new RangeError('Invalid rupee amount');
  return Math.round(value * 100);
}

export function paiseToRupeesString(paise: Paise): string {
  assertPaise(paise);
  return (paise / 100).toFixed(2);
}

export function assertPaise(value: number): asserts value is Paise {
  if (!Number.isSafeInteger(value) || value < 0) throw new RangeError('Money must be a non-negative integer number of paise');
}

export function discountPercent(sellingPaise: Paise, mrpPaise: Paise): number {
  if (mrpPaise <= 0 || sellingPaise >= mrpPaise) return 0;
  return Math.round(((mrpPaise - sellingPaise) / mrpPaise) * 100);
}

/** Integer percentage of an amount, rounded half-up to the nearest paisa. */
export function percentOf(amount: Paise, percent: number): Paise {
  return Math.floor((amount * percent + 50) / 100);
}

/**
 * Splits an integer amount across weights so the parts sum exactly to the amount
 * (largest-remainder method). Used to allocate order-level discounts to lines.
 */
export function allocate(amount: Paise, weights: number[]): Paise[] {
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0 || amount <= 0) return weights.map(() => 0);
  const raw = weights.map((w) => (amount * w) / total);
  const floors = raw.map(Math.floor);
  let remainder = amount - floors.reduce((a, b) => a + b, 0);
  const order = raw
    .map((r, i) => ({ i, frac: r - Math.floor(r) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of order) {
    if (remainder <= 0) break;
    floors[i] = (floors[i] ?? 0) + 1;
    remainder -= 1;
  }
  return floors;
}

/** GST contained in a tax-inclusive amount at the given rate. */
export function includedTax(inclusiveAmount: Paise, ratePercent: number): Paise {
  if (ratePercent <= 0) return 0;
  return Math.round((inclusiveAmount * ratePercent) / (100 + ratePercent));
}
