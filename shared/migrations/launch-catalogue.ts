/**
 * Launch catalogue: publishes the storefront's launch range (the 17 styles, taxonomy, homepage, pages and
 * store settings shown on the site today) into a live Firestore project, as approved by the store owner.
 *
 * Safety rules:
 *  - Only CREATES documents that do not exist yet. Existing documents (anything edited in Admin, real orders,
 *    customers) are never read for change, overwritten or deleted.
 *  - No coupons, no test accounts, no development flag (`devData`), no demo orders.
 *  - Every created document is recorded in `migrations/launch-catalogue`, so `rollbackLaunchCatalogue` can remove
 *    exactly those documents again.
 */
import { DEFAULT_SETTINGS } from '../settings';
import {
  ANNOUNCEMENTS, BLOG_CATEGORIES, CATEGORIES, COLLECTIONS, FOOTER, HOMEPAGE, PAGE_DRAFTS, PAGES, SAMPLE_PRODUCTS, SAMPLE_VARIANTS, SELECTED_FOR_YOU, SITE_COPY, SIZE_GUIDES,
} from '../sample-data';
import { DEFAULT_SUPPORT } from '../support';
import type { Db } from '../services/db';
import type { PlannedChange } from './revision-3';

export const LAUNCH_CATALOGUE_ID = 'launch-catalogue';

interface LaunchBackup {
  id: typeof LAUNCH_CATALOGUE_ID;
  appliedAt: number;
  created: { collection: string; id: string }[];
  rolledBackAt?: number;
}

type Doc = { collection: string; id: string; data: Record<string, unknown>; label: string };

function launchDocs(now: number): Doc[] {
  const docs: Doc[] = [];
  const add = (collection: string, id: string, data: object, label = '') => docs.push({ collection, id, data: { ...data } as Record<string, unknown>, label });
  add('settings', 'store', { ...DEFAULT_SETTINGS, devData: false }, 'Store settings (COD on, 7-day policy)');
  add('settings', 'announcements', { items: ANNOUNCEMENTS }, 'Announcement bar');
  add('settings', 'footer', { groups: FOOTER }, 'Footer links');
  add('settings', 'siteCopy', { ...SITE_COPY }, 'Site copy');
  add('settings', 'blog', { categories: BLOG_CATEGORIES }, 'Blog categories');
  add('settings', 'support', { ...DEFAULT_SUPPORT }, 'Support assistant');
  for (const c of CATEGORIES) add('categories', c.id, c, c.name);
  for (const c of COLLECTIONS) add('collections', c.id, c, c.name);
  for (const s of HOMEPAGE) add('homepageSections', s.id, s, `Homepage: ${s.id}`);
  for (const p of PAGES) add('pages', p.slug, { ...p, updatedAt: now }, p.title);
  for (const p of PAGE_DRAFTS) add('pageDrafts', p.slug, { ...p, updatedAt: now, savedBy: `migration:${LAUNCH_CATALOGUE_ID}` }, `${p.title} (draft, unpublished)`);
  for (const g of SIZE_GUIDES) add('sizeGuides', g.id, g, g.name);
  for (const p of SAMPLE_PRODUCTS) add('products', p.id, p, p.name);
  for (const v of SAMPLE_VARIANTS) add('productVariants', v.id, v, v.sku);
  for (const [i, productId] of SELECTED_FOR_YOU.entries()) add('collectionProducts', `selected-for-you_${productId}`, { collectionId: 'selected-for-you', productId, position: i + 1 }, 'Selected for You');
  return docs;
}

export async function planLaunchCatalogue(db: Db, now = Date.now()): Promise<PlannedChange[]> {
  const changes: PlannedChange[] = [];
  for (const d of launchDocs(now)) {
    const path = `${d.collection}/${d.id}`;
    if (await db.get(d.collection, d.id)) {
      changes.push({ path, description: d.label, action: 'skip', reason: 'already exists — left unchanged' });
      continue;
    }
    changes.push({ path, description: d.label, action: 'create', doc: { collection: d.collection, id: d.id }, apply: (x) => x.set(d.collection, d.id, d.data) });
  }
  return changes;
}

export async function applyLaunchCatalogue(db: Db, changes: PlannedChange[], now = Date.now()): Promise<number> {
  const todo = changes.filter((c) => c.action === 'create' && c.apply && c.doc);
  if (!todo.length) return 0;
  const previous = await db.get<LaunchBackup>('migrations', LAUNCH_CATALOGUE_ID);
  const created = [...(previous && !previous.rolledBackAt ? previous.created : []), ...todo.map((c) => c.doc as { collection: string; id: string })];
  await db.set('migrations', LAUNCH_CATALOGUE_ID, { id: LAUNCH_CATALOGUE_ID, appliedAt: now, created } as unknown as Record<string, unknown>);
  for (const c of todo) await c.apply?.(db);
  return todo.length;
}

/** Removes only the documents this migration created. Orders placed meanwhile are untouched. */
export async function rollbackLaunchCatalogue(db: Db, now = Date.now()): Promise<number> {
  const backup = await db.get<LaunchBackup>('migrations', LAUNCH_CATALOGUE_ID);
  if (!backup || backup.rolledBackAt) return 0;
  for (const d of backup.created) await db.delete(d.collection, d.id);
  await db.update('migrations', LAUNCH_CATALOGUE_ID, { rolledBackAt: now });
  return backup.created.length;
}
