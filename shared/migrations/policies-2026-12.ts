/**
 * Policy pages & production clean-up (client policies dated 1 December 2026) for data already in Firestore.
 *
 * Safety rules (same as revisions 2 and 3):
 *  - A value is changed only while it still holds the PREVIOUS DEFAULT. Anything the team edited is reported
 *    as SKIP so a person can decide. Nothing is deleted; ids, products, SKUs, prices, stock, coupons, shipping
 *    fees, the free-shipping threshold and COD settings are never touched.
 *  - Before writing, every affected document is copied to `migrations/policies-2026-12`, so
 *    `rollbackPolicies202612` restores it exactly (documents the migration created are removed again).
 *  - The Privacy Policy is created as an unpublished DRAFT only. It needs the client's approval.
 */
import { DEFAULT_SETTINGS } from '../settings';
import { canonicalPolicyHref } from '../policy';
import { POLICY_PAGES, PRIVACY_POLICY_DRAFT } from '../policy-content';
import { FOOTER, HOMEPAGE, PAGES } from '../sample-data';
import type { Announcement, ContentPage, FooterLinkGroup, HomepageSection, StoreSettings } from '../types';
import type { Db } from '../services/db';
import type { MigrationBackup, PlannedChange } from './revision-3';

const ID = 'policies-2026-12';

/** Defaults that this migration replaces (provisional values shown before the client's policies). */
const PREVIOUS = { exchangeDays: 15, returnDays: 15, metroDeliveryText: '2–4 business days', otherDeliveryText: '4–7 business days' };
const OLD_CONTACT_LINE = 'Our customer care details will appear here once confirmed by the brand.';
const OLD_FAQ_DELIVERY = 'Delivery times depend on your PIN code. Check your PIN code on any product page for an estimate where available.';
const OLD_FAQ_EXCHANGE = 'Yes — see our [returns and exchanges policy](/policies/returns) for the current window and conditions.';
const OLD_CAREERS_LINE = /\n\n\*Placeholder introduction[^*]*\*/;

