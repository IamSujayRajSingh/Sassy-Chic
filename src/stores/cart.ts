import { computed } from 'nanostores';
import { MAX_CART_LINES, MAX_LINE_QUANTITY } from '@shared/pricing';
import type { Paise } from '@shared/types';
import { persistentAtom } from './persist';

/**
 * Browser cart. Only ids and quantities matter to the server; the display snapshot is
 * cosmetic and is always re-priced by the authoritative quote before checkout.
 */
export interface CartItem {
  productId: string;
  variantId: string;
  quantity: number;
  slug: string;
  name: string;
  image: string;
  colour: string;
  size: string;
  pricePaise: Paise;
  mrpPaise: Paise;
  addedAt: number;
}

const isCart = (v: unknown): v is CartItem[] =>
  Array.isArray(v) && v.length <= MAX_CART_LINES && v.every((i) => i && typeof i.productId === 'string' && typeof i.variantId === 'string' && Number.isInteger(i.quantity));

export const $cart = persistentAtom<CartItem[]>('sc_cart_v1', [], isCart);
export const $couponCode = persistentAtom<string | null>('sc_coupon_v1', null, (v): v is string | null => v === null || (typeof v === 'string' && v.length <= 24));

export const $cartCount = computed($cart, (items) => items.reduce((n, i) => n + i.quantity, 0));
export const $cartSubtotal = computed($cart, (items) => items.reduce((n, i) => n + i.pricePaise * i.quantity, 0));

export function addToCart(item: Omit<CartItem, 'addedAt' | 'quantity'>, quantity = 1): void {
  const items = $cart.get();
  const existing = items.find((i) => i.variantId === item.variantId);
  if (existing) {
    $cart.set(items.map((i) => (i.variantId === item.variantId ? { ...i, ...item, quantity: Math.min(MAX_LINE_QUANTITY, i.quantity + quantity) } : i)));
  } else {
    $cart.set([...items, { ...item, quantity: Math.min(MAX_LINE_QUANTITY, quantity), addedAt: Date.now() }].slice(-MAX_CART_LINES));
  }
}

export function setQuantity(variantId: string, quantity: number): void {
  if (quantity <= 0) return removeFromCart(variantId);
  $cart.set($cart.get().map((i) => (i.variantId === variantId ? { ...i, quantity: Math.min(MAX_LINE_QUANTITY, Math.floor(quantity)) } : i)));
}

export function removeFromCart(variantId: string): void {
  $cart.set($cart.get().filter((i) => i.variantId !== variantId));
}

export function clearCart(): void {
  $cart.set([]);
  $couponCode.set(null);
}

/**
 * Merges a server-side (account) cart with the guest cart after login.
 * Quantities for the same variant take the larger value (never sum, to avoid surprise doubling).
 */
export function mergeCarts(guest: CartItem[], account: CartItem[]): CartItem[] {
  const map = new Map<string, CartItem>();
  for (const item of account) map.set(item.variantId, item);
  for (const item of guest) {
    const current = map.get(item.variantId);
    map.set(item.variantId, current ? { ...current, quantity: Math.min(MAX_LINE_QUANTITY, Math.max(current.quantity, item.quantity)) } : item);
  }
  return [...map.values()].sort((a, b) => a.addedAt - b.addedAt).slice(-MAX_CART_LINES);
}
