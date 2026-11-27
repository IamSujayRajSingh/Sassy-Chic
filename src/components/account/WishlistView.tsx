import { useStore } from '@nanostores/react';
import { useEffect, useState } from 'react';
import type { PublicProduct } from '@shared/types';
import { $wishlist, toggleWishlist } from '../../stores/wishlist';
import MiniCard, { fetchProducts } from '../products/MiniCard';

export default function WishlistView() {
  const ids = useStore($wishlist);
  const [products, setProducts] = useState<PublicProduct[] | null>(null);
  const key = ids.join(',');
  useEffect(() => {
    if (!key) return setProducts([]);
    void fetchProducts(key.split(',')).then(setProducts);
  }, [key]);
  if (!products) return <div className="h-64 skeleton" aria-busy="true" />;
  if (!products.length) {
    return (
      <div className="py-20 text-center">
        <h2 className="display-lg">Nothing saved yet</h2>
        <p className="mt-3 text-ink-soft">Tap the heart on any style to keep it here.</p>
        <a href="/collections/the-new" className="link-underline mt-8">Discover the new</a>
      </div>
    );
  }
  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-10 sm:gap-x-4 lg:grid-cols-4">
      {products.map((p) => (
        <li key={p.id}>
          <MiniCard product={p} action={
            <div className="flex gap-4 pt-2 text-xs uppercase tracking-[0.12em]">
              <a href={`/products/${p.slug}`} className="underline underline-offset-4">Choose size</a>
              <button type="button" className="text-ink-soft hover:text-ink" onClick={() => toggleWishlist(p.id)}>Remove</button>
            </div>
          } />
        </li>
      ))}
    </ul>
  );
}