export async function planPolicies202612(db: Db, now = Date.now()): Promise<PlannedChange[]> {
  const changes: PlannedChange[] = [];

  // 1. Store settings: 7-day windows, delivery estimates, processing time, versioned return rules.
  const stored = await db.get<Partial<StoreSettings>>('settings', 'store');
  if (stored) {
    const patch: Partial<StoreSettings> = {};
    const notes: string[] = [];
    const skipped: string[] = [];
    const swap = <K extends keyof typeof PREVIOUS>(k: K) => {
      const cur = stored[k];
      if (cur === undefined || cur === PREVIOUS[k]) {
        (patch as Record<string, unknown>)[k] = DEFAULT_SETTINGS[k];
        notes.push(`${k} → ${DEFAULT_SETTINGS[k]}`);
      } else if (cur !== DEFAULT_SETTINGS[k]) skipped.push(`${k} is “${String(cur)}”`);
    };
    swap('exchangeDays');
    swap('returnDays');
    swap('metroDeliveryText');
    swap('otherDeliveryText');
    if (!stored.processingTimeText) { patch.processingTimeText = DEFAULT_SETTINGS.processingTimeText; notes.push(`processingTimeText → ${DEFAULT_SETTINGS.processingTimeText}`); }
    if (!stored.returnPolicyVersion) { patch.returnPolicyVersion = DEFAULT_SETTINGS.returnPolicyVersion; notes.push(`returnPolicyVersion → ${DEFAULT_SETTINGS.returnPolicyVersion}`); }
    if (stored.changeOfMindRefunds === undefined) { patch.changeOfMindRefunds = false; notes.push('changeOfMindRefunds → false (handled as exchanges)'); }
    if (!stored.grievanceOfficer) { patch.grievanceOfficer = DEFAULT_SETTINGS.grievanceOfficer; notes.push('grievanceOfficer fields added (empty until the client confirms them)'); }
    if (!stored.contact?.email) { patch.contact = { ...DEFAULT_SETTINGS.contact, ...(stored.contact ?? {}), email: DEFAULT_SETTINGS.contact.email }; notes.push(`contact.email → ${DEFAULT_SETTINGS.contact.email} (named in the client's policies)`); }
    if (notes.length) changes.push({ path: 'settings/store', description: notes.join('; '), action: 'update', doc: { collection: 'settings', id: 'store' }, apply: (d) => d.update('settings', 'store', patch as Record<string, unknown>) });
    if (skipped.length) changes.push({ path: 'settings/store', description: 'Policy values not changed', action: 'skip', reason: `customised: ${skipped.join('; ')} — confirm against the 1 December 2026 policy in Admin → Settings` });
  } else {
    changes.push({ path: 'settings/store', description: 'No stored settings — new defaults (7-day windows) already apply', action: 'skip', reason: 'empty' });
  }

  // 2. Published brand/policy pages (created only if missing; never overwritten).
  for (const p of POLICY_PAGES) {
    if (await db.get('pages', p.slug)) { changes.push({ path: `pages/${p.slug}`, description: p.title, action: 'skip', reason: 'already exists' }); continue; }
    const page: ContentPage = { ...p, updatedAt: now };
    const revisionId = `${p.slug}_${ID}`;
    changes.push({ path: `pages/${p.slug}`, description: `${p.title} (client wording, published)`, action: 'create', doc: { collection: 'pages', id: p.slug }, apply: (d) => d.set('pages', p.slug, page as unknown as Record<string, unknown>) });
    changes.push({ path: `pageRevisions/${revisionId}`, description: `${p.title} — publication record`, action: 'create', doc: { collection: 'pageRevisions', id: revisionId }, apply: (d) => d.set('pageRevisions', revisionId, { id: revisionId, slug: p.slug, page, publishedAt: now, publishedBy: `migration:${ID}` }) });
  }

  // 3. Privacy Policy — DRAFT only.
  if (!(await db.get('pages', 'privacy-policy')) && !(await db.get('pageDrafts', 'privacy-policy'))) {
    changes.push({ path: 'pageDrafts/privacy-policy', description: 'Privacy Policy DRAFT (unpublished — needs legal review and approval)', action: 'create', doc: { collection: 'pageDrafts', id: 'privacy-policy' }, apply: (d) => d.set('pageDrafts', 'privacy-policy', { ...PRIVACY_POLICY_DRAFT, updatedAt: now, savedBy: `migration:${ID}` }) });
  }

  // 4. Announcement links → canonical policy routes.
  const ann = await db.get<{ items: Announcement[] }>('settings', 'announcements');
  if (ann?.items.some((a) => a.href && canonicalPolicyHref(a.href) !== a.href)) {
    const items = ann.items.map((a) => (a.href ? { ...a, href: canonicalPolicyHref(a.href) } : a));
    changes.push({ path: 'settings/announcements', description: 'Announcement links → /pages/shipping-and-returns-policy', action: 'update', doc: { collection: 'settings', id: 'announcements' }, apply: (d) => d.update('settings', 'announcements', { items }) });
  }

  // 5. Marquee "Easy Returns" (unrestricted-returns claim) → "Exchanges within {exchangeDays} days".
  const statement = await db.get<HomepageSection>('homepageSections', 'statement');
  const m3 = statement?.messages?.find((m) => m.id === 'm3');
  if (statement && m3 && m3.text === 'Easy Returns') {
    const next = HOMEPAGE.find((s) => s.id === 'statement')?.messages?.find((m) => m.id === 'm3');
    if (next) {
      const messages = statement.messages?.map((m) => (m.id === 'm3' ? { ...m, text: next.text, href: next.href, requires: next.requires } : m));
      changes.push({ path: 'homepageSections/statement', description: 'Marquee “Easy Returns” → “Exchanges within {exchangeDays} days”', action: 'update', doc: { collection: 'homepageSections', id: 'statement' }, apply: (d) => d.update('homepageSections', 'statement', { messages }) });
    }
  }

  // 6. Footer: the previous default Policies/Brand links → canonical pages (custom labels are kept).
  const footer = await db.get<{ groups: FooterLinkGroup[] }>('settings', 'footer');
  if (footer?.groups.some((g) => g.links.some((l) => canonicalPolicyHref(l.href) !== l.href))) {
    const nextPolicies = FOOTER.find((g) => g.title === 'Policies');
    const groups = footer.groups.map((g) => {
      const oldDefault = g.title === 'Policies' && g.links.map((l) => l.href).join(',') === '/policies/privacy,/policies/terms,/policies/shipping,/policies/returns,#cookie-preferences';
      if (oldDefault && nextPolicies) return nextPolicies;
      return { ...g, links: g.links.map((l) => ({ ...l, href: canonicalPolicyHref(l.href) })) };
    });
    changes.push({ path: 'settings/footer', description: 'Footer policy/About links → /pages/… routes', action: 'update', doc: { collection: 'settings', id: 'footer' }, apply: (d) => d.update('settings', 'footer', { groups }) });
  }

  // 7. Contact & FAQ copy: replace the development sentence and the old FAQ answers if unchanged.
  const contact = await db.get<ContentPage>('pages', 'contact');
  const contactDefault = PAGES.find((p) => p.slug === 'contact');
  if (contact && contactDefault) {
    let body = contact.body;
    const def = contactDefault.body;
    const pick = (marker: string) => def.slice(def.indexOf(marker)).split('\n\n### ')[0] ?? '';
    if (body.includes(OLD_CONTACT_LINE)) body = body.replace(OLD_CONTACT_LINE, def.split('\n\n')[1] ?? '');
    if (body.includes(OLD_FAQ_DELIVERY)) body = body.replace(OLD_FAQ_DELIVERY, pick('Orders are generally processed'));
    if (body.includes(OLD_FAQ_EXCHANGE)) body = body.replace(`### Can I exchange for a different size?\n\n${OLD_FAQ_EXCHANGE}`, `### Can I exchange for a different size?\n\n${pick('Yes. Exchange requests')}\n\n### What if my item arrives damaged, defective or incorrect?\n\n${pick('Please contact us as soon as possible')}`);
    if (body !== contact.body) changes.push({ path: 'pages/contact', description: 'Contact & FAQs: remove development note; 7-day exchange and delivery answers', action: 'update', doc: { collection: 'pages', id: 'contact' }, apply: (d) => d.update('pages', 'contact', { body, updatedAt: now }) });
  }

  // 8. Careers: remove the placeholder introduction line.
  const careers = await db.get<ContentPage>('pages', 'careers');
  if (careers && OLD_CAREERS_LINE.test(careers.body)) {
    const body = careers.body.replace(OLD_CAREERS_LINE, '');
    changes.push({ path: 'pages/careers', description: 'Careers: remove placeholder introduction line', action: 'update', doc: { collection: 'pages', id: 'careers' }, apply: (d) => d.update('pages', 'careers', { body, updatedAt: now }) });
  }

  return changes;
}

