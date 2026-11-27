import { useStore } from '@nanostores/react';
import { useEffect, useState } from 'react';
import type { PublicProduct } from '@shared/types';
import { $recentlyViewed } from '../../stores/ui';
import MiniCard, { fetchProducts } from './MiniCard';

export default function RecentlyViewed({ excludeId }: { excludeId?: string }) {
  const ids = useStore($recentlyViewed);
  const [products, setProducts] = useState<PublicProduct[]>([]);
  const key = ids.filter((id) => id !== excludeId).slice(0, 4).join(',');
  useEffect(() => {
    if (!key) return;
    void fetchProducts(key.split(',')).then(setProducts);
  }, [key]);
  if (!products.length) return null;
  return (
    <section className="container-sc pb-[var(--sc-section)]" aria-labelledby="recent-title">
      <h2 id="recent-title" className="section-title mb-6">Recently viewed</h2>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-4 lg:grid-cols-4">
        {products.map((p) => <li key={p.id}><MiniCard product={p} /></li>)}
      </ul>
    </section>
  );
}
