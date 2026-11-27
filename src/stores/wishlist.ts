import { computed } from 'nanostores';
import { persistentAtom } from './persist';

const isIds = (v: unknown): v is string[] => Array.isArray(v) && v.length <= 200 && v.every((x) => typeof x === 'string' && x.length < 80);

export const $wishlist = persistentAtom<string[]>('sc_wishlist_v1', [], isIds);
export const $wishlistCount = computed($wishlist, (ids) => ids.length);

/** Returns true if the product is now saved. */
export function toggleWishlist(productId: string): boolean {
  const ids = $wishlist.get();
  if (ids.includes(productId)) {
    $wishlist.set(ids.filter((id) => id !== productId));
    return false;
  }
  $wishlist.set([productId, ...ids].slice(0, 200));
  return true;
}

export function mergeWishlists(a: string[], b: string[]): string[] {
  return [...new Set([...a, ...b])].slice(0, 200);
}
