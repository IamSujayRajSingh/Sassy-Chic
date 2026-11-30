import type { Availability, PublicProduct } from './types';

export const SIZE_ORDER = ['XS', 'S', 'M', 'L', 'XL', 'XXL'] as const;

export const SORT_OPTIONS = [
  { value: 'featured', label: 'Featured' },
  { value: 'newest', label: 'Newest' },
  { value: 'price-asc', label: 'Price: Low to High' },
  { value: 'price-desc', label: 'Price: High to Low' },
  { value: 'discount', label: 'Discount' },
  { value: 'bestselling', label: 'Bestselling' },
] as const;
export type SortKey = (typeof SORT_OPTIONS)[number]['value'];

export const PRICE_BANDS = [
  { value: 'under-2000', label: 'Under ₹2,000', min: 0, max: 199_999 },
  { value: '2000-3499', label: '₹2,000 – ₹3,499', min: 200_000, max: 349_999 },
  { value: '3500-plus', label: '₹3,500 & above', min: 350_000, max: Number.MAX_SAFE_INTEGER },
] as const;
export type PriceBand = (typeof PRICE_BANDS)[number]['value'];

export interface CatalogueFilters {
  category: string[];
  colour: string[];
  size: string[];
  collection: string[];
  occasion: string[];
  price: PriceBand[];
  availability: 'in_stock' | '';
  q: string;
  sort: SortKey;
  page: number;
}

export const PAGE_SIZE = 12;
/** Firestore candidate ceiling per listing query; see docs/database-schema.md. */
export const CANDIDATE_LIMIT = 500;

const LIST_KEYS = ['category', 'colour', 'size', 'collection', 'occasion', 'price'] as const;
const SAFE_VALUE = /^[a-z0-9][a-z0-9 &-]{0,40}$/i;

export function emptyFilters(): CatalogueFilters {
  return { category: [], colour: [], size: [], collection: [], occasion: [], price: [], availability: '', q: '', sort: 'featured', page: 1 };
}

/** Parses URL search params into validated filters. Unknown values are dropped. */
export function parseFilters(params: URLSearchParams): CatalogueFilters {
  const f = emptyFilters();
  for (const key of LIST_KEYS) {
    const values = params
      .getAll(key)
      .flatMap((v) => v.split(','))
      .map((v) => v.trim())
      .filter((v) => SAFE_VALUE.test(v))
      .slice(0, 12);
    if (key === 'price') f.price = values.filter((v): v is PriceBand => PRICE_BANDS.some((b) => b.value === v));
    else f[key] = [...new Set(values.map((v) => (key === 'size' ? v.toUpperCase() : v.toLowerCase())))];
  }
  f.availability = params.get('availability') === 'in_stock' ? 'in_stock' : '';
  f.q = (params.get('q') ?? '').trim().slice(0, 80);
  const sort = params.get('sort');
  f.sort = SORT_OPTIONS.some((o) => o.value === sort) ? (sort as SortKey) : 'featured';
  const page = Number.parseInt(params.get('page') ?? '1', 10);
  f.page = Number.isFinite(page) ? Math.min(Math.max(page, 1), 100) : 1;
  return f;
}

export function filtersToParams(f: Partial<CatalogueFilters>): URLSearchParams {
  const p = new URLSearchParams();
  for (const key of LIST_KEYS) {
    const values = f[key];
    if (values && values.length) p.set(key, values.join(','));
  }
  if (f.availability) p.set('availability', f.availability);
  if (f.q) p.set('q', f.q);
  if (f.sort && f.sort !== 'featured') p.set('sort', f.sort);
  if (f.page && f.page > 1) p.set('page', String(f.page));
  return p;
}

export function activeFilterCount(f: CatalogueFilters): number {
  return LIST_KEYS.reduce((n, k) => n + f[k].length, 0) + (f.availability ? 1 : 0);
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function colourKey(name: string): string {
  return slugify(name);
}

const STOP = new Set(['and', 'the', 'with', 'for', 'a', 'an', 'of', 'in']);

/** Normalises text into search words. */
export function words(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 0 && !STOP.has(w));
}

/**
 * Builds prefix tokens for Firestore `array-contains` search.
 * "Satin Cowl" → s, sa, sat, sati, satin, c, co, … (min length 2, max 15 chars per word).
 * SKUs are tokenised whole and per hyphen segment.
 */
export function searchTokens(parts: { name: string; category?: string; collections?: string[]; occasions?: string[]; skus?: string[]; colours?: string[] }): string[] {
  const out = new Set<string>();
  const add = (w: string) => {
    for (let i = 2; i <= Math.min(w.length, 15); i++) out.add(w.slice(0, i));
  };
  for (const w of words([parts.name, parts.category ?? '', ...(parts.collections ?? []), ...(parts.occasions ?? []), ...(parts.colours ?? [])].join(' '))) add(w);
  for (const sku of parts.skus ?? []) {
    const s = sku.toLowerCase();
    out.add(s);
    for (const seg of s.split('-')) if (seg.length >= 2) add(seg);
  }
  return [...out].slice(0, 400);
}

/** Query → the single most selective token used to anchor a Firestore query. */
export function anchorToken(query: string): string | null {
  const ws = words(query);
  if (!ws.length) return null;
  const longest = ws.reduce((a, b) => (b.length > a.length ? b : a));
  return longest.length >= 2 ? longest.slice(0, 15) : null;
}

