import { filtersToParams, type CatalogueFilters, type ListingResult } from '@shared/catalogue';
import type { BlogPost, ContentPage, PublicProduct, Review, SiteContent, SizeGuide, VideoCollaboration } from '@shared/types';
import type { PublicBlogSummary } from '@shared/services/catalogue';
import { CatalogueUnavailableError, type CatalogueSource, type ListingScope, type Suggestion } from './source';

/**
 * Reads the public catalogue from the Firebase `catalogue` HTTPS function.
 * The endpoint returns only approved public fields (see functions/src/catalogue/http.ts).
 * Responses are cached at the Cloudflare edge for a short TTL; product changes appear within ~1 minute.
 */
export class FirebaseCatalogueSource implements CatalogueSource {
  readonly devData = false;
  private contentCache: { at: number; value: SiteContent } | null = null;

  constructor(private readonly endpoint: string) {}

  private async get<T>(resource: string, params: Record<string, string> = {}, ttl = 60): Promise<T | null> {
    const url = new URL(this.endpoint);
    url.searchParams.set('resource', resource);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    let response: Response;
    try {
      const init: RequestInit & { cf?: Record<string, unknown> } = {
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(8000),
        cf: { cacheTtl: ttl, cacheEverything: true },
      };
      response = await fetch(url, init);
    } catch {
      throw new CatalogueUnavailableError();
    }
    if (response.status === 404) return null;
    if (!response.ok) throw new CatalogueUnavailableError();
    return (await response.json()) as T;
  }

  async content() {
    if (this.contentCache && Date.now() - this.contentCache.at < 30_000) return this.contentCache.value;
    const value = await this.get<SiteContent>('content');
    if (!value) throw new CatalogueUnavailableError();
    this.contentCache = { at: Date.now(), value };
    return value;
  }

  async product(slug: string) {
    return (await this.get<{ product: PublicProduct }>('product', { slug }))?.product ?? null;
  }

  async list(scope: ListingScope, filters: CatalogueFilters) {
    const params = Object.fromEntries(filtersToParams(filters));
    if (scope.kind === 'category' || scope.kind === 'collection') params[scope.kind === 'category' ? 'scopeCategory' : 'scopeCollection'] = scope.id;
    if (filters.page > 1) params.page = String(filters.page);
    const result = await this.get<ListingResult>('list', params, 30);
    if (!result) throw new CatalogueUnavailableError();
    return result;
  }

  async rail(collectionId: string, limit: number) {
    return (await this.get<{ products: PublicProduct[] }>('rail', { collection: collectionId, limit: String(limit) }))?.products ?? [];
  }

  async byIds(ids: string[]) {
    if (!ids.length) return [];
    return (await this.get<{ products: PublicProduct[] }>('batch', { ids: ids.slice(0, 30).join(',') }, 15))?.products ?? [];
  }

  async related(product: PublicProduct, limit: number) {
    return (await this.get<{ products: PublicProduct[] }>('related', { id: product.id, limit: String(limit) }))?.products ?? [];
  }

  async suggest(query: string) {
    return (await this.get<{ suggestions: Suggestion[] }>('suggest', { q: query }, 120))?.suggestions ?? [];
  }

  async discover(cursor: string | null) {
    const r = await this.get<{ products: PublicProduct[]; next: string | null }>('discover', cursor ? { cursor } : {}, 300);
    return r ?? { products: [], next: null };
  }

  async page(slug: string) {
    return (await this.get<{ page: ContentPage }>('page', { slug }, 300))?.page ?? null;
  }

  async sizeGuide(id: string) {
    return (await this.get<{ guide: SizeGuide }>('sizeGuide', { id }, 300))?.guide ?? null;
  }

  async reviews(productId: string | null, limit: number) {
    return (await this.get<{ reviews: Review[] }>('reviews', { ...(productId ? { productId } : {}), limit: String(limit) }, 300))?.reviews ?? [];
  }

  async videos(limit: number) {
    return (await this.get<{ videos: VideoCollaboration[] }>('videos', { limit: String(limit) }, 120))?.videos ?? [];
  }

  async blogs(category: string | null) {
    return (await this.get<{ posts: PublicBlogSummary[]; categories: string[] }>('blogs', category ? { category } : {}, 120)) ?? { posts: [], categories: [] };
  }

  async blog(slug: string) {
    return (await this.get<{ post: BlogPost }>('blog', { slug }, 120))?.post ?? null;
  }
}
