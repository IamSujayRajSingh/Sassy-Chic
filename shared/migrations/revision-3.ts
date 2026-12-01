/**
 * Client revision 3 — content migration for data already stored in Firestore.
 *
 * Safety rules (same as revision 2):
 *  - A field is changed only if it still holds the PREVIOUS (revision 2) DEFAULT. Edited content is skipped.
 *  - Nothing is deleted. Ids, URLs, products, SKUs, prices, stock, videos and collections are never touched.
 *  - Before writing, the previous value of every changed document is saved to `migrations/revision-3`
 *    so `rollbackRevision3` can restore it exactly (documents the migration created are removed again).
 *  - New product/collection fields (motion video, hover image, related products, editorial grid) are
 *    optional, so existing records keep working without any data change.
 */
import { HOMEPAGE, PAGES } from '../sample-data';
import { DEFAULT_SUPPORT } from '../support';
import type { ContentPage, HomepageSection } from '../types';
import type { Db } from '../services/db';

export interface PlannedChange {
  path: string;
  description: string;
  action: 'update' | 'create' | 'skip';
  reason?: string;
  /** collection/id whose previous state is backed up before applying. */
  doc?: { collection: string; id: string };
  apply?: (db: Db) => Promise<void>;
}

export interface MigrationBackup {
  id: 'revision-3';
  appliedAt: number;
  /** Previous document contents (null = the migration created it). */
  docs: { collection: string; id: string; before: Record<string, unknown> | null }[];
  rolledBackAt?: number;
}

const section = (id: string) => HOMEPAGE.find((s) => s.id === id) as HomepageSection;

/** Revision 2 defaults that revision 3 replaces. */
const R2_VIDEOS = { eyebrow: 'The Sassy community', title: 'Chic in Real Life', subtitle: 'Real women. Real style. Worn your way.' };
const R2_TRUST = { title: 'Why Sassy Chic', subtitle: 'Considered design. Confident style. Everyday versatility.' };

export async function planRevision3(db: Db): Promise<PlannedChange[]> {
  const changes: PlannedChange[] = [];
  const sections = new Map((await db.query<HomepageSection>('homepageSections', {})).map((s) => [s.id, s]));

  if (sections.size) {
    // 1. Collaboration section copy (client's exact wording). Videos, order and product links are untouched.
    const videos = sections.get('videos');
    const nextVideos = section('videos');
    if (videos && videos.title !== nextVideos.title) {
      const isDefault = videos.title === R2_VIDEOS.title && (videos.eyebrow ?? '') === R2_VIDEOS.eyebrow && (videos.subtitle ?? '') === R2_VIDEOS.subtitle;
      if (!isDefault) changes.push({ path: 'homepageSections/videos', description: 'Collaboration copy → THE FEATURE · In Her Words', action: 'skip', reason: `customised (title is “${videos.title ?? ''}”)` });
      else changes.push({
        path: 'homepageSections/videos', description: 'Collaboration copy → THE FEATURE · In Her Words · Creators and collaborators, styled with Sassy Chic.', action: 'update',
        doc: { collection: 'homepageSections', id: 'videos' },
        apply: (d) => d.update('homepageSections', 'videos', { eyebrow: nextVideos.eyebrow, title: nextVideos.title, subtitle: nextVideos.subtitle }),
      });
    }

    // 2. Trust section → "Why People Choose Sassy Chic" with three pillars, shown directly above the collaboration section.
    const trust = sections.get('trust');
    const nextTrust = section('trust');
    if (trust && trust.title !== nextTrust.title) {
      if (trust.title !== R2_TRUST.title || (trust.subtitle ?? '') !== R2_TRUST.subtitle) {
        changes.push({ path: 'homepageSections/trust', description: 'Trust section → Why People Choose Sassy Chic', action: 'skip', reason: `customised (title is “${trust.title ?? ''}”)` });
      } else {
        const order = videos ? Math.max(0, videos.sortOrder - 1) : trust.sortOrder;
        changes.push({
          path: 'homepageSections/trust', description: 'Trust section → Why People Choose Sassy Chic (3 pillars, enabled, above the collaboration section)', action: 'update',
          doc: { collection: 'homepageSections', id: 'trust' },
          apply: (d) => d.update('homepageSections', 'trust', { title: nextTrust.title, subtitle: nextTrust.subtitle, messages: nextTrust.messages, enabled: true, ...(videos && trust.sortOrder !== order && ![...sections.values()].some((s) => s.id !== 'trust' && s.sortOrder === order) ? { sortOrder: order } : {}) }),
        });
      }
    }
  } else {
    changes.push({ path: 'homepageSections', description: 'No homepage content stored — revision 3 defaults already apply', action: 'skip', reason: 'empty' });
  }

  // 3. Careers page (More menu → /careers). Created only if missing; never overwritten.
  if (!(await db.get('pages', 'careers'))) {
    const careers = PAGES.find((p) => p.slug === 'careers') as ContentPage;
    changes.push({ path: 'pages/careers', description: 'Careers page (no vacancies listed)', action: 'create', doc: { collection: 'pages', id: 'careers' }, apply: (d) => d.set('pages', 'careers', { ...careers, updatedAt: Date.now() } as unknown as Record<string, unknown>) });
  }

  // 4. Support assistant settings (Sassy Chic Concierge). Created only if missing.
  if (!(await db.get('settings', 'support'))) {
    changes.push({ path: 'settings/support', description: 'Support assistant (Sassy Chic Concierge) default settings', action: 'create', doc: { collection: 'settings', id: 'support' }, apply: (d) => d.set('settings', 'support', { ...DEFAULT_SUPPORT } as unknown as Record<string, unknown>) });
  }

  return changes;
}

/** Applies planned changes after backing up each affected document to `migrations/revision-3`. */
export async function applyRevision3(db: Db, changes: PlannedChange[], now = Date.now()): Promise<number> {
  const todo = changes.filter((c) => c.action !== 'skip' && c.apply);
  if (!todo.length) return 0;
  const previous = await db.get<MigrationBackup>('migrations', 'revision-3');
  if (previous && !previous.rolledBackAt) throw new Error('Revision 3 was already applied. Roll it back first (--rollback) before applying again.');
  const docs: MigrationBackup['docs'] = [];
  for (const c of todo) {
    if (!c.doc || docs.some((d) => d.collection === c.doc?.collection && d.id === c.doc?.id)) continue;
    docs.push({ ...c.doc, before: await db.get<Record<string, unknown>>(c.doc.collection, c.doc.id) });
  }
  await db.set('migrations', 'revision-3', { id: 'revision-3', appliedAt: now, docs } satisfies MigrationBackup as unknown as Record<string, unknown>);
  for (const c of todo) await c.apply?.(db);
  return todo.length;
}

/** Restores every document changed by `applyRevision3` to its saved state. */
export async function rollbackRevision3(db: Db, now = Date.now()): Promise<number> {
  const backup = await db.get<MigrationBackup>('migrations', 'revision-3');
  if (!backup || backup.rolledBackAt) return 0;
  for (const d of backup.docs) {
    if (d.before) await db.set(d.collection, d.id, d.before);
    else await db.delete(d.collection, d.id);
  }
  await db.update('migrations', 'revision-3', { rolledBackAt: now });
  return backup.docs.length;
}
