import { useStore } from '@nanostores/react';
import { useEffect, useState } from 'react';
import { discountPercent, formatINR } from '@shared/money';
import type { PublicProduct } from '@shared/types';
import { $recentlyViewed } from '../../stores/ui';
import { fetchProducts } from './MiniCard';

/**
 * Recently viewed (revision 3). The history is kept on this device only (first-party storage, never sent
 * to analytics) and can be cleared. Products are fetched live, so prices are current and anything
 * unpublished or deleted drops out of the list automatically.
 */
export default function RecentlyViewed({ excludeId }: { excludeId?: string }) {
  const ids = useStore($recentlyViewed);
  const [products, setProducts] = useState<PublicProduct[]>([]);
  const wanted = ids.filter((id) => id !== excludeId).slice(0, 6);
  const key = wanted.join(',');
  useEffect(() => {
    if (!key) {
      setProducts([]);
      return;
    }
    let live = true;
    void fetchProducts(key.split(',')).then((found) => {
      if (!live) return;
      setProducts(found);
      // Forget products that are no longer in the public catalogue.
      const gone = key.split(',').filter((id) => !found.some((p) => p.id === id));
      if (gone.length && found.length) $recentlyViewed.set($recentlyViewed.get().filter((id) => !gone.includes(id)));
    });
    return () => {
      live = false;
    };
  }, [key]);
  if (!products.length) return null;
  return (
    <section className="section-sc" aria-labelledby="recent-title" data-recently-viewed>
      <div className="container-sc">
        <div className="mb-6 flex items-baseline justify-between gap-4">
          <h2 id="recent-title" className="text-[clamp(1.35rem,1.1rem+0.9vw,1.9rem)] font-medium">Recently Viewed</h2>
          <button type="button" className="text-xs text-muted underline underline-offset-4 hover:text-ink" onClick={() => $recentlyViewed.set(excludeId && ids.includes(excludeId) ? [excludeId] : [])}>Clear history</button>
        </div>
        <ul className="-mx-[var(--sc-gutter)] flex snap-x snap-mandatory gap-1 overflow-x-auto px-[var(--sc-gutter)] pb-2 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-3 md:gap-y-10 md:overflow-visible md:px-0">
          {products.map((p) => {
            const off = discountPercent(p.sellingPricePaise, p.mrpPaise);
            return (
              <li key={p.id} className="relative w-[72vw] shrink-0 snap-start sm:w-[46vw] md:w-auto">
                <a href={`/products/${p.slug}`} className="group block">
                  <span className="relative block aspect-[3/4] overflow-hidden bg-stone">
                    {p.media[0] && <img src={p.media[0].url} alt={p.media[0].alt} width={p.media[0].width ?? 900} height={p.media[0].height ?? 1200} loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover transition-transform duration-700 group-hover:scale-[1.02]" />}
                    {!p.inStock && <span className="badge absolute left-2.5 top-2.5 !bg-ink !text-white">Sold out</span>}
                  </span>
                  <span className="block px-1 pt-3 text-[0.9375rem] leading-snug underline-offset-4 group-hover:underline">{p.name}</span>
                </a>
                <p className="flex flex-wrap items-baseline gap-x-2 px-1 pt-1 text-[0.875rem]">
                  <span className="font-semibold"><span className="sr-only">Price </span>{formatINR(p.sellingPricePaise)}</span>
                  {off > 0 && <><s className="text-muted"><span className="sr-only">MRP </span>{formatINR(p.mrpPaise)}</s><span className="font-medium text-sale">{off}% off</span></>}
                </p>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
