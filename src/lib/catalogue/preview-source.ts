import { applyFilters, emptyFilters, matchesQuery, paginate, sortProducts, words, type CatalogueFilters } from '@shared/catalogue';
import { BLOG_CATEGORIES, CATEGORIES, COLLECTIONS, DEV_VIDEO_PLACEHOLDERS, PAGES, SELECTED_FOR_YOU, SIZE_GUIDES, sampleSiteContent, samplePublicProducts } from '@shared/sample-data';
import type { PublicProduct } from '@shared/types';
import type { CatalogueSource, ListingScope, Suggestion } from './source';

/**
 * DEVELOPMENT preview source: serves the bundled sample catalogue so the storefront
 * renders without Firebase. Every page shows a "Development preview" notice in this mode.
 */
export class PreviewCatalogueSource implements CatalogueSource {
  readonly devData = true;
  private products = samplePublicProducts();

  async content() {
    return sampleSiteContent();
  }

  async product(slug: string) {
    return this.products.find((p) => p.slug === slug) ?? null;
  }

  private scoped(scope: ListingScope): PublicProduct[] {
    switch (scope.kind) {
      case 'category':
        return this.products.filter((p) => p.categoryId === scope.id);
      case 'collection':
        return this.products.filter((p) => p.collectionIds.includes(scope.id));
      default:
        return this.products;
    }
  }

  async list(scope: ListingScope, filters: CatalogueFilters) {
    if (scope.kind === 'search' && !words(filters.q).length) return paginate([], filters);
    return paginate(this.scoped(scope), filters);
  }

  async rail(collectionId: string, limit: number) {
    if (collectionId === 'selected-for-you') {
      return SELECTED_FOR_YOU.map((id) => this.products.find((p) => p.id === id)).filter((p): p is PublicProduct => !!p).slice(0, limit);
    }
    const base = collectionId === 'all' ? this.products : this.products.filter((p) => p.collectionIds.includes(collectionId));
    return sortProducts(base, collectionId === 'bestsellers' ? 'bestselling' : 'featured').slice(0, limit);
  }

  async byIds(ids: string[]) {
    return ids.map((id) => this.products.find((p) => p.id === id)).filter((p): p is PublicProduct => !!p);
  }

  async related(product: PublicProduct, limit: number) {
    const same = this.products.filter((p) => p.id !== product.id && p.categoryId === product.categoryId);
    const occ = this.products.filter((p) => p.id !== product.id && p.categoryId !== product.categoryId && p.occasions.some((o) => product.occasions.includes(o)));
    return [...same, ...occ].slice(0, limit);
  }

  async suggest(query: string) {
    const out: Suggestion[] = [];
    if (!words(query).length) return out;
    const f: CatalogueFilters = { ...emptyFilters(), q: query };
    for (const c of CATEGORIES) if (matchesQuery({ searchTokens: tokensOf(c.name) }, query)) out.push({ type: 'category', label: c.name, href: `/collections/${c.id}` });
    for (const c of COLLECTIONS) if (matchesQuery({ searchTokens: tokensOf(c.name) }, query)) out.push({ type: 'collection', label: c.name, href: `/collections/${c.id}` });
    for (const p of applyFilters(this.products, f).slice(0, 6)) {
      const sku = p.variants.find((v) => v.sku.toLowerCase().startsWith(query.trim().toLowerCase()))?.sku;
      out.push({ type: 'product', label: p.name, href: `/products/${p.slug}`, image: p.media[0]?.url, ...(sku ? { sku } : {}) });
    }
    return out.slice(0, 10);
  }

  async discover() {
    return { products: this.products, next: null };
  }

  async page(slug: string) {
    return PAGES.find((p) => p.slug === slug) ?? null;
  }

  async sizeGuide(id: string) {
    return SIZE_GUIDES.find((g) => g.id === id) ?? null;
  }

  async reviews() {
    return []; // No fabricated reviews — sample data has none.
  }

  async videos(limit: number) {
    return DEV_VIDEO_PLACEHOLDERS.slice(0, limit); // clearly labelled development placeholders
  }

  async blogs() {
    return { posts: [], categories: BLOG_CATEGORIES }; // no articles until the client approves them
  }

  async blog() {
    return null;
  }
}

function tokensOf(name: string): string[] {
  const out: string[] = [];
  for (const w of words(name)) for (let i = 2; i <= Math.min(15, w.length); i++) out.push(w.slice(0, i));
  return out;
}
