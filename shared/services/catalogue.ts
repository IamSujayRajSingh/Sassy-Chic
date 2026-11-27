import { anchorToken, CANDIDATE_LIMIT, emptyFilters, matchesQuery, paginate, parseFilters, sortProducts, words, type ListingResult } from '../catalogue';
import { projectProduct } from '../sample-data';
import { publicSettings } from '../settings';
import type { Announcement, Category, Collection, ContentPage, FooterLinkGroup, HomepageSection, Product, ProductVariant, PublicProduct, Review, SiteContent, SizeGuide } from '../types';
import { loadSettings, type ServiceContext } from './context';

const PUB = 'publicProducts';

async function taxonomy(ctx: ServiceContext) {
  const [categories, collections] = await Promise.all([
    ctx.db.query<Category>('categories', { orderBy: [['sortOrder', 'asc']] }),
    ctx.db.query<Collection>('collections', { orderBy: [['sortOrder', 'asc']] }),
  ]);
  return { categories, collections };
}

/** Rebuilds (or removes) the public projection for one product. Idempotent. */
export async function projectProductById(ctx: ServiceContext, productId: string, tax?: { categories: Category[]; collections: Collection[] }): Promise<'published' | 'removed'> {
  const product = await ctx.db.get<Product>('products', productId);
  if (!product || product.status !== 'published') {
    await ctx.db.delete(PUB, productId);
    return 'removed';
  }
  const [variants, t] = await Promise.all([
    ctx.db.query<ProductVariant>('productVariants', { where: [['productId', '==', productId]] }),
    tax ? Promise.resolve(tax) : taxonomy(ctx),
  ]);
  const rating = await productRating(ctx, productId);
  const projected = projectProduct(product, variants, t.collections, t.categories, 1_000_000 - (product.salesCount || 0), rating);
  await ctx.db.set(PUB, productId, projected as unknown as Record<string, unknown>);
  return 'published';
}

export async function reprojectAll(ctx: ServiceContext): Promise<number> {
  const t = await taxonomy(ctx);
  const products = await ctx.db.query<Product>('products', {});
  for (const p of products) await projectProductById(ctx, p.id, t);
  return products.length;
}

async function productRating(ctx: ServiceContext, productId: string): Promise<PublicProduct['rating']> {
  const reviews = await ctx.db.query<Review>('reviews', { where: [['productId', '==', productId], ['status', '==', 'approved']], limit: 500 });
  if (!reviews.length) return null;
  const avg = reviews.reduce((a, r) => a + r.rating, 0) / reviews.length;
  return { average: Math.round(avg * 10) / 10, count: reviews.length };
}

function live(section: { startsAt?: number | null; endsAt?: number | null }, now: number): boolean {
  return (!section.startsAt || section.startsAt <= now) && (!section.endsAt || section.endsAt >= now);
}

export async function siteContent(ctx: ServiceContext): Promise<SiteContent> {
  const now = ctx.now();
  const [settings, t, homepage, ann, footer] = await Promise.all([
    loadSettings(ctx.db),
    taxonomy(ctx),
    ctx.db.query<HomepageSection>('homepageSections', { orderBy: [['sortOrder', 'asc']] }),
    ctx.db.get<{ items: Announcement[] }>('settings', 'announcements'),
    ctx.db.get<{ groups: FooterLinkGroup[] }>('settings', 'footer'),
  ]);
  return {
    announcements: (ann?.items ?? []).filter((a) => a.enabled),
    categories: t.categories.filter((c) => c.visible),
    collections: t.collections.filter((c) => c.visible),
    homepage: homepage
      .filter((s) => s.enabled && live(s, now))
      .map((s) => ({ ...s, slides: s.slides?.filter((x) => live(x, now)), panels: s.panels?.filter((x) => live(x, now)) })),
    settings: publicSettings(settings),
    footer: footer?.groups ?? [],
    devData: !!ctx.devData,
  };
}

export async function productBySlug(ctx: ServiceContext, slug: string): Promise<PublicProduct | null> {
  const [p] = await ctx.db.query<PublicProduct>(PUB, { where: [['slug', '==', slug]], limit: 1 });
  return p ?? null;
}

export interface ListParams {
  scopeCategory?: string;
  scopeCollection?: string;
  params: URLSearchParams;
}

/**
 * Listing strategy: anchor on ONE indexed dimension (category equality, collection array-contains
 * or a search prefix token), fetch at most CANDIDATE_LIMIT documents, then filter/sort/paginate in
 * memory with the shared pure functions. See docs/database-schema.md#listing-queries.
 */