/** All query words must prefix-match a token in the product. */
export function matchesQuery(p: Pick<PublicProduct, 'searchTokens'>, query: string): boolean {
  const ws = words(query).map((w) => w.slice(0, 15));
  if (!ws.length) return true;
  const set = new Set(p.searchTokens);
  return ws.every((w) => w.length < 2 || set.has(w));
}

export function sizeRank(size: string): number {
  const i = (SIZE_ORDER as readonly string[]).indexOf(size.toUpperCase());
  return i === -1 ? 99 : i;
}

export function availabilityFor(available: number, lowThreshold: number): Availability {
  if (available <= 0) return 'out_of_stock';
  if (available <= lowThreshold) return 'low_stock';
  return 'in_stock';
}

/** Filters a bounded candidate set in memory (shared by Functions and the dev preview source). */
export function applyFilters(products: PublicProduct[], f: CatalogueFilters): PublicProduct[] {
  const priceRanges = PRICE_BANDS.filter((b) => f.price.includes(b.value));
  return products.filter((p) => {
    if (f.category.length && !f.category.includes(p.categoryId)) return false;
    if (f.collection.length && !f.collection.some((c) => p.collectionIds.includes(c))) return false;
    if (f.occasion.length && !f.occasion.some((o) => p.occasions.includes(o))) return false;
    const variants = p.variants.filter((v) => (!f.availability || v.availability !== 'out_of_stock'));
    if (!variants.length) return false;
    if (f.colour.length && !variants.some((v) => f.colour.includes(colourKey(v.colour)))) return false;
    if (f.size.length && !variants.some((v) => f.size.includes(v.size.toUpperCase()) && (!f.colour.length || f.colour.includes(colourKey(v.colour))))) return false;
    if (priceRanges.length && !priceRanges.some((r) => p.sellingPricePaise >= r.min && p.sellingPricePaise <= r.max)) return false;
    if (f.q && !matchesQuery(p, f.q)) return false;
    return true;
  });
}

export function sortProducts(products: PublicProduct[], sort: SortKey): PublicProduct[] {
  const list = [...products];
  const byFeatured = (a: PublicProduct, b: PublicProduct) => a.featuredRank - b.featuredRank || b.publishedAt - a.publishedAt || a.name.localeCompare(b.name);
  switch (sort) {
    case 'newest':
      return list.sort((a, b) => b.publishedAt - a.publishedAt || byFeatured(a, b));
    case 'price-asc':
      return list.sort((a, b) => a.sellingPricePaise - b.sellingPricePaise || byFeatured(a, b));
    case 'price-desc':
      return list.sort((a, b) => b.sellingPricePaise - a.sellingPricePaise || byFeatured(a, b));
    case 'discount':
      return list.sort((a, b) => b.discountPercent - a.discountPercent || byFeatured(a, b));
    case 'bestselling':
      // Recorded sales first; with no sales data, the curated bestseller label decides. Nothing is invented.
      return list.sort((a, b) => a.salesRank - b.salesRank || Number(b.labels.includes('bestseller')) - Number(a.labels.includes('bestseller')) || byFeatured(a, b));
    default:
      return list.sort(byFeatured);
  }
}

export interface FacetCounts {
  category: Record<string, number>;
  colour: Record<string, { label: string; hex: string; count: number }>;
  size: Record<string, number>;
  collection: Record<string, number>;
  occasion: Record<string, number>;
  price: Record<string, number>;
}

export function facetCounts(products: PublicProduct[]): FacetCounts {
  const fc: FacetCounts = { category: {}, colour: {}, size: {}, collection: {}, occasion: {}, price: {} };
  const inc = (r: Record<string, number>, k: string) => (r[k] = (r[k] ?? 0) + 1);
  for (const p of products) {
    inc(fc.category, p.categoryId);
    p.collectionIds.forEach((c) => inc(fc.collection, c));
    p.occasions.forEach((o) => inc(fc.occasion, o));
    for (const c of p.colours) {
      const k = colourKey(c.name);
      const cur = fc.colour[k] ?? { label: c.name, hex: c.hex, count: 0 };
      cur.count += 1;
      fc.colour[k] = cur;
    }
    p.sizes.forEach((s) => inc(fc.size, s.toUpperCase()));
    const band = PRICE_BANDS.find((b) => p.sellingPricePaise >= b.min && p.sellingPricePaise <= b.max);
    if (band) inc(fc.price, band.value);
  }
  return fc;
}

export interface ListingResult {
  products: PublicProduct[];
  total: number;
  page: number;
  pageCount: number;
  facets: FacetCounts;
  truncated: boolean;
}

/** Applies filters, sort and pagination to a candidate set. */
export function paginate(candidates: PublicProduct[], f: CatalogueFilters, truncated = false): ListingResult {
  const filtered = sortProducts(applyFilters(candidates, f), f.sort);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const page = Math.min(f.page, pageCount);
  return {
    products: filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    total: filtered.length,
    page,
    pageCount,
    facets: facetCounts(applyFilters(candidates, { ...f, category: [], colour: [], size: [], price: [], occasion: [], collection: f.collection })),
    truncated,
  };
}
