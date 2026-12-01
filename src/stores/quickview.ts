import { atom } from 'nanostores';

/** Revision 3: the product open in Quick View (opened from product cards; one dialog per page). */
export interface QuickViewRequest {
  productId: string;
  /** Element to return focus to when the dialog closes. */
  returnFocus?: HTMLElement | null;
}

export const $quickView = atom<QuickViewRequest | null>(null);

export function openQuickView(productId: string, returnFocus?: HTMLElement | null): void {
  $quickView.set({ productId, returnFocus: returnFocus ?? null });
}

export function closeQuickView(): void {
  const current = $quickView.get();
  $quickView.set(null);
  // Return focus to the card without moving the page (the shopper keeps their place in the listing).
  current?.returnFocus?.focus?.({ preventScroll: true });
}