export async function listProducts(ctx: ServiceContext, input: ListParams): Promise<ListingResult> {
  const f = parseFilters(input.params);
  let candidates: PublicProduct[];
  if (input.scopeCategory) {
    candidates = await ctx.db.query<PublicProduct>(PUB, { where: [['categoryId', '==', input.scopeCategory]], limit: CANDIDATE_LIMIT });
  } else if (input.scopeCollection) {
    candidates = await ctx.db.query<PublicProduct>(PUB, { where: [['collectionIds', 'array-contains', input.scopeCollection]], limit: CANDIDATE_LIMIT });
  } else if (f.q) {
    const token = anchorToken(f.q);
    if (!token) return paginate([], f);
    candidates = await ctx.db.query<PublicProduct>(PUB, { where: [['searchTokens', 'array-contains', token]], limit: CANDIDATE_LIMIT });
  } else {
    candidates = await ctx.db.query<PublicProduct>(PUB, { orderBy: [['featuredRank', 'asc']], limit: CANDIDATE_LIMIT });
  }
  return paginate(candidates, f, candidates.length >= CANDIDATE_LIMIT);
}

export async function rail(ctx: ServiceContext, collectionId: string, limit: number): Promise<PublicProduct[]> {
  limit = Math.min(Math.max(limit, 1), 24);
  if (collectionId === 'all') return ctx.db.query<PublicProduct>(PUB, { orderBy: [['featuredRank', 'asc']], limit });
  const collection = await ctx.db.get<Collection>('collections', collectionId);
  if (!collection) return [];
  if (collection.kind === 'manual') {
    const members = await ctx.db.query<{ productId: string; position: number }>('collectionProducts', { where: [['collectionId', '==', collectionId]], orderBy: [['position', 'asc']], limit });
    const docs = await ctx.db.getMany<PublicProduct>(PUB, members.map((m) => m.productId));
    return docs.filter((d): d is PublicProduct => !!d);
  }
  const all = await ctx.db.query<PublicProduct>(PUB, { where: [['collectionIds', 'array-contains', collectionId]], limit: 100 });
  return sortProducts(all, collectionId === 'bestsellers' ? 'bestselling' : 'featured').slice(0, limit);
}

export async function byIds(ctx: ServiceContext, ids: string[]): Promise<PublicProduct[]> {
  const docs = await ctx.db.getMany<PublicProduct>(PUB, ids.slice(0, 30));
  return docs.filter((d): d is PublicProduct => !!d);
}

export async function related(ctx: ServiceContext, productId: string, limit: number): Promise<PublicProduct[]> {
  const p = await ctx.db.get<PublicProduct>(PUB, productId);
  if (!p) return [];
  const same = await ctx.db.query<PublicProduct>(PUB, { where: [['categoryId', '==', p.categoryId]], limit: limit + 1 });
  return same.filter((x) => x.id !== productId).slice(0, limit);
}

export async function suggest(ctx: ServiceContext, query: string) {
  const q = query.trim().slice(0, 60);
  if (!words(q).length) return [];
  const { categories, collections } = await taxonomy(ctx);
  const nameHit = (name: string) => words(q).every((w) => words(name).some((n) => n.startsWith(w)));
  const out: { type: 'product' | 'category' | 'collection'; label: string; href: string; image?: string; sku?: string }[] = [];
  categories.filter((c) => c.visible && nameHit(c.name)).forEach((c) => out.push({ type: 'category', label: c.name, href: `/collections/${c.id}` }));
  collections.filter((c) => c.visible && nameHit(c.name)).forEach((c) => out.push({ type: 'collection', label: c.name, href: `/collections/${c.id}` }));
  const token = anchorToken(q);
  if (token) {
    const products = await ctx.db.query<PublicProduct>(PUB, { where: [['searchTokens', 'array-contains', token]], limit: 40 });
    for (const p of products.filter((x) => matchesQuery(x, q)).slice(0, 6)) {
      const sku = p.variants.find((v) => v.sku.toLowerCase().startsWith(q.toLowerCase()))?.sku;
      out.push({ type: 'product', label: p.name, href: `/products/${p.slug}`, image: p.media[0]?.url, ...(sku ? { sku } : {}) });
    }
  }
  return out.slice(0, 10);
}

export async function discover(ctx: ServiceContext, cursor: string | null) {
  const products = await ctx.db.query<PublicProduct>(PUB, { orderBy: [['slug', 'asc']], limit: 200, ...(cursor ? { startAfterId: cursor } : {}) });
  return { products, next: products.length === 200 ? (products[products.length - 1]?.id ?? null) : null };
}

export async function page(ctx: ServiceContext, slug: string) {
  return ctx.db.get<ContentPage>('pages', slug);
}

export async function sizeGuide(ctx: ServiceContext, id: string) {
  return ctx.db.get<SizeGuide>('sizeGuides', id);
}

export async function approvedReviews(ctx: ServiceContext, productId: string | null, limit: number) {
  const where: [string, '==', unknown][] = [['status', '==', 'approved']];
  if (productId) where.push(['productId', '==', productId]);
  return ctx.db.query<Review>('reviews', { where, orderBy: [['createdAt', 'desc']], limit: Math.min(limit, 50) });
}

export { emptyFilters };
