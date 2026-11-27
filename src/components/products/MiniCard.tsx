import { discountPercent, formatINR } from '@shared/money';
import type { PublicProduct } from '@shared/types';
import type { ReactNode } from 'react';

export async function fetchProducts(ids: string[]): Promise<PublicProduct[]> {
  if (!ids.length) return [];
  const r = await fetch(`/api/products?ids=${encodeURIComponent(ids.slice(0, 30).join(','))}`);
  if (!r.ok) return [];
  const d = (await r.json()) as { products: PublicProduct[] };
  // keep requested order
  return ids.map((id) => d.products.find((p) => p.id === id)).filter((p): p is PublicProduct => !!p);
}

export default function MiniCard({ product: p, action }: { product: PublicProduct; action?: ReactNode }) {
  const off = discountPercent(p.sellingPricePaise, p.mrpPaise);
  return (
    <article className="flex flex-col">
      <a href={`/products/${p.slug}`} className="relative block aspect-[3/4] overflow-hidden bg-stone">
        {p.media[0] && <img src={p.media[0].url} alt={p.media[0].alt} width={p.media[0].width ?? 900} height={p.media[0].height ?? 1200} loading="lazy" className="absolute inset-0 size-full object-cover" />}
        {!p.inStock && <span className="badge absolute left-2.5 top-2.5 !bg-ink !text-white">Sold out</span>}
      </a>
      <div className="pt-3 space-y-1">
        <h3 className="text-[0.9375rem]"><a href={`/products/${p.slug}`} className="hover:underline underline-offset-4">{p.name}</a></h3>
        <p className="text-sm">
          <span className="font-semibold">{formatINR(p.sellingPricePaise)}</span>
          {off > 0 && <> <s className="text-muted">{formatINR(p.mrpPaise)}</s> <span className="text-sale">{off}% off</span></>}
        </p>
        {action}
      </div>
    </article>
  );
}