export async function applyPolicies202612(db: Db, changes: PlannedChange[], now = Date.now()): Promise<number> {
  const todo = changes.filter((c) => c.action !== 'skip' && c.apply);
  if (!todo.length) return 0;
  const previous = await db.get<MigrationBackup>('migrations', ID);
  if (previous && !previous.rolledBackAt) throw new Error('This migration was already applied. Roll it back first (--rollback) before applying again.');
  const docs: MigrationBackup['docs'] = [];
  for (const c of todo) {
    if (!c.doc || docs.some((d) => d.collection === c.doc?.collection && d.id === c.doc?.id)) continue;
    docs.push({ ...c.doc, before: await db.get<Record<string, unknown>>(c.doc.collection, c.doc.id) });
  }
  await db.set('migrations', ID, { id: ID, appliedAt: now, docs } as unknown as Record<string, unknown>);
  for (const c of todo) await c.apply?.(db);
  return todo.length;
}

export async function rollbackPolicies202612(db: Db, now = Date.now()): Promise<number> {
  const backup = await db.get<MigrationBackup>('migrations', ID);
  if (!backup || backup.rolledBackAt) return 0;
  for (const d of backup.docs) {
    if (d.before) await db.set(d.collection, d.id, d.before);
    else await db.delete(d.collection, d.id);
  }
  await db.update('migrations', ID, { rolledBackAt: now });
  return backup.docs.length;
}
