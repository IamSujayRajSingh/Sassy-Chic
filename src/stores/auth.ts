import { atom, onMount } from 'nanostores';
import { getApi, type Session } from '../lib/api/client';
import { $cart, type CartItem } from './cart';
import { $wishlist } from './wishlist';

/** undefined = still loading, null = signed out. */
export const $session = atom<Session | null | undefined>(undefined);

let lastUid: string | null = null;

onMount($session, () => {
  let unsubscribe: (() => void) | undefined;
  let cancelled = false;
  void getApi().then((api) => {
    if (cancelled) return;
    unsubscribe = api.auth.onChange((s) => {
      $session.set(s);
      if (s && s.uid !== lastUid) {
        lastUid = s.uid;
        void mergeShoppingAfterLogin();
      }
      if (!s) lastUid = null;
    });
  });
  return () => {
    cancelled = true;
    unsubscribe?.();
  };
});

/** Merges the guest cart and wishlist into the signed-in account (server keeps the larger quantity per variant). */
export async function mergeShoppingAfterLogin(): Promise<void> {
  try {
    const api = await getApi();
    const merged = await api.account('sync', { items: $cart.get(), wishlist: $wishlist.get(), replace: false });
    const { items, wishlist } = merged as { items: CartItem[]; wishlist: string[] };
    $cart.set(items);
    $wishlist.set(wishlist);
  } catch {
    /* non-fatal: local cart stays intact */
  }
}

let syncTimer: ReturnType<typeof setTimeout> | undefined;
/** Keeps the account copy of the cart/wishlist up to date while signed in. */
function scheduleSync() {
  if (typeof window === 'undefined' || !$session.get()) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    void getApi().then((api) => api.account('sync', { items: $cart.get(), wishlist: $wishlist.get(), replace: true }).catch(() => undefined));
  }, 1500);
}
if (typeof window !== 'undefined') {
  $cart.listen(scheduleSync);
  $wishlist.listen(scheduleSync);
}
