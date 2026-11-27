/**
 * Variant-level stock arithmetic.
 *
 * availableStock = units on hand that are not yet committed to an order.
 * reservedStock  = part of availableStock held for unpaid checkouts.
 * sellable       = availableStock − reservedStock.
 *
 * Invariants: 0 ≤ reservedStock ≤ availableStock. Every change is recorded as an
 * inventoryMovements document with a deterministic id so retries cannot double-apply.
 */
export interface StockLevels {
  availableStock: number;
  reservedStock: number;
}

export type StockAction = 'reserve' | 'release' | 'commit' | 'commit_direct' | 'restock' | 'adjust';

export class StockError extends Error {
  constructor(message: string, readonly code: 'insufficient_stock' | 'invalid_quantity' | 'invariant') {
    super(message);
    this.name = 'StockError';
  }
}

export function sellable(s: StockLevels): number {
  return Math.max(0, s.availableStock - s.reservedStock);
}

function check(s: StockLevels): StockLevels {
  if (!Number.isInteger(s.availableStock) || !Number.isInteger(s.reservedStock) || s.reservedStock < 0 || s.reservedStock > s.availableStock || s.availableStock < 0) {
    throw new StockError('Stock invariant violated', 'invariant');
  }
  return s;
}

export function applyStock(current: StockLevels, action: StockAction, quantity: number): StockLevels {
  if (!Number.isInteger(quantity) || (action !== 'adjust' && quantity <= 0)) throw new StockError('Quantity must be a positive integer', 'invalid_quantity');
  const s = { availableStock: current.availableStock || 0, reservedStock: current.reservedStock || 0 };
  switch (action) {
    case 'reserve':
      if (sellable(s) < quantity) throw new StockError('Not enough stock', 'insufficient_stock');
      return check({ ...s, reservedStock: s.reservedStock + quantity });
    case 'release':
      return check({ ...s, reservedStock: Math.max(0, s.reservedStock - quantity) });
    case 'commit':
      if (s.reservedStock < quantity) throw new StockError('Reservation missing', 'invariant');
      return check({ availableStock: s.availableStock - quantity, reservedStock: s.reservedStock - quantity });
    case 'commit_direct':
      if (sellable(s) < quantity) throw new StockError('Not enough stock', 'insufficient_stock');
      return check({ ...s, availableStock: s.availableStock - quantity });
    case 'restock':
      return check({ ...s, availableStock: s.availableStock + quantity });
    case 'adjust': {
      const next = s.availableStock + quantity;
      if (next < s.reservedStock) throw new StockError('Adjustment would drop stock below reserved units', 'insufficient_stock');
      return check({ ...s, availableStock: next });
    }
  }
}

export const ADJUSTMENT_REASONS = [
  'received_stock',
  'stock_count_correction',
  'damaged',
  'lost',
  'returned_to_supplier',
  'customer_return_restock',
  'other',
] as const;
export type AdjustmentReason = (typeof ADJUSTMENT_REASONS)[number];
