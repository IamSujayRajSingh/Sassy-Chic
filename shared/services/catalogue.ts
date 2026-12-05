import { anchorToken, CANDIDATE_LIMIT, emptyFilters, matchesQuery, paginate, parseFilters, sortProducts, words, type ListingResult } from '../catalogue';
import { BLOG_CATEGORIES, PAGES, projectProduct, SITE_COPY } from '../sample-data';
import { canonicalPolicyHref } from '../policy';
import { activeCouponCodes, resolveAnnouncements, resolveSections, truthfulPromo } from '../content-rules';
import { rankRelated } from '../merchandising';
import { faqsFromPage, mergeSupport } from '../support';
import { publicSettings } from '../settings';
import type { Announcement, BlogPost, Category, Collection, ContentPage, Coupon, FooterLinkGroup, HomepageSection, Product, ProductVariant, PublicProduct, Review, SiteContent, SiteCopy, SizeGuide, SupportSettings, VideoCollaboration } from '../types';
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
  const [settings, t, homepage, ann, footer, copy, coupons, support, contactPage] = await Promise.all([
    loadSettings(ctx.db),
    taxonomy(ctx),
    ctx.db.query<HomepageSection>('homepageSections', { orderBy: [['sortOrder', 'asc']] }),
    ctx.db.get<{ items: Announcement[] }>('settings', 'announcements'),
    ctx.db.get<{ groups: FooterLinkGroup[] }>('settings', 'footer'),
    ctx.db.get<Partial<SiteCopy>>('settings', 'siteCopy'),
    ctx.db.query<Coupon>('coupons', { where: [['active', '==', true]], limit: 100 }),
    ctx.db.get<Partial<SupportSettings>>('settings', 'support'),
    ctx.db.get<ContentPage>('pages', 'contact'),
  ]);
  const assistant = mergeSupport(support);
  // Store-written FAQs first, then the questions already published on the Contact & FAQs page.
  const pub = publicSettings(settings);
  const pageFaqs = faqsFromPage(contactPage ?? PAGES.find((p) => p.slug === 'contact') ?? null, pub).filter((f) => !assistant.faqs.some((x) => x.question.toLowerCase() === f.question.toLowerCase()));
  const rules = { settings: pub, activeCoupons: activeCouponCodes(coupons, now) };
  const sections = homepage
    .filter((s) => s.enabled && live(s, now))
    .map((s) => ({ ...s, slides: s.slides?.filter((x) => live(x, now)), panels: s.panels?.filter((x) => live(x, now)) }));
  return {
    announcements: resolveAnnouncements(ann?.items ?? [], rules).map((a) => (a.href ? { ...a, href: canonicalPolicyHref(a.href) } : a)),
    copy: { ...SITE_COPY, ...(copy ?? {}), newsletter: { ...SITE_COPY.newsletter, ...(copy?.newsletter ?? {}) } },
    categories: t.categories.filter((c) => c.visible),
    collections: t.collections.filter((c) => c.visible),
    homepage: resolveSections(sections, rules),
    settings: { ...pub, promoMessage: truthfulPromo(pub.promoMessage, rules.activeCoupons) },
    // Links saved before the policy pages moved to /pages/… point straight at the canonical routes.
    footer: (footer?.groups ?? []).map((g) => ({ ...g, links: g.links.map((l) => ({ ...l, href: canonicalPolicyHref(l.href) })) })),
    support: assistant.enabled ? { ...assistant, faqs: [...assistant.faqs.filter((f) => f.enabled), ...pageFaqs] } : null,
    devData: !!ctx.devData,
  };
}

/** Published creator/collaboration videos only, in display order. */
export async function publishedVideos(ctx: ServiceContext, limit = 12): Promise<VideoCollaboration[]> {
  const rows = await ctx.db.query<VideoCollaboration>('videoCollaborations', { where: [['isPublished', '==', true]], orderBy: [['displayOrder', 'asc']], limit: Math.min(limit, 24) });
  // Only approved, published videos. With none, the "In Her Words" section hides itself (no placeholders).
  return rows.filter((v) => !v.archived && !v.placeholder);
}

export type PublicBlogSummary = Pick<BlogPost, 'id' | 'slug' | 'title' | 'excerpt' | 'coverImage' | 'category' | 'authorName' | 'publishedAt' | 'updatedAt'>;

const summary = (p: BlogPost): PublicBlogSummary => ({ id: p.id, slug: p.slug, title: p.title, excerpt: p.excerpt, coverImage: p.coverImage, category: p.category, authorName: p.authorName, publishedAt: p.publishedAt, updatedAt: p.updatedAt });

export async function publishedPosts(ctx: ServiceContext, category: string | null, limit = 24): Promise<PublicBlogSummary[]> {
  const where: [string, '==', unknown][] = [['status', '==', 'published']];
  if (category) where.push(['category', '==', category]);
  const rows = await ctx.db.query<BlogPost>('blogPosts', { where, orderBy: [['publishedAt', 'desc']], limit: Math.min(limit, 100) });
  return rows.filter((p) => !p.publishedAt || p.publishedAt <= ctx.now()).map(summary);
}

export async function publishedPost(ctx: ServiceContext, slug: string): Promise<BlogPost | null> {
  const [p] = await ctx.db.query<BlogPost>('blogPosts', { where: [['slug', '==', slug], ['status', '==', 'published']], limit: 1 });
  return p && (!p.publishedAt || p.publishedAt <= ctx.now()) ? p : null;
}

export async function blogCategories(ctx: ServiceContext): Promise<string[]> {
  return (await ctx.db.get<{ categories: string[] }>('settings', 'blog'))?.categories ?? BLOG_CATEGORIES;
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

/**
 * "You may also like" (revision 3): admin picks, same category, shared collections and complementary styles
 * for the same occasion — each from one indexed query, ranked by `rankRelated`. Only published products exist
 * in the projection, so unpublished or deleted products can never appear.
 */
export async function related(ctx: ServiceContext, productId: string, limit: number): Promise<PublicProduct[]> {
  const p = await ctx.db.get<PublicProduct>(PUB, productId);
  if (!p) return [];
  const edit = p.collectionIds.find((c) => !p.occasions.includes(c));
  const [picks, sameCategory, sameCollection, sameOccasion] = await Promise.all([
    p.relatedProductIds?.length ? ctx.db.getMany<PublicProduct>(PUB, p.relatedProductIds.slice(0, 12)) : Promise.resolve([]),
    ctx.db.query<PublicProduct>(PUB, { where: [['categoryId', '==', p.categoryId]], limit: 24 }),
    edit ? ctx.db.query<PublicProduct>(PUB, { where: [['collectionIds', 'array-contains', edit]], limit: 24 }) : Promise.resolve([]),
    p.occasions[0] ? ctx.db.query<PublicProduct>(PUB, { where: [['occasions', 'array-contains', p.occasions[0]]], limit: 24 }) : Promise.resolve([]),
  ]);
  const pool = [...picks.filter((x): x is PublicProduct => !!x), ...sameCategory, ...sameCollection, ...sameOccasion];
  return rankRelated(p, pool.filter((x, i) => pool.findIndex((y) => y.id === x.id) === i), limit);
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
