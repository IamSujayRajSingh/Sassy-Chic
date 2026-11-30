import type { CatalogueFilters, ListingResult } from '@shared/catalogue';
import type { BlogPost, ContentPage, PublicProduct, Review, SiteContent, SizeGuide, VideoCollaboration } from '@shared/types';
import type { PublicBlogSummary } from '@shared/services/catalogue';
import { env } from '../env';
import { FirebaseCatalogueSource } from './firebase-source';
import { PreviewCatalogueSource } from './preview-source';

export type ListingScope =
  | { kind: 'all' }
  | { kind: 'category'; id: string }
  | { kind: 'collection'; id: string }
  | { kind: 'search' };

export interface Suggestion {
  type: 'product' | 'category' | 'collection';
  label: string;
  href: string;
  image?: string;
  sku?: string;
}

/** Read-only public catalogue used by server rendering. Never returns private fields. */
export interface CatalogueSource {
  readonly devData: boolean;
  content(): Promise<SiteContent>;
  product(slug: string): Promise<PublicProduct | null>;
  list(scope: ListingScope, filters: CatalogueFilters): Promise<ListingResult>;
  rail(collectionId: string, limit: number): Promise<PublicProduct[]>;
  byIds(ids: string[]): Promise<PublicProduct[]>;
  related(product: PublicProduct, limit: number): Promise<PublicProduct[]>;
  suggest(query: string): Promise<Suggestion[]>;
  /** Paginated discovery for sitemap / merchant feed. */
  discover(cursor: string | null): Promise<{ products: PublicProduct[]; next: string | null }>;
  page(slug: string): Promise<ContentPage | null>;
  sizeGuide(id: string): Promise<SizeGuide | null>;
  reviews(productId: string | null, limit: number): Promise<Review[]>;
  /** Published collaboration videos (development placeholders only in preview/emulator data). */
  videos(limit: number): Promise<VideoCollaboration[]>;
  blogs(category: string | null): Promise<{ posts: PublicBlogSummary[]; categories: string[] }>;
  blog(slug: string): Promise<BlogPost | null>;
}

let instance: CatalogueSource | null = null;

export function catalogue(): CatalogueSource {
  if (!instance) {
    instance = env.dataMode === 'firebase' && env.catalogueApi ? new FirebaseCatalogueSource(env.catalogueApi) : new PreviewCatalogueSource();
  }
  return instance;
}

export class CatalogueUnavailableError extends Error {
  constructor(message = 'Catalogue temporarily unavailable') {
    super(message);
    this.name = 'CatalogueUnavailableError';
  }
}
