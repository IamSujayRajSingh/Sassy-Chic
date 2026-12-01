/**
 * Delegated handlers for product cards: wishlist, hover image, in-card photo browsing and Quick View.
 * One small script instead of a React island per card keeps listing pages light; Quick View itself
 * is a lazily loaded island (QuickViewRoot) that opens when `$quickView` is set.
 */
import { $wishlist, toggleWishlist } from '../stores/wishlist';
import { openQuickView } from '../stores/quickview';
import { toast } from '../stores/ui';
import { track } from '../lib/analytics';

interface GalleryItem {
  url: string;
  alt: string;
}

function syncWishButtons() {
  const ids = new Set($wishlist.get());
  document.querySelectorAll<HTMLButtonElement>('[data-wish]').forEach((b) => b.setAttribute('aria-pressed', String(ids.has(b.dataset.wish ?? ''))));
}

/** Loads the hover image the first time a pointer reaches the card (never on touch-only devices). */
function primeHover(media: HTMLElement) {
  const img = media.querySelector<HTMLImageElement>('img.img-secondary[data-src]');
  if (!img) return;
  img.addEventListener('load', () => img.setAttribute('data-loaded', ''), { once: true });
  img.src = img.dataset.src as string;
  img.removeAttribute('data-src');
}

function showPhoto(media: HTMLElement, index: number) {
  const gallery = JSON.parse(media.dataset.gallery ?? '[]') as GalleryItem[];
  if (gallery.length < 2) return;
  const i = (index + gallery.length) % gallery.length;
  media.dataset.index = String(i);
  const layer = media.querySelector<HTMLImageElement>('img[data-gallery-img]');
  media.querySelectorAll('[data-dot]').forEach((d) => d.classList.toggle('is-active', Number((d as HTMLElement).dataset.dot) === i));
  if (!layer) return;
  if (i === 0) {
    media.removeAttribute('data-browsing');
    return;
  }
  media.setAttribute('data-browsing', '');
  const item = gallery[i] as GalleryItem;
  if (layer.getAttribute('src') !== item.url) {
    layer.removeAttribute('data-loaded');
    layer.addEventListener('load', () => layer.setAttribute('data-loaded', ''), { once: true });
    layer.src = item.url;
  } else layer.setAttribute('data-loaded', '');
  // Warm the next photo so the following click is instant (one image at a time, never the whole gallery).
  const next = gallery[(i + 1) % gallery.length];
  if (next) new Image().src = next.url;
}

if (!(window as unknown as { __scCards?: boolean }).__scCards) {
  (window as unknown as { __scCards?: boolean }).__scCards = true;
  syncWishButtons();
  $wishlist.listen(syncWishButtons);
  document.addEventListener('astro:page-load', syncWishButtons);

  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  document.addEventListener('pointerover', (e) => {
    if (!finePointer.matches) return;
    const media = (e.target as HTMLElement).closest<HTMLElement>('.card-media');
    if (media) primeHover(media);
  });
  document.addEventListener('pointerout', (e) => {
    const media = (e.target as HTMLElement).closest<HTMLElement>('.card-media');
    if (media && !media.contains(e.relatedTarget as Node | null) && media.dataset.index !== '0') showPhoto(media, 0);
  });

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
    const nav = target.closest<HTMLButtonElement>('[data-card-nav]');
    if (nav) {
      // Browsing photos must never open the product page.
      e.preventDefault();
      e.stopPropagation();
      const media = nav.closest<HTMLElement>('.card-media');
      if (media) showPhoto(media, Number(media.dataset.index ?? 0) + Number(nav.dataset.cardNav));
      return;
    }
    const qv = target.closest<HTMLButtonElement>('[data-quick-view]');
    if (qv) {
      e.preventDefault();
      e.stopPropagation();
      openQuickView(qv.dataset.quickView as string, qv);
    }
  });
}
