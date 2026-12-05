import { z } from 'zod';
import { slugify } from '../catalogue';
import { applyStock, StockError } from '../inventory';
import { isAdminRole } from '../roles';
import { couponInput, firstError, id as idSchema, mediaItem, productInput, stockAdjustment, variantInput, email as emailSchema } from '../schemas';
import { businessDate, mergeSettings, qrCaptionProblem, startOfBusinessDay } from '../settings';
import { BLOG_CATEGORIES, SITE_COPY } from '../sample-data';
import type {
  Announcement, BlogPost, SiteCopy, VideoCollaboration, Category, Collection, ContentPage, Coupon, FooterLinkGroup, HomepageSection, Order, PageDraft, PageRevision, PaymentMethod, Product, ProductVariant, ReturnRequest, Review, SizeGuide, StoreSettings,
} from '../types';
import { audit, fail, loadSettings, requirePermission, type Actor, type ServiceContext } from './context';
import { projectProductById, reprojectAll } from './catalogue';
import { toCustomerOrder, type StoredOrder } from './orders';
import type { CustomerStats } from './checkout';

/* ---------------- Products ---------------- */

export interface AdminProductRow {
  id: string;
  name: string;
  slug: string;
  status: Product['status'];
  categoryId: string;
  sellingPricePaise: number;
  mrpPaise: number;
  image: string;
  variantCount: number;
  stock: number;
  updatedAt: number;
  devData: boolean;
}

export async function listProducts(ctx: ServiceContext, actor: Actor, raw: unknown): Promise<AdminProductRow[]> {
  requirePermission(actor, 'products:read');
  const q = z.object({ search: z.string().max(80).default(''), status: z.enum(['', 'draft', 'published', 'archived']).default('') }).parse(raw ?? {});
  const where: [string, '==', unknown][] = q.status ? [['status', '==', q.status]] : [];
  const products = await ctx.db.query<Product>('products', { where, orderBy: [['updatedAt', 'desc']], limit: 500 });
  const variants = await ctx.db.query<ProductVariant>('productVariants', { limit: 5000 });
  const s = q.search.toLowerCase();
  return products
    .filter((p) => !s || p.name.toLowerCase().includes(s) || p.slug.includes(s) || variants.some((v) => v.productId === p.id && v.sku.toLowerCase().includes(s)))
    .map((p) => {
      const vs = variants.filter((v) => v.productId === p.id);
      return {
        id: p.id, name: p.name, slug: p.slug, status: p.status, categoryId: p.categoryId, sellingPricePaise: p.sellingPricePaise, mrpPaise: p.mrpPaise,
        image: p.media[0]?.url ?? '', variantCount: vs.length, stock: vs.reduce((a, v) => a + v.availableStock - v.reservedStock, 0), updatedAt: p.updatedAt, devData: !!p.devData,
      };
    });
}

export async function getProduct(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'products:read');
  const { id } = z.object({ id: idSchema }).parse(raw);
  const product = await ctx.db.get<Product>('products', id);
  if (!product) fail('not-found', 'Product not found.');
  const variants = await ctx.db.query<ProductVariant>('productVariants', { where: [['productId', '==', id]] });
  return { product, variants };
}

export async function saveProduct(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'products:write');
  const p = productInput.safeParse(raw);
  if (!p.success) fail('invalid-argument', firstError(p.error));
  const input = p.data;
  const now = ctx.now();
  const id = input.id ?? (slugify(input.name) || ctx.newId().slice(0, 12));
  const clash = await ctx.db.query<Product>('products', { where: [['slug', '==', input.slug]], limit: 2 });
  if (clash.some((c) => c.id !== id)) fail('already-exists', 'Another product already uses this URL slug.');
  const existing = await ctx.db.get<Product>('products', id);
  if (!input.id && existing) fail('already-exists', 'A product with this name already exists. Change the name or slug.');
  const product: Product = {
    ...(existing ?? { salesCount: 0, createdAt: now, publishedAt: null }),
    ...input, id, hsnCode: input.hsnCode ?? '',
    publishedAt: input.status === 'published' ? (existing?.publishedAt ?? now) : (existing?.publishedAt ?? null),
    updatedAt: now,
  } as Product;
  if (existing?.devData) product.devData = true;
  await ctx.db.set('products', id, product as unknown as Record<string, unknown>);
  await syncManualMemberships(ctx, id, input.collectionIds, existing?.collectionIds ?? []);
  await projectProductById(ctx, id);
  await audit(ctx, actor, existing ? 'product.update' : 'product.create', id, { status: input.status, price: input.sellingPricePaise });
  return { id };
}

async function syncManualMemberships(ctx: ServiceContext, productId: string, next: string[], prev: string[]) {
  const collections = await ctx.db.getMany<Collection>('collections', [...new Set([...next, ...prev])]);
  const manual = new Set(collections.filter((c): c is Collection => !!c && c.kind === 'manual').map((c) => c.id));
  for (const c of prev) if (!next.includes(c) && manual.has(c)) await ctx.db.delete('collectionProducts', `${c}_${productId}`);
  for (const c of next) {
    if (!manual.has(c) || prev.includes(c)) continue;
    const count = await ctx.db.count('collectionProducts', { where: [['collectionId', '==', c]] });
    await ctx.db.set('collectionProducts', `${c}_${productId}`, { collectionId: c, productId, position: count + 1 });
  }
}

export async function setProductStatus(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'products:write');
  const { id, status } = z.object({ id: idSchema, status: z.enum(['draft', 'published', 'archived']) }).parse(raw);
  const p = await ctx.db.get<Product>('products', id);
  if (!p) fail('not-found', 'Product not found.');
  if (status === 'published') {
    const vs = await ctx.db.query<ProductVariant>('productVariants', { where: [['productId', '==', id], ['status', '==', 'active']], limit: 1 });
    if (!vs.length) fail('failed-precondition', 'Add at least one active variant before publishing.');
    if (!p.media.length) fail('failed-precondition', 'Add at least one image before publishing.');
  }
  await ctx.db.update('products', id, { status, updatedAt: ctx.now(), ...(status === 'published' && !p.publishedAt ? { publishedAt: ctx.now() } : {}) });
  await projectProductById(ctx, id);
  await audit(ctx, actor, `product.${status}`, id);
  return { id, status };
}

export async function duplicateProduct(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'products:write');
  const { id } = z.object({ id: idSchema }).parse(raw);
  const src = await ctx.db.get<Product>('products', id);
  if (!src) fail('not-found', 'Product not found.');
  const suffix = ctx.newId().replace(/-/g, '').slice(0, 5);
  const newId = `${src.id.slice(0, 50)}-copy-${suffix}`;
  const now = ctx.now();
  const { devData: _d, ...rest } = src;
  void _d;
  await ctx.db.create('products', newId, { ...rest, id: newId, name: `${src.name} (copy)`, slug: newId, status: 'draft', salesCount: 0, publishedAt: null, createdAt: now, updatedAt: now } as unknown as Record<string, unknown>);
  const variants = await ctx.db.query<ProductVariant>('productVariants', { where: [['productId', '==', id]] });
  for (const v of variants) {
    const sku = `${v.sku}-C${suffix}`.toUpperCase().slice(0, 40);
    await ctx.db.create('productVariants', sku.toLowerCase(), { ...v, id: sku.toLowerCase(), productId: newId, sku, availableStock: 0, reservedStock: 0, createdAt: now, updatedAt: now } as unknown as Record<string, unknown>);
  }
  await audit(ctx, actor, 'product.duplicate', newId, { from: id });
  return { id: newId };
}

