import type { PublicProduct, Review } from '@shared/types';
import { paiseToRupeesString } from '@shared/money';
import { env } from './env';

export interface SeoProps {
  title: string;
  description?: string;
  /** Path (no origin). Query strings are stripped; faceted URLs use the base canonical. */
  canonicalPath?: string;
  image?: string;
  noindex?: boolean;
  type?: 'website' | 'product' | 'article';
  jsonLd?: Record<string, unknown>[];
}

export const SITE_NAME = 'Sassy Chic';
export const DEFAULT_DESCRIPTION = 'Sassy Chic — accessible premium women’s western wear. Tailoring, satin, denim, co-ords and winterwear, designed to be worn your way.';

export function absoluteUrl(pathOrUrl: string): string {
  if (/^https?:\/\//.test(pathOrUrl)) return pathOrUrl;
  return env.siteUrl + (pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`);
}

/** Serialises JSON-LD safely for embedding in a script tag. */
export function jsonLdString(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

export function organizationLd(social: string[] = []): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: SITE_NAME,
    url: env.siteUrl,
    logo: absoluteUrl('/brand/logo-ink.png'),
    ...(social.length ? { sameAs: social } : {}),
  };
}

export function breadcrumbLd(items: { name: string; path: string }[]): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({ '@type': 'ListItem', position: i + 1, name: item.name, item: absoluteUrl(item.path) })),
  };
}

export function productLd(p: PublicProduct, reviews: Review[] = []): Record<string, unknown> {
  const approved = reviews.filter((r) => r.status === 'approved');
  const offers = p.variants.map((v) => ({
    '@type': 'Offer',
    sku: v.sku,
    url: absoluteUrl(`/products/${p.slug}?variant=${encodeURIComponent(v.id)}`),
    priceCurrency: 'INR',
    price: paiseToRupeesString(v.sellingPricePaise),
    availability: v.availability === 'out_of_stock' ? 'https://schema.org/OutOfStock' : v.availability === 'low_stock' ? 'https://schema.org/LimitedAvailability' : 'https://schema.org/InStock',
    itemCondition: 'https://schema.org/NewCondition',
  }));
  return {
    '@context': 'https://schema.org',
    '@type': 'ProductGroup',
    name: p.name,
    description: p.description,
    productGroupID: p.id,
    brand: { '@type': 'Brand', name: p.brand },
    image: p.media.map((m) => absoluteUrl(m.url)),
    variesBy: ['https://schema.org/color', 'https://schema.org/size'],
    hasVariant: p.variants.map((v, i) => ({
      '@type': 'Product',
      sku: v.sku,
      name: `${p.name} — ${v.colour}, ${v.size}`,
      color: v.colour,
      size: v.size,
      image: absoluteUrl((v.media[0] ?? p.media[0])?.url ?? '/brand/logo-ink.png'),
      offers: offers[i],
    })),
    // Review markup only when genuine, approved reviews exist.
    ...(p.rating && p.rating.count > 0 && approved.length
      ? {
          aggregateRating: { '@type': 'AggregateRating', ratingValue: p.rating.average.toFixed(1), reviewCount: p.rating.count },
          review: approved.slice(0, 5).map((r) => ({
            '@type': 'Review',
            author: { '@type': 'Person', name: r.authorName },
            reviewRating: { '@type': 'Rating', ratingValue: r.rating, bestRating: 5 },
            reviewBody: r.body,
          })),
        }
      : {}),
  };
}
