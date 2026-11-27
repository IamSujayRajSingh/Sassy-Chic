/**
 * Delegated handlers for product cards (wishlist + quick add). One small script instead of a
 * React island per card keeps listing pages light.
 */
import { addToCart } from '../stores/cart';
import { $wishlist, toggleWishlist } from '../stores/wishlist';
import { toast } from '../stores/ui';
import { track } from '../lib/analytics';

interface QuickData {
  productId: string;
  slug: string;
  name: string;
  image: string;
  variants: { id: string; size: string; colour: string; out: boolean; price: number; mrp: number }[];
}

function syncWishButtons() {
  const ids = new Set($wishlist.get());
  document.querySelectorAll<HTMLButtonElement>('[data-wish]').forEach((b) => b.setAttribute('aria-pressed', String(ids.has(b.dataset.wish ?? ''))));
}

if (!(window as unknown as { __scCards?: boolean }).__scCards) {
  (window as unknown as { __scCards?: boolean }).__scCards = true;
  syncWishButtons();
  $wishlist.listen(syncWishButtons);
  document.addEventListener('astro:page-load', syncWishButtons);

  document.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const wish = target.closest<HTMLButtonElement>('[data-wish]');
    if (wish) {
      e.preventDefault();
      const id = wish.dataset.wish as string;
      const saved = toggleWishlist(id);
      toast(saved ? 'Saved to your wishlist' : 'Removed from your wishlist', 'success', saved ? { label: 'View', href: '/wishlist' } : undefined);
      if (saved) track('AddToWishlist', { items: [{ id, pricePaise: 0, quantity: 1 }] });
      return;
    }
    const sizeBtn = target.closest<HTMLButtonElement>('[data-quick-add] [data-variant]');
    if (sizeBtn && !sizeBtn.disabled) {
      const holder = sizeBtn.closest<HTMLElement>('[data-quick-add]');
      const data = JSON.parse(holder?.dataset.quickAdd ?? '{}') as QuickData;
      const v = data.variants.find((x) => x.id === sizeBtn.dataset.variant);
      if (!v) return;
      addToCart({ productId: data.productId, variantId: v.id, slug: data.slug, name: data.name, image: data.image, colour: v.colour, size: v.size, pricePaise: v.price, mrpPaise: v.mrp });
      toast(`Added ${data.name} (${v.size}) to your bag`, 'success', { label: 'View bag', href: '/cart' });
      track('AddToCart', { items: [{ id: data.productId, variantId: v.id, pricePaise: v.price, quantity: 1 }] });
    }
  });
}