export async function saveVariant(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'products:write');
  const p = variantInput.safeParse(raw);
  if (!p.success) fail('invalid-argument', firstError(p.error));
  const input = p.data;
  const id = input.id ?? input.sku.toLowerCase();
  const now = ctx.now();
  const product = await ctx.db.get<Product>('products', input.productId);
  if (!product) fail('not-found', 'Product not found.');
  const skuClash = await ctx.db.query<ProductVariant>('productVariants', { where: [['sku', '==', input.sku]], limit: 2 });
  if (skuClash.some((v) => v.id !== id)) fail('already-exists', `SKU ${input.sku} is already in use.`);
  await ctx.db.transaction(async (tx) => {
    const existing = await tx.get<ProductVariant>('productVariants', id);
    const { initialStock, ...fields } = input;
    // Stock is never edited directly here — only via adjustStock (audited movements).
    const variant: ProductVariant = {
      ...fields, id, availableStock: existing?.availableStock ?? initialStock ?? 0, reservedStock: existing?.reservedStock ?? 0,
      createdAt: existing?.createdAt ?? now, updatedAt: now,
    } as ProductVariant;
    tx.set('productVariants', id, variant as unknown as Record<string, unknown>);
    if (!existing && initialStock) {
      tx.create('inventoryMovements', `${id}_initial`, { variantId: id, sku: input.sku, productId: input.productId, action: 'adjust', quantity: initialStock, delta: initialStock, reason: 'received_stock', note: 'Initial stock', actor: actor.email, at: now });
    }
  });
  await projectProductById(ctx, input.productId);
  await audit(ctx, actor, 'variant.save', id, { sku: input.sku, price: input.sellingPricePaise });
  return { id };
}

/* ---------------- Inventory ---------------- */

export async function listInventory(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'inventory:read');
  const q = z.object({ search: z.string().max(80).default(''), filter: z.enum(['all', 'low', 'out']).default('all') }).parse(raw ?? {});
  const [variants, products] = await Promise.all([ctx.db.query<ProductVariant>('productVariants', { limit: 5000 }), ctx.db.query<Product>('products', { limit: 1000 })]);
  const names = new Map(products.map((p) => [p.id, p.name]));
  const s = q.search.toLowerCase();
  return variants
    .map((v) => ({ ...v, productName: names.get(v.productId) ?? v.productId, sellable: v.availableStock - v.reservedStock }))
    .filter((v) => !s || v.sku.toLowerCase().includes(s) || v.productName.toLowerCase().includes(s))
    .filter((v) => q.filter === 'all' || (q.filter === 'out' ? v.sellable <= 0 : v.sellable > 0 && v.sellable <= v.lowStockThreshold))
    .sort((a, b) => a.productName.localeCompare(b.productName) || a.sku.localeCompare(b.sku));
}

export async function adjustStock(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'inventory:write');
  const p = stockAdjustment.safeParse(raw);
  if (!p.success) fail('invalid-argument', firstError(p.error));
  const { variantId, delta, reason, note } = p.data;
  const result = await ctx.db.transaction(async (tx) => {
    const v = await tx.get<ProductVariant>('productVariants', variantId);
    if (!v) fail('not-found', 'Variant not found.');
    let next;
    try {
      next = applyStock(v, 'adjust', delta);
    } catch (e) {
      if (e instanceof StockError) fail('failed-precondition', e.message);
      throw e;
    }
    const now = ctx.now();
    tx.update('productVariants', variantId, { availableStock: next.availableStock, updatedAt: now });
    tx.create('inventoryMovements', ctx.newId(), { variantId, sku: v.sku, productId: v.productId, action: 'adjust', quantity: Math.abs(delta), delta, reason, note, before: v.availableStock, after: next.availableStock, actor: actor.email, at: now });
    return { productId: v.productId, sku: v.sku, before: v.availableStock, after: next.availableStock };
  });
  await projectProductById(ctx, result.productId);
  await audit(ctx, actor, 'inventory.adjust', variantId, { sku: result.sku, delta, reason, before: result.before, after: result.after });
  return result;
}

export async function listMovements(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'inventory:read');
  const q = z.object({ variantId: idSchema.optional() }).parse(raw ?? {});
  return ctx.db.query<Record<string, unknown>>('inventoryMovements', { ...(q.variantId ? { where: [['variantId', '==', q.variantId]] } : {}), orderBy: [['at', 'desc']], limit: 200 });
}

/* ---------------- Orders ---------------- */

const orderQuery = z.object({
  search: z.string().max(80).default(''),
  orderStatus: z.string().max(30).default(''),
  paymentStatus: z.string().max(30).default(''),
  fulfilmentStatus: z.string().max(30).default(''),
  from: z.number().int().optional(),
  to: z.number().int().optional(),
});

export async function listOrders(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'orders:read');
  const q = orderQuery.parse(raw ?? {});
  const where: [string, '==' | '>=' | '<=', unknown][] = [];
  if (q.orderStatus) where.push(['orderStatus', '==', q.orderStatus]);
  if (q.from) where.push(['createdAt', '>=', q.from]);
  if (q.to) where.push(['createdAt', '<=', q.to]);
  const rows = await ctx.db.query<StoredOrder>('orders', { where, orderBy: [['createdAt', 'desc']], limit: 500 });
  const s = q.search.trim().toLowerCase();
  return rows
    .filter((o) => (!q.paymentStatus || o.paymentStatus === q.paymentStatus) && (!q.fulfilmentStatus || o.fulfilmentStatus === q.fulfilmentStatus))
    .filter((o) => !s || o.number.toLowerCase().includes(s) || o.customer.email.toLowerCase().includes(s) || o.customer.phone.includes(s) || o.customer.name.toLowerCase().includes(s))
    .map((o) => ({
      id: o.id, number: o.number, createdAt: o.createdAt, customerName: o.customer.name, customerEmail: o.customer.email, totalPaise: o.totalPaise,
      paymentMethod: o.paymentMethod, orderStatus: o.orderStatus, paymentStatus: o.paymentStatus, fulfilmentStatus: o.fulfilmentStatus,
      items: o.lines.reduce((a, l) => a + l.quantity, 0), devData: !!o.devData,
    }));
}

export async function getOrderAdmin(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'orders:read');
  const { id } = z.object({ id: idSchema }).parse(raw);
  const o = await ctx.db.get<StoredOrder>('orders', id);
  if (!o) fail('not-found', 'Order not found.');
  const [refunds, returns, payments] = await Promise.all([
    ctx.db.query<Record<string, unknown>>('refunds', { where: [['orderId', '==', id]] }),
    ctx.db.query<ReturnRequest>('returns', { where: [['orderId', '==', id]] }),
    ctx.db.query<Record<string, unknown>>('payments', { where: [['orderId', '==', id]] }),
  ]);
  return { order: { ...toCustomerOrder(o), notes: o.notes ?? [], attribution: o.attribution, razorpayOrderId: o.razorpayOrderId, paymentId: o.paymentId ?? null, consent: o.consent }, refunds, returns, payments };
}

