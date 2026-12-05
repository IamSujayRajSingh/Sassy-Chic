import { DEFAULT_SETTINGS } from '../settings';
import {
  ANNOUNCEMENTS, BLOG_CATEGORIES, CATEGORIES, COLLECTIONS, FOOTER, HOMEPAGE, SITE_COPY, PAGES, PAGE_DRAFTS, SAMPLE_COUPONS, SAMPLE_PRODUCTS, SAMPLE_VARIANTS, SELECTED_FOR_YOU, SIZE_GUIDES,
} from '../sample-data';
import { DEFAULT_SUPPORT } from '../support';
import type { Db } from './db';
import { reprojectAll } from './catalogue';
import type { ServiceContext } from './context';

/**
 * Writes the DEVELOPMENT dataset (16 prototype styles, taxonomy, homepage, provisional settings).
 * Callers must ensure the target is a local emulator or the in-browser preview — never production.
 */
export async function seedDevelopmentData(ctx: ServiceContext): Promise<{ products: number; variants: number }> {
  const db: Db = ctx.db;
  const meta = { devData: true };
  await db.set('settings', 'store', { ...DEFAULT_SETTINGS, ...meta });
  await db.set('settings', 'announcements', { items: ANNOUNCEMENTS });
  await db.set('settings', 'footer', { groups: FOOTER });
  await db.set('settings', 'siteCopy', { ...SITE_COPY });
  await db.set('settings', 'blog', { categories: BLOG_CATEGORIES });
  await db.set('settings', 'support', { ...DEFAULT_SUPPORT });
  for (const c of CATEGORIES) await db.set('categories', c.id, { ...c });
  for (const c of COLLECTIONS) await db.set('collections', c.id, { ...c });
  for (const s of HOMEPAGE) await db.set('homepageSections', s.id, { ...s });
  for (const p of PAGES) await db.set('pages', p.slug, { ...p });
  for (const p of PAGE_DRAFTS) await db.set('pageDrafts', p.slug, { ...p, savedBy: 'seed' });
  for (const g of SIZE_GUIDES) await db.set('sizeGuides', g.id, { ...g });
  for (const c of SAMPLE_COUPONS) await db.set('coupons', c.code, { ...c });
  for (const p of SAMPLE_PRODUCTS) await db.set('products', p.id, { ...p });
  for (const v of SAMPLE_VARIANTS) await db.set('productVariants', v.id, { ...v });
  for (const [i, productId] of SELECTED_FOR_YOU.entries()) await db.set('collectionProducts', `selected-for-you_${productId}`, { collectionId: 'selected-for-you', productId, position: i + 1 });
  await reprojectAll(ctx);
  return { products: SAMPLE_PRODUCTS.length, variants: SAMPLE_VARIANTS.length };
}