export async function exportOrders(ctx: ServiceContext, actor: Actor, raw: unknown): Promise<string[][]> {
  requirePermission(actor, 'orders:export');
  const rows = await listOrders(ctx, actor, raw);
  await audit(ctx, actor, 'orders.export', 'orders', { count: rows.length });
  return [
    ['Order', 'Date (IST)', 'Customer', 'Email', 'Items', 'Total (INR)', 'Payment method', 'Order status', 'Payment status', 'Fulfilment status'],
    ...rows.map((r) => [r.number, businessDate(r.createdAt), r.customerName, r.customerEmail, String(r.items), (r.totalPaise / 100).toFixed(2), r.paymentMethod, r.orderStatus, r.paymentStatus, r.fulfilmentStatus]),
  ];
}

export async function listReturns(ctx: ServiceContext, actor: Actor) {
  requirePermission(actor, 'orders:read');
  return ctx.db.query<ReturnRequest>('returns', { orderBy: [['createdAt', 'desc']], limit: 300 });
}

/* ---------------- Customers ---------------- */

export async function listCustomers(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'customers:read');
  const { search } = z.object({ search: z.string().max(80).default('') }).parse(raw ?? {});
  const orders = await ctx.db.query<StoredOrder>('orders', { orderBy: [['createdAt', 'desc']], limit: 2000 });
  const map = new Map<string, { key: string; name: string; email: string; phone: string; uid: string | null; orders: number; salesPaise: number; returns: number; lastOrderAt: number }>();
  for (const o of orders) {
    if (o.orderStatus === 'expired' || o.orderStatus === 'pending_payment') continue;
    const key = o.customerKey ?? o.customer.email;
    const cur = map.get(key) ?? { key, name: o.customer.name, email: o.customer.email, phone: o.customer.phone, uid: o.uid, orders: 0, salesPaise: 0, returns: 0, lastOrderAt: 0 };
    cur.orders += 1;
    if (o.orderStatus !== 'cancelled') cur.salesPaise += o.totalPaise - (o.refundedPaise ?? 0);
    if (o.orderStatus === 'returned') cur.returns += 1;
    cur.lastOrderAt = Math.max(cur.lastOrderAt, o.createdAt);
    map.set(key, cur);
  }
  const s = search.toLowerCase();
  return [...map.values()]
    .filter((c) => !s || c.name.toLowerCase().includes(s) || c.email.includes(s) || c.phone.includes(s))
    .map((c) => ({ ...c, segment: c.orders >= 3 ? 'Loyal (3+ orders)' : c.orders === 2 ? 'Repeat' : 'First-time' }))
    .sort((a, b) => b.lastOrderAt - a.lastOrderAt);
}

export async function getCustomer(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'customers:read');
  const { key } = z.object({ key: z.string().min(3).max(120) }).parse(raw);
  const orders = await ctx.db.query<StoredOrder>('orders', { where: [['customerKey', '==', key]], orderBy: [['createdAt', 'desc']], limit: 100 });
  const notes = await ctx.db.query<{ text: string; by: string; at: number }>('customerNotes', { where: [['customerKey', '==', key]], orderBy: [['at', 'desc']], limit: 100 });
  const stats = await ctx.db.get<CustomerStats>('customerStats', key);
  return { orders: orders.map(toCustomerOrder), notes, stats };
}

export async function addCustomerNote(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'customers:write');
  const p = z.object({ key: z.string().min(3).max(120), text: z.string().trim().min(1).max(1000) }).parse(raw);
  await ctx.db.create('customerNotes', ctx.newId(), { customerKey: p.key, text: p.text, by: actor.email, at: ctx.now() });
  await audit(ctx, actor, 'customer.note', p.key);
  return { ok: true };
}

/* ---------------- Coupons ---------------- */

export async function listCoupons(ctx: ServiceContext, actor: Actor) {
  requirePermission(actor, 'coupons:write');
  return ctx.db.query<Coupon>('coupons', { orderBy: [['code', 'asc']], limit: 500 });
}

export async function saveCoupon(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'coupons:write');
  const p = couponInput.safeParse(raw);
  if (!p.success) fail('invalid-argument', firstError(p.error));
  await ctx.db.transaction(async (tx) => {
    const existing = await tx.get<Coupon>('coupons', p.data.code);
    tx.set('coupons', p.data.code, { ...p.data, usedCount: existing?.usedCount ?? 0 });
  });
  await audit(ctx, actor, 'coupon.save', p.data.code, { type: p.data.type, value: p.data.value, active: p.data.active });
  return { code: p.data.code };
}

/* ---------------- Content ---------------- */

export async function getContentAdmin(ctx: ServiceContext, actor: Actor) {
  requirePermission(actor, 'products:read');
  const [siteCopyDoc, blogSettings, pageDrafts] = await Promise.all([ctx.db.get<Partial<SiteCopy>>('settings', 'siteCopy'), ctx.db.get<{ categories: string[] }>('settings', 'blog'), ctx.db.query<PageDraft>('pageDrafts', {})]);
  const [settings, homepage, categories, collections, pages, sizeGuides, ann, footer, members] = await Promise.all([
    loadSettings(ctx.db),
    ctx.db.query<HomepageSection>('homepageSections', { orderBy: [['sortOrder', 'asc']] }),
    ctx.db.query<Category>('categories', { orderBy: [['sortOrder', 'asc']] }),
    ctx.db.query<Collection>('collections', { orderBy: [['sortOrder', 'asc']] }),
    ctx.db.query<ContentPage>('pages', { orderBy: [['slug', 'asc']] }),
    ctx.db.query<SizeGuide>('sizeGuides', {}),
    ctx.db.get<{ items: Announcement[] }>('settings', 'announcements'),
    ctx.db.get<{ groups: FooterLinkGroup[] }>('settings', 'footer'),
    ctx.db.query<{ collectionId: string; productId: string; position: number }>('collectionProducts', { orderBy: [['position', 'asc']], limit: 2000 }),
  ]);
  const siteCopy: SiteCopy = { ...SITE_COPY, ...(siteCopyDoc ?? {}), newsletter: { ...SITE_COPY.newsletter, ...(siteCopyDoc?.newsletter ?? {}) } };
  return { settings, homepage, categories, collections, pages, pageDrafts, sizeGuides, announcements: ann?.items ?? [], footer: footer?.groups ?? [], members, siteCopy, blogCategories: blogSettings?.categories ?? BLOG_CATEGORIES };
}

const cta = z.object({ label: z.string().trim().max(40), href: z.string().trim().max(300).refine((h) => h.startsWith('/') || h.startsWith('https://'), 'Links must start with / or https://') });
const slide = z.object({
  id: z.string().min(1).max(40), eyebrow: z.string().max(60).optional(), title: z.string().max(120), subtitle: z.string().max(300).optional(), cta,
  desktop: mediaItem, mobile: mediaItem.nullable(), videoUrl: z.string().max(500).optional(), align: z.enum(['center', 'left', 'right']), tone: z.enum(['light', 'dark']),
  startsAt: z.number().int().nullable().optional(), endsAt: z.number().int().nullable().optional(),
  hideText: z.boolean().optional(),
  copyOptions: z.object({ titles: z.array(z.string().max(120)).max(6).optional(), subtitles: z.array(z.string().max(300)).max(6).optional(), ctaLabels: z.array(z.string().max(40)).max(6).optional() }).optional(),
});
const requirement = z.union([z.enum(['freeShipping', 'returns', 'exchanges', 'cod']), z.string().regex(/^coupon:[A-Z0-9_-]{3,24}$/)]);
const messageSchema = z.object({
  id: z.string().min(1).max(40), text: z.string().trim().min(1).max(140), detail: z.string().max(200).optional(), icon: z.string().max(20).optional(),
  href: z.string().max(300).refine((h) => !h || h.startsWith('/') || h.startsWith('https://'), 'Links must start with / or https://').optional(),
  enabled: z.boolean(), requires: z.array(requirement).max(4).optional(),
});
const sectionSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{2,40}$/), type: z.enum(['hero', 'newSeason', 'categories', 'statement', 'splitCampaign', 'productRail', 'occasions', 'editorialGrid', 'seasonal', 'reviews', 'newsletter', 'trust', 'videos']),
  enabled: z.boolean(), sortOrder: z.number().int().min(0).max(1000), eyebrow: z.string().max(60).optional(), title: z.string().max(120).optional(), subtitle: z.string().max(300).optional(),
  ctaLabel: z.string().max(40).optional(), ctaHref: z.string().max(300).refine((h) => !h || h.startsWith('/') || h.startsWith('https://'), 'Links must start with / or https://').optional(),
  messages: z.array(messageSchema).max(12).optional(),
  collectionId: z.string().max(64).optional(), slides: z.array(slide).max(8).optional(), panels: z.array(slide).max(8).optional(), text: z.string().max(500).optional(),
  startsAt: z.number().int().nullable().optional(), endsAt: z.number().int().nullable().optional(),
});

export async function saveHomepage(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'content:write');
  const sections = z.array(sectionSchema).max(30).parse(raw);
  const existing = await ctx.db.query<HomepageSection>('homepageSections', {});
  await ctx.db.transaction(async (tx) => {
    for (const s of existing) if (!sections.some((x) => x.id === s.id)) tx.delete('homepageSections', s.id);
    for (const s of sections) tx.set('homepageSections', s.id, s);
  });
  await audit(ctx, actor, 'content.homepage', 'homepage', { sections: sections.length });
  return { ok: true };
}

export async function saveAnnouncements(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'content:write');
  const items = z.array(z.object({ id: z.string().min(1).max(40), text: z.string().trim().min(1).max(140), href: z.string().max(300).optional(), enabled: z.boolean(), requires: z.array(requirement).max(4).optional() })).max(10).parse(raw);
  await ctx.db.set('settings', 'announcements', { items });
  await audit(ctx, actor, 'content.announcements', 'announcements');
  return { ok: true };
}

export async function saveFooter(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'content:write');
  const groups = z.array(z.object({ title: z.string().max(40), links: z.array(cta).max(12) })).max(5).parse(raw);
  await ctx.db.set('settings', 'footer', { groups });
  await audit(ctx, actor, 'content.footer', 'footer');
  return { ok: true };
}

export async function saveCategory(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'content:write');
  const c = z.object({ id: z.string().regex(/^[a-z0-9-]{2,60}$/), name: z.string().trim().min(2).max(60), description: z.string().max(300), image: mediaItem.nullable(), sortOrder: z.number().int(), visible: z.boolean() }).parse(raw);
  await ctx.db.set('categories', c.id, c);
  await reprojectAll(ctx);
  await audit(ctx, actor, 'content.category', c.id);
  return { id: c.id };
}

const ruleSchema = z.object({ field: z.enum(['label', 'category', 'occasion', 'maxPrice', 'minDiscount', 'publishedWithinDays']), value: z.string().max(60) });
export async function saveCollection(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'content:write');
  const c = z.object({
    id: z.string().regex(/^[a-z0-9-]{2,60}$/), name: z.string().trim().min(2).max(60), shortName: z.string().trim().max(30).optional(), description: z.string().max(300), kind: z.enum(['manual', 'rule']), group: z.enum(['occasion', 'edit']),
    rules: z.array(ruleSchema).max(5), strategy: z.literal('curated'), banner: z.object({ desktop: mediaItem.nullable(), mobile: mediaItem.nullable() }).nullable(),
    gridLayout: z.enum(['regular', 'editorial']).optional(),
    gridBanners: z.array(z.object({
      id: z.string().max(40), position: z.number().int().min(0).max(1200), image: mediaItem, title: z.string().max(120), linkLabel: z.string().max(40),
      href: z.string().max(300).refine((h) => !h || h.startsWith('/') || h.startsWith('https://'), 'Links must start with / or https://'),
      description: z.string().max(200).optional(), side: z.enum(['left', 'right']).optional(),
    })).max(24),
    sortOrder: z.number().int(), visible: z.boolean(), seoTitle: z.string().max(70).optional(), seoDescription: z.string().max(170).optional(),
    members: z.array(idSchema).max(500).optional(),
  }).parse(raw);
  const { members, ...collection } = c;
  await ctx.db.set('collections', c.id, collection);
  if (c.kind === 'manual' && members) {
    const prev = await ctx.db.query<{ productId: string }>('collectionProducts', { where: [['collectionId', '==', c.id]] });
    await ctx.db.transaction(async (tx) => {
      for (const m of prev) if (!members.includes(m.productId)) tx.delete('collectionProducts', `${c.id}_${m.productId}`);
      members.forEach((productId, i) => tx.set('collectionProducts', `${c.id}_${productId}`, { collectionId: c.id, productId, position: i + 1 }));
    });
    const affected = [...new Set([...members, ...prev.map((m) => m.productId)])];
    for (const pid of affected) {
      const p = await ctx.db.get<Product>('products', pid);
      if (!p) continue;
      const ids = members.includes(pid) ? [...new Set([...p.collectionIds, c.id])] : p.collectionIds.filter((x) => x !== c.id);
      await ctx.db.update('products', pid, { collectionIds: ids });
    }
  }
  await reprojectAll(ctx);
  await audit(ctx, actor, 'content.collection', c.id, { kind: c.kind });
  return { id: c.id };
}

const pageText = (max: number) => z.string().trim().max(max);
const aboutSchema = z.object({
  hero: z.object({ eyebrow: pageText(60), title: pageText(120).min(2), lead: pageText(600) }),
  story: z.object({ eyebrow: pageText(60), title: pageText(120), paragraphs: z.array(pageText(1200)).max(8) }),
  values: z.object({ title: pageText(120), subtitle: pageText(300), items: z.array(z.object({ title: pageText(60), text: pageText(300) })).max(8) }),
  everyday: z.object({
    title: pageText(120), subtitle: pageText(300),
    categories: z.array(z.object({ label: pageText(60), href: z.string().trim().max(300).refine((h) => !h || h.startsWith('/'), 'Category links must be site paths starting with /') })).max(12),
    audiences: z.array(z.object({ title: pageText(60), text: pageText(300) })).max(6),
  }),
  quality: z.object({ title: pageText(120), subtitle: pageText(300), items: z.array(z.object({ title: pageText(60), text: pageText(300) })).max(8) }),
  next: z.object({ eyebrow: pageText(60), title: pageText(120), text: pageText(800), tagline: pageText(200), ctaLabel: pageText(40), ctaHref: z.string().trim().max(300).refine((h) => h.startsWith('/'), 'The button link must be a site path starting with /') }),
  contactTitle: pageText(120),
});

export const pageSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]{2,40}$/),
  title: z.string().trim().min(2).max(100),
  body: z.string().max(60000),
  seoDescription: z.string().max(170).optional(),
  layout: z.enum(['policy', 'about']).optional(),
  intro: pageText(400).optional(),
  effectiveDate: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/, 'Use the date format YYYY-MM-DD').optional(),
  glance: z.array(z.object({ label: pageText(40), value: pageText(60) })).max(6).optional(),
  closing: z.object({ eyebrow: pageText(60).optional(), title: pageText(120).optional(), text: pageText(800), signoff: pageText(200).optional() }).optional(),
  about: aboutSchema.optional(),
  /** false (default) = save as an unpublished draft; true = publish to the live site. */
  publish: z.boolean().optional(),
});

/** Visible placeholder text must never reach a published page. */
const PLACEHOLDER = /\[(insert|add|tbc|todo)[^\]]*\]|lorem ipsum|placeholder/i;

/**
 * Saves a page as a draft (`pageDrafts/{slug}`) or publishes it (`pages/{slug}`). Every publication is kept in
 * `pageRevisions` (append-only) so legal wording can be audited. Policy pages (terms, shipping & returns,
 * privacy) are legal documents: anyone with content:write may prepare a draft, but publishing needs settings:write.
 */
export async function savePage(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'content:write');
  const parsed = pageSchema.safeParse(raw);
  if (!parsed.success) fail('invalid-argument', firstError(parsed.error));
  const { publish = false, ...p } = parsed.data;
  const now = ctx.now();
  const by = actor.email ?? actor.uid ?? 'unknown';
  if (!publish) {
    await ctx.db.set('pageDrafts', p.slug, { ...p, updatedAt: now, savedBy: by });
    await audit(ctx, actor, 'content.page.draft', p.slug);
    return { slug: p.slug, published: false };
  }
  if (p.layout === 'policy') {
    requirePermission(actor, 'settings:write');
    if (!p.effectiveDate) fail('invalid-argument', 'Add the “Last updated” date before publishing a policy.');
  }
  const visible = [p.title, p.body, p.intro ?? '', JSON.stringify(p.about ?? {}), JSON.stringify(p.closing ?? {}), JSON.stringify(p.glance ?? [])].join('\n');
  if (PLACEHOLDER.test(visible)) fail('invalid-argument', 'Remove placeholder text such as “[Insert …]” before publishing. Missing details can be added in Settings.');
  const page = { ...p, updatedAt: now };
  const revisionId = ctx.newId();
  await ctx.db.transaction(async (tx) => {
    const draft = await tx.get('pageDrafts', p.slug);
    tx.set('pages', p.slug, page);
    tx.create('pageRevisions', revisionId, { id: revisionId, slug: p.slug, page, publishedAt: now, publishedBy: by });
    if (draft) tx.delete('pageDrafts', p.slug);
  });
  await audit(ctx, actor, 'content.page.publish', p.slug, { revisionId, effectiveDate: p.effectiveDate ?? null });
  return { slug: p.slug, published: true, revisionId };
}

/** Discards an unpublished draft (the published page is unchanged). */
export async function discardPageDraft(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'content:write');
  const { slug } = z.object({ slug: z.string().regex(/^[a-z0-9-]{2,40}$/) }).parse(raw);
  await ctx.db.delete('pageDrafts', slug);
  await audit(ctx, actor, 'content.page.discardDraft', slug);
  return { slug };
}

/** Publication history of a page, newest first. */
export async function listPageRevisions(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'content:write');
  const { slug } = z.object({ slug: z.string().regex(/^[a-z0-9-]{2,40}$/) }).parse(raw);
  return ctx.db.query<PageRevision>('pageRevisions', { where: [['slug', '==', slug]], orderBy: [['publishedAt', 'desc']], limit: 50 });
}

export async function saveSizeGuide(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'content:write');
  const g = z.object({ id: z.string().regex(/^[a-z0-9-]{2,40}$/), name: z.string().max(80), unit: z.enum(['in', 'cm']), columns: z.array(z.string().max(20)).max(8), rows: z.array(z.object({ size: z.string().max(10), values: z.array(z.string().max(12)).max(8) })).max(15), notes: z.string().max(500).optional() }).parse(raw);
  await ctx.db.set('sizeGuides', g.id, g);
  await audit(ctx, actor, 'content.sizeGuide', g.id);
  return { id: g.id };
}

const settingsSchema = z.object({
  freeShippingThresholdPaise: z.number().int().min(0), standardShippingPaise: z.number().int().min(0), codEnabled: z.boolean(), codLimitPaise: z.number().int().min(0), codFeePaise: z.number().int().min(0),
  exchangeDays: z.number().int().min(0).max(90), returnDays: z.number().int().min(0).max(90), cancellationWindowHours: z.number().int().min(0).max(720),
  refundProcessingDays: z.string().max(40), metroDeliveryText: z.string().max(40), otherDeliveryText: z.string().max(40),
  manualZones: z.array(z.object({ id: z.string().max(30), name: z.string().max(60), pinPrefixes: z.array(z.string().regex(/^[1-9][0-9]{0,5}$/)).max(200), minDays: z.number().int().min(0).max(30), maxDays: z.number().int().min(0).max(30), codAvailable: z.boolean() })).max(20),
  taxSlabs: z.array(z.object({ maxUnitPricePaise: z.number().int().positive().nullable(), ratePercent: z.number().min(0).max(28) })).min(1).max(5),
  gstin: z.string().max(15), reservationMinutes: z.number().int().min(10).max(120), lowStockDefault: z.number().int().min(0).max(100),
  contact: z.object({ email: z.string().max(120), phone: z.string().max(20), whatsapp: z.string().max(20), address: z.string().max(300), hours: z.string().max(80) }),
  social: z.object(Object.fromEntries(['instagram', 'facebook', 'youtube', 'pinterest', 'whatsapp', 'linkedin', 'x'].map((k) => [k, z.string().max(200).refine((u) => !u || u.startsWith('https://'), 'Social links must start with https://').optional()]))),
  promoMessage: z.string().max(140),
  qr: z.object({
    enabled: z.boolean(), imageUrl: z.string().max(1_600_000), destinationUrl: z.string().max(500), caption: z.string().trim().max(80),
    mode: z.enum(['auto', 'image']).optional(), showOnMobile: z.boolean().optional(),
  }).superRefine((q, c) => {
    const problem = qrCaptionProblem(q.caption, q.destinationUrl);
    if (problem) c.addIssue({ code: 'custom', message: problem, path: ['caption'] });
    if (q.enabled && !/^https:\/\/[^\s]+$/.test(q.destinationUrl)) c.addIssue({ code: 'custom', message: 'Add the https:// destination the QR code should open before turning it on.', path: ['destinationUrl'] });
    if (q.enabled && q.mode === 'image' && !q.imageUrl) c.addIssue({ code: 'custom', message: 'Upload the QR image or switch to an automatically generated code.', path: ['imageUrl'] });
  }),
  processingTimeText: z.string().trim().max(40),
  returnPolicyVersion: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the policy date as YYYY-MM-DD'),
  changeOfMindRefunds: z.boolean(),
  grievanceOfficer: z.object({
    name: z.string().trim().max(100), designation: z.string().trim().max(100),
    email: z.string().trim().max(120).refine((e) => !e || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e), 'Enter a valid grievance email'),
    phone: z.string().trim().max(20), address: z.string().trim().max(300),
  }).refine((g) => !PLACEHOLDER.test(Object.values(g).join(' ')), 'Enter the real Grievance Officer details, not placeholder text'),
  policiesApproved: z.boolean(), codPurchaseMilestone: z.enum(['order_confirmed', 'delivered']),
}).partial();

const CONTENT_SETTINGS = ['qr', 'promoMessage'];

export async function saveSettings(ctx: ServiceContext, actor: Actor, raw: unknown) {
  const parsed = settingsSchema.safeParse(raw);
  if (!parsed.success) fail('invalid-argument', firstError(parsed.error));
  const patch = parsed.data;
  // Content managers may edit merchandising copy (promo message, QR card); everything else needs settings:write.
  const contentOnly = Object.keys(patch).every((k) => CONTENT_SETTINGS.includes(k));
  requirePermission(actor, contentOnly ? 'content:write' : 'settings:write');
  const current = await loadSettings(ctx.db);
  const next: StoreSettings = mergeSettings({ ...current, ...patch } as StoreSettings);
  await ctx.db.set('settings', 'store', next as unknown as Record<string, unknown>);
  await audit(ctx, actor, 'settings.update', 'store', { fields: Object.keys(patch) });
  return next;
}

/* ---------------- Reviews ---------------- */

export async function listReviews(ctx: ServiceContext, actor: Actor) {
  requirePermission(actor, 'content:write');
  return ctx.db.query<Review>('reviews', { orderBy: [['createdAt', 'desc']], limit: 300 });
}

export async function moderateReview(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'content:write');
  const p = z.object({ id: idSchema, status: z.enum(['approved', 'rejected']) }).parse(raw);
  const r = await ctx.db.get<Review>('reviews', p.id);
  if (!r) fail('not-found', 'Review not found.');
  await ctx.db.update('reviews', p.id, { status: p.status });
  await projectProductById(ctx, r.productId);
  await audit(ctx, actor, `review.${p.status}`, p.id);
  return { ok: true };
}

/* ---------------- Dashboard ---------------- */

export async function dashboard(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'dashboard:read');
  const now = ctx.now();
  const { from, to } = z.object({ from: z.number().int().default(startOfBusinessDay(now) - 29 * 86_400_000), to: z.number().int().default(now) }).parse(raw ?? {});
  const orders = await ctx.db.query<StoredOrder>('orders', { where: [['createdAt', '>=', from], ['createdAt', '<=', to]], orderBy: [['createdAt', 'asc']], limit: 5000 });
  const real = orders.filter((o) => o.orderStatus !== 'pending_payment' && o.orderStatus !== 'expired');
  const nonCancelled = real.filter((o) => o.orderStatus !== 'cancelled');
  const sum = (list: StoredOrder[], f: (o: StoredOrder) => number) => list.reduce((a, o) => a + f(o), 0);
  const gross = sum(nonCancelled, (o) => o.totalPaise);
  const collected = sum(real.filter((o) => ['paid', 'cod_collected', 'partially_refunded', 'refunded', 'refund_pending'].includes(o.paymentStatus)), (o) => o.totalPaise);
  const refunds = sum(real, (o) => o.refundedPaise ?? 0);
  const byStatus = (s: string) => real.filter((o) => o.orderStatus === s).length;
  const methods: Record<PaymentMethod, { count: number; paise: number }> = { razorpay: { count: 0, paise: 0 }, cod: { count: 0, paise: 0 } };
  for (const o of nonCancelled) {
    methods[o.paymentMethod].count += 1;
    methods[o.paymentMethod].paise += o.totalPaise;
  }
  const productSales = new Map<string, { name: string; units: number; paise: number }>();
  for (const o of nonCancelled) for (const l of o.lines) {
    const cur = productSales.get(l.productId) ?? { name: l.name, units: 0, paise: 0 };
    cur.units += l.quantity;
    cur.paise += l.lineTotalPaise - l.discountPaise;
    productSales.set(l.productId, cur);
  }
  const daily = new Map<string, { orders: number; paise: number }>();
  for (const o of nonCancelled) {
    const d = businessDate(o.createdAt);
    const cur = daily.get(d) ?? { orders: 0, paise: 0 };
    cur.orders += 1;
    cur.paise += o.totalPaise;
    daily.set(d, cur);
  }
  const variants = await ctx.db.query<ProductVariant>('productVariants', { limit: 5000 });
  const products = await ctx.db.query<Product>('products', { limit: 1000 });
  const names = new Map(products.map((p) => [p.id, p.name]));
  const lowStock = variants
    .map((v) => ({ id: v.id, sku: v.sku, productName: names.get(v.productId) ?? v.productId, sellable: v.availableStock - v.reservedStock, threshold: v.lowStockThreshold, status: v.status }))
    .filter((v) => v.status === 'active' && v.sellable <= v.threshold)
    .sort((a, b) => a.sellable - b.sellable)
    .slice(0, 20);
  const returns = await ctx.db.query<ReturnRequest>('returns', { where: [['createdAt', '>=', from]], limit: 1000 });
  const returnsOrders: Order[] = [];
  void returnsOrders;
  return {
    range: { from, to, fromDate: businessDate(from), toDate: businessDate(to), timezone: 'Asia/Kolkata' },
    grossSalesPaise: gross,
    collectedPaise: collected,
    refundsPaise: refunds,
    netSalesPaise: gross - refunds,
    totalOrders: real.length,
    pendingOrders: byStatus('placed') + byStatus('confirmed'),
    processingOrders: byStatus('processing'),
    shippedOrders: byStatus('shipped'),
    deliveredOrders: byStatus('delivered'),
    cancelledOrders: byStatus('cancelled'),
    returnRequests: returns.length,
    rtoOrders: real.filter((o) => o.fulfilmentStatus === 'rto_initiated' || o.fulfilmentStatus === 'rto_delivered').length,
    averageOrderValuePaise: nonCancelled.length ? Math.round(gross / nonCancelled.length) : 0,
    paymentMethods: methods,
    bestsellers: [...productSales.entries()].map(([id, v]) => ({ id, ...v })).sort((a, b) => b.units - a.units).slice(0, 10),
    daily: [...daily.entries()].map(([date, v]) => ({ date, ...v })),
    lowStock,
    devData: orders.some((o) => o.devData),
  };
}

/* ---------------- Team & audit ---------------- */

export async function listTeam(ctx: ServiceContext, actor: Actor) {
  requirePermission(actor, 'team:write');
  return ctx.db.query<{ uid: string; email: string; role: string; updatedAt: number; updatedBy: string }>('admins', { orderBy: [['email', 'asc']], limit: 200 });
}

export async function setRole(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'team:write');
  const p = z.object({ email: emailSchema, role: z.string().nullable() }).parse(raw);
  if (p.role !== null && !isAdminRole(p.role)) fail('invalid-argument', 'Unknown role.');
  if (!ctx.findUserByEmail || !ctx.setRoleClaim) fail('failed-precondition', 'Role management is unavailable in this environment.');
  const user = await ctx.findUserByEmail(p.email);
  if (!user) fail('not-found', 'No account with that email. Ask them to create an account first.');
  if (!user.emailVerified) fail('failed-precondition', 'That account has not verified its email address yet.');
  if (user.uid === actor.uid && p.role !== 'super_admin') fail('failed-precondition', 'You cannot remove your own Super Admin access.');
  await ctx.setRoleClaim(user.uid, p.role as Parameters<NonNullable<ServiceContext['setRoleClaim']>>[1]);
  if (p.role) await ctx.db.set('admins', user.uid, { uid: user.uid, email: p.email, role: p.role, updatedAt: ctx.now(), updatedBy: actor.email });
  else await ctx.db.delete('admins', user.uid);
  await audit(ctx, actor, 'team.role', user.uid, { email: p.email, role: p.role });
  return { ok: true };
}

export async function auditLog(ctx: ServiceContext, actor: Actor) {
  requirePermission(actor, 'audit:read');
  return ctx.db.query<Record<string, unknown>>('auditLogs', { orderBy: [['at', 'desc']], limit: 200 });
}

export async function exportProducts(ctx: ServiceContext, actor: Actor): Promise<string[][]> {
  requirePermission(actor, 'products:read');
  const products = await ctx.db.query<Product>('products', { limit: 1000 });
  const variants = await ctx.db.query<ProductVariant>('productVariants', { limit: 5000 });
  const rows: string[][] = [['product_id', 'name', 'slug', 'status', 'category', 'occasions', 'sku', 'colour', 'colour_hex', 'size', 'selling_price_inr', 'mrp_inr', 'available_stock', 'image_url', 'description']];
  for (const p of products) for (const v of variants.filter((x) => x.productId === p.id)) {
    rows.push([p.id, p.name, p.slug, p.status, p.categoryId, p.occasions.join('|'), v.sku, v.colour, v.colourHex, v.size, (v.sellingPricePaise / 100).toFixed(2), (v.mrpPaise / 100).toFixed(2), String(v.availableStock), p.media[0]?.url ?? '', p.description]);
  }
  return rows;
}

const importRow = z.object({
  product_id: z.string().regex(/^[a-z0-9-]{2,80}$/), name: z.string().min(2).max(120), slug: z.string().regex(/^[a-z0-9-]{2,80}$/), category: z.string().min(2).max(60),
  occasions: z.string().max(200).default(''), sku: z.string().regex(/^[A-Za-z0-9-]{3,40}$/), colour: z.string().min(1).max(40), colour_hex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  size: z.string().min(1).max(10), selling_price_inr: z.string().regex(/^\d+(\.\d{1,2})?$/), mrp_inr: z.string().regex(/^\d+(\.\d{1,2})?$/), image_url: z.string().max(500).default(''), description: z.string().max(4000).default(''),
});

/** Imports products/variants from parsed CSV rows. New products are created as drafts; stock is not imported (use adjustments). */
export async function importProducts(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'products:write');
  const rows = z.array(z.record(z.string(), z.string())).max(2000).parse(raw);
  const errors: { row: number; message: string }[] = [];
  let created = 0;
  let updated = 0;
  const now = ctx.now();
  const touched = new Set<string>();
  for (const [i, r] of rows.entries()) {
    const p = importRow.safeParse(r);
    if (!p.success) {
      errors.push({ row: i + 2, message: firstError(p.error) });
      continue;
    }
    const d = p.data;
    const price = Math.round(Number(d.selling_price_inr) * 100);
    const mrp = Math.round(Number(d.mrp_inr) * 100);
    if (mrp < price) {
      errors.push({ row: i + 2, message: 'MRP lower than selling price' });
      continue;
    }
    const existing = await ctx.db.get<Product>('products', d.product_id);
    if (!existing && !touched.has(d.product_id)) {
      const product: Partial<Product> = {
        id: d.product_id, name: d.name, slug: d.slug, description: d.description, shortDescription: d.description.slice(0, 140), categoryId: d.category, collectionIds: [],
        occasions: d.occasions ? d.occasions.split('|').filter(Boolean) : [], brand: 'Sassy Chic', sellingPricePaise: price, mrpPaise: mrp, fabric: '', careInstructions: '', fit: '',
        modelInformation: '', sizeGuideId: 'apparel', specifications: [], media: d.image_url ? [{ url: d.image_url, alt: d.name }] : [], labels: [], seoTitle: d.name.slice(0, 70),
        seoDescription: d.description.slice(0, 160), status: 'draft', featuredRank: 1000, salesCount: 0, publishedAt: null, createdAt: now, updatedAt: now,
      };
      await ctx.db.set('products', d.product_id, product as Record<string, unknown>);
      created++;
    } else if (existing && !touched.has(d.product_id)) {
      await ctx.db.update('products', d.product_id, { name: d.name, description: d.description || existing.description, updatedAt: now });
      updated++;
    }
    touched.add(d.product_id);
    const vid = d.sku.toLowerCase();
    const v = await ctx.db.get<ProductVariant>('productVariants', vid);
    await ctx.db.set('productVariants', vid, {
      ...(v ?? { availableStock: 0, reservedStock: 0, lowStockThreshold: 3, media: [], weightGrams: 400, dimensionsCm: { l: 30, w: 25, h: 3 }, createdAt: now }),
      id: vid, productId: d.product_id, sku: d.sku.toUpperCase(), colour: d.colour, colourHex: d.colour_hex, size: d.size.toUpperCase(), sellingPricePaise: price, mrpPaise: mrp,
      status: v?.status ?? 'active', updatedAt: now,
    });
  }
  for (const id of touched) await projectProductById(ctx, id);
  await audit(ctx, actor, 'products.import', 'products', { created, updated, errors: errors.length });
  return { created, updated, errors };
}

/* ---------------- Site copy (footer description, newsletter) ---------------- */

export async function saveSiteCopy(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'content:write');
  const c = z.object({
    footerDescription: z.array(z.string().trim().max(120)).min(1).max(3),
    newsletter: z.object({ eyebrow: z.string().max(40), title: z.string().trim().min(2).max(80), subtitle: z.string().max(160), ctaLabel: z.string().trim().min(2).max(30), ctaOptions: z.array(z.string().max(30)).max(4) }),
  }).parse(raw);
  await ctx.db.set('settings', 'siteCopy', c);
  await audit(ctx, actor, 'content.siteCopy', 'siteCopy');
  return { ok: true };
}

/* ---------------- Videos & collaborations ---------------- */

const httpsOrPath = (max: number) => z.string().max(max).refine((u) => !u || u.startsWith('/') || u.startsWith('https://') || u.startsWith('http://127.0.0.1') || u.startsWith('http://localhost') || /^data:image\//.test(u), 'Use an https:// or /path URL');
const videoInput = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/).optional(),
  title: z.string().trim().min(2).max(100), creatorName: z.string().trim().max(60), description: z.string().max(400),
  videoType: z.enum(['upload', 'youtube', 'instagram']),
  videoUrl: httpsOrPath(1000).refine((u) => !u || /\.(mp4|webm)(\?|$)/i.test(u) || u.includes('firebasestorage') || u.includes('storage.googleapis.com'), 'Uploaded videos must be MP4 or WebM'),
  externalVideoUrl: z.string().max(500).refine((u) => !u || /^https:\/\/(www\.)?(youtube\.com|youtu\.be|instagram\.com)\//.test(u), 'Use a youtube.com, youtu.be or instagram.com link'),
  thumbnailUrl: httpsOrPath(1_600_000), captionsUrl: httpsOrPath(1000).refine((u) => !u || /\.vtt(\?|$)/i.test(u) || u.includes('firebasestorage'), 'Captions must be a .vtt file'),
  productId: z.string().max(80), collectionId: z.string().max(60), ctaLabel: z.string().max(40), ctaUrl: z.string().max(300).refine((h) => !h || h.startsWith('/') || h.startsWith('https://'), 'Links must start with / or https://'),
  displayOrder: z.number().int().min(0).max(10000), isPublished: z.boolean(),
}).refine((v) => !v.isPublished || (v.videoType === 'upload' ? !!v.videoUrl : !!v.externalVideoUrl), { message: 'Add the video file or link before publishing.', path: ['isPublished'] })
  .refine((v) => !v.isPublished || !!v.thumbnailUrl, { message: 'Add a thumbnail before publishing.', path: ['thumbnailUrl'] });

export async function listVideos(ctx: ServiceContext, actor: Actor) {
  requirePermission(actor, 'content:write');
  return ctx.db.query<VideoCollaboration>('videoCollaborations', { orderBy: [['displayOrder', 'asc']], limit: 200 });
}

export async function saveVideo(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'content:write');
  const p = videoInput.safeParse(raw);
  if (!p.success) fail('invalid-argument', firstError(p.error));
  const now = ctx.now();
  const id = p.data.id ?? ctx.newId().replace(/-/g, '').slice(0, 20);
  const existing = await ctx.db.get<VideoCollaboration>('videoCollaborations', id);
  const { id: _i, ...data } = p.data;
  void _i;
  await ctx.db.set('videoCollaborations', id, { ...data, id, archived: existing?.archived ?? false, createdAt: existing?.createdAt ?? now, updatedAt: now });
  await audit(ctx, actor, existing ? 'video.update' : 'video.create', id, { published: p.data.isPublished });
  return { id };
}

export async function reorderVideos(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'content:write');
  const ids = z.array(z.string().regex(/^[A-Za-z0-9_-]{1,64}$/)).max(200).parse(raw);
  await ctx.db.transaction(async (tx) => {
    const docs = await tx.getMany<VideoCollaboration>('videoCollaborations', ids);
    ids.forEach((id, i) => {
      if (docs[i]) tx.update('videoCollaborations', id, { displayOrder: i + 1, updatedAt: ctx.now() });
    });
  });
  await audit(ctx, actor, 'video.reorder', 'videoCollaborations', { count: ids.length });
  return { ok: true };
}

/** Archive hides a video everywhere but keeps the record; delete removes it permanently. */
export async function archiveVideo(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'content:write');
  const p = z.object({ id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/), mode: z.enum(['archive', 'restore', 'delete']) }).parse(raw);
  const v = await ctx.db.get<VideoCollaboration>('videoCollaborations', p.id);
  if (!v) fail('not-found', 'Video not found.');
  if (p.mode === 'delete') await ctx.db.delete('videoCollaborations', p.id);
  else await ctx.db.update('videoCollaborations', p.id, { archived: p.mode === 'archive', isPublished: p.mode === 'archive' ? false : v.isPublished, updatedAt: ctx.now() });
  await audit(ctx, actor, `video.${p.mode}`, p.id);
  return { ok: true };
}

/* ---------------- Blog ---------------- */

const blogInput = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/).optional(),
  slug: z.string().regex(/^[a-z0-9][a-z0-9-]{1,79}$/, 'Slug: lowercase letters, numbers and hyphens'),
  title: z.string().trim().min(3).max(140), excerpt: z.string().max(300), body: z.string().max(60_000),
  coverImage: mediaItem.nullable(), category: z.string().max(40), authorName: z.string().max(60),
  status: z.enum(['draft', 'published', 'archived']), publishedAt: z.number().int().nullable(),
  productIds: z.array(z.string().max(80)).max(12), collectionIds: z.array(z.string().max(60)).max(6),
  seoTitle: z.string().max(70), seoDescription: z.string().max(170),
});

export async function listPosts(ctx: ServiceContext, actor: Actor) {
  requirePermission(actor, 'content:write');
  return ctx.db.query<BlogPost>('blogPosts', { orderBy: [['updatedAt', 'desc']], limit: 300 });
}

export async function savePost(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'content:write');
  const p = blogInput.safeParse(raw);
  if (!p.success) fail('invalid-argument', firstError(p.error));
  const now = ctx.now();
  const id = p.data.id ?? p.data.slug;
  const clash = await ctx.db.query<BlogPost>('blogPosts', { where: [['slug', '==', p.data.slug]], limit: 2 });
  if (clash.some((c) => c.id !== id)) fail('already-exists', 'Another article already uses this URL slug.');
  const existing = await ctx.db.get<BlogPost>('blogPosts', id);
  const publishedAt = p.data.status === 'published' ? (p.data.publishedAt ?? existing?.publishedAt ?? now) : p.data.publishedAt;
  const { id: _i, ...data } = p.data;
  void _i;
  await ctx.db.set('blogPosts', id, { ...data, id, publishedAt, createdAt: existing?.createdAt ?? now, updatedAt: now });
  await audit(ctx, actor, existing ? 'blog.update' : 'blog.create', id, { status: p.data.status });
  return { id };
}

export async function deletePost(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'content:write');
  const { id } = z.object({ id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/) }).parse(raw);
  await ctx.db.delete('blogPosts', id);
  await audit(ctx, actor, 'blog.delete', id);
  return { ok: true };
}

export async function saveBlogCategories(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'content:write');
  const categories = z.array(z.string().trim().min(2).max(40)).min(1).max(20).parse(raw);
  await ctx.db.set('settings', 'blog', { categories: [...new Set(categories)] });
  await audit(ctx, actor, 'blog.categories', 'blog');
  return { ok: true };
}
