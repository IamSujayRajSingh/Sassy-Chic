/**
 * Client revision 2 — content migration for data already stored in Firestore.
 *
 * Safety rules:
 *  - A field is changed only if it still holds the PREVIOUS DEFAULT value. Anything an administrator
 *    has edited is reported as "skipped (customised)" and left untouched.
 *  - Nothing is deleted. Ids, URLs, products, prices and stock are never touched.
 *  - `planRevision2` only reads; `applyRevision2` writes the planned changes.
 */
import { ANNOUNCEMENTS, BLOG_CATEGORIES, FOOTER, HOMEPAGE, PAGES, SITE_COPY } from '../sample-data';
import type { Announcement, CampaignSlide, Collection, ContentPage, FooterLinkGroup, HomepageSection } from '../types';
import type { Db } from '../services/db';

export interface PlannedChange {
  path: string;
  description: string;
  action: 'update' | 'create' | 'skip';
  reason?: string;
  apply?: (db: Db) => Promise<void>;
}

const section = (id: string) => HOMEPAGE.find((s) => s.id === id) as HomepageSection;
const panel = (sectionId: string, panelId: string) => (section(sectionId).panels ?? section(sectionId).slides ?? []).find((p) => p.id === panelId) as CampaignSlide;

type SectionPatch = { id: string; when: Partial<HomepageSection>; set: Partial<HomepageSection>; label: string };
const SECTION_PATCHES: SectionPatch[] = [
  { id: 'categories', when: { title: 'Shop by category' }, set: { title: 'The Collections', ctaLabel: 'Shop the Edit', ctaHref: '/collections/all' }, label: 'Shop by category → The Collections' },
  { id: 'new-arrivals', when: { title: 'New arrivals' }, set: { title: 'New In', subtitle: '', ctaLabel: 'Shop the Edit' }, label: 'New arrivals → New In' },
  { id: 'occasions', when: { title: 'Dress for every plan' }, set: { title: 'A look for every plan.', ctaLabel: 'Shop the Edit' }, label: 'Dress for every plan → A look for every plan.' },
  { id: 'selected', when: { title: 'Selected for you' }, set: { title: 'Our Edit, For You', subtitle: '', ctaLabel: 'Shop the Edit' }, label: 'Selected for you → Our Edit, For You' },
  { id: 'bestsellers', when: { title: 'Bestsellers' }, set: { title: 'Cult Favourites', subtitle: '', ctaLabel: 'Shop the Edit' }, label: 'Bestsellers → Cult Favourites' },
  { id: 'editorial-grid', when: { title: 'Dress the moment' }, set: { title: 'The Lookbook', ctaLabel: 'Shop the Edit', ctaHref: '/collections/all' }, label: 'Dress the moment → The Lookbook' },
  { id: 'new-season', when: { title: 'New this season' }, set: { title: 'Refined Essentials', subtitle: 'Considered silhouettes, made to be worn your way.' }, label: 'Seasonal section heading' },
];

type PanelPatch = { sectionId: string; panelId: string; field: 'slides' | 'panels'; whenTitle: string; set: Partial<CampaignSlide>; label: string };
const PANEL_PATCHES: PanelPatch[] = [
  { sectionId: 'hero', panelId: 'hero-1', field: 'slides', whenTitle: 'Sassy cuts. Chic always.', set: { eyebrow: panel('hero', 'hero-1').eyebrow, title: 'Command the Room', subtitle: 'For the woman who leads, not follows.', cta: { label: 'Explore', href: '/collections/the-new' }, copyOptions: panel('hero', 'hero-1').copyOptions }, label: 'Hero → Command the Room' },
  { sectionId: 'new-season', panelId: 'ns-1', field: 'panels', whenTitle: 'New this season', set: { eyebrow: 'Just dropped', title: 'Refined Essentials', subtitle: 'Considered silhouettes, made to be worn your way.', cta: { label: 'Discover', href: '/collections/the-new' } }, label: 'Seasonal banner → Refined Essentials' },
  { sectionId: 'split', panelId: 'split-2', field: 'panels', whenTitle: 'Classic fashion.', set: { subtitle: 'Cut to flatter. Made to last.' }, label: 'Classic fashion subline → Cut to flatter. Made to last.' },
  { sectionId: 'editorial-grid', panelId: 'eg-1', field: 'panels', whenTitle: 'Liquid satin, after dark.', set: { title: 'The Evening Slip', cta: { label: 'Discover', href: '/collections/party-wear' } }, label: 'Editorial 1 → The Evening Slip' },
  { sectionId: 'editorial-grid', panelId: 'eg-2', field: 'panels', whenTitle: 'Tailoring with a point of view.', set: { title: 'The Art of the Suit', cta: { label: 'Shop tailoring', href: '/collections/work-wear' } }, label: 'Editorial 2 → The Art of the Suit' },
  { sectionId: 'editorial-grid', panelId: 'eg-3', field: 'panels', whenTitle: 'Texture, all season.', set: { title: 'The Tweed Edit', cta: { label: 'Shop co-ords', href: '/collections/co-ord-sets' } }, label: 'Editorial 3 → The Tweed Edit' },
  { sectionId: 'seasonal', panelId: 'season-1', field: 'panels', whenTitle: 'Layer up. Stay sassy.', set: { hideText: true }, label: 'Winterwear campaign → image only (copy hidden)' },
];

const COLLECTION_RENAMES: Record<string, { from: string; to: string; shortName: string }> = {
  'work-wear': { from: 'Work Wear', to: 'The Office Edit', shortName: 'Desk' },
  'party-wear': { from: 'Party Wear', to: 'The Evening Edit', shortName: 'Dusk' },
  'casual-outings': { from: 'Casual Outings', to: 'The Everyday Edit', shortName: 'Weekend' },
  'vacation-edit': { from: 'Vacation Edit', to: 'The Resort Edit', shortName: 'Getaway' },
};

const OLD_ANNOUNCEMENTS = ['Free shipping on orders above ₹2,999', 'Extra 10% off with code SASSY10', '15-day easy exchanges'];
const OLD_STATEMENT = 'No rules. Just style. · Elevate. Express. Own. · Dress loud, live chic. · Sassy cuts. Chic always.';

export async function planRevision2(db: Db): Promise<PlannedChange[]> {
  const changes: PlannedChange[] = [];
  const sections = new Map((await db.query<HomepageSection>('homepageSections', {})).map((s) => [s.id, s]));
  if (!sections.size) return [{ path: 'homepageSections', description: 'No homepage content stored — defaults already apply', action: 'skip', reason: 'empty' }];

  for (const p of SECTION_PATCHES) {
    const cur = sections.get(p.id);
    if (!cur) continue;
    const matches = Object.entries(p.when).every(([k, v]) => (cur as unknown as Record<string, unknown>)[k] === v);
    // Already on the revision-2 heading (whether migrated or seeded fresh) — nothing to do.
    if (cur.title === p.set.title) continue;
    if (!matches) changes.push({ path: `homepageSections/${p.id}`, description: p.label, action: 'skip', reason: `customised (title is “${cur.title ?? ''}”)` });
    else changes.push({ path: `homepageSections/${p.id}`, description: p.label, action: 'update', apply: (d) => d.update('homepageSections', p.id, p.set as Record<string, unknown>) });
  }

  for (const p of PANEL_PATCHES) {
    const cur = sections.get(p.sectionId);
    const list = cur?.[p.field];
    const item = list?.find((x) => x.id === p.panelId);
    if (!cur || !list || !item) continue;
    const already = Object.entries(p.set).every(([k, v]) => JSON.stringify((item as unknown as Record<string, unknown>)[k]) === JSON.stringify(v));
    if (already) continue;
    if (item.title !== p.whenTitle) {
      changes.push({ path: `homepageSections/${p.sectionId}.${p.field}[${p.panelId}]`, description: p.label, action: 'skip', reason: `customised (title is “${item.title}”)` });
      continue;
    }
    changes.push({
      path: `homepageSections/${p.sectionId}.${p.field}[${p.panelId}]`, description: p.label, action: 'update',
      apply: async (d) => {
        const fresh = await d.get<HomepageSection>('homepageSections', p.sectionId);
        const next = (fresh?.[p.field] ?? []).map((x) => (x.id === p.panelId && x.title === p.whenTitle ? { ...x, ...p.set } : x));
        await d.update('homepageSections', p.sectionId, { [p.field]: next });
      },
    });
  }

  const statement = sections.get('statement');
  if (statement && !statement.messages) {
    if (statement.text === OLD_STATEMENT) changes.push({ path: 'homepageSections/statement.messages', description: 'Marquee → The New ✦ Free Delivery over {threshold} ✦ Easy Returns ✦ Considered Silhouettes', action: 'update', apply: (d) => d.update('homepageSections', 'statement', { messages: section('statement').messages }) });
    else changes.push({ path: 'homepageSections/statement', description: 'Marquee messages', action: 'skip', reason: 'customised marquee text' });
  }

  const maxOrder = Math.max(0, ...[...sections.values()].map((s) => s.sortOrder));
  for (const id of ['trust', 'videos']) {
    if (!sections.has(id)) {
      const def = section(id);
      changes.push({ path: `homepageSections/${id}`, description: `Add ${id === 'trust' ? 'trust section (disabled until claims are confirmed)' : 'video & collaboration section'}`, action: 'create', apply: (d) => d.set('homepageSections', id, { ...def, sortOrder: maxOrder + (id === 'trust' ? 1 : 2) } as unknown as Record<string, unknown>) });
    }
  }

  for (const [id, r] of Object.entries(COLLECTION_RENAMES)) {
    const c = await db.get<Collection>('collections', id);
    if (!c || c.name === r.to) continue;
    if (c.name !== r.from) changes.push({ path: `collections/${id}`, description: `${r.from} → ${r.to}`, action: 'skip', reason: `customised (name is “${c.name}”)` });
    else changes.push({ path: `collections/${id}`, description: `${r.from} → ${r.to} (short: ${r.shortName})`, action: 'update', apply: (d) => d.update('collections', id, { name: r.to, shortName: r.shortName }) });
  }

  const ann = await db.get<{ items: Announcement[] }>('settings', 'announcements');
  if (ann && JSON.stringify(ann.items.map((a) => a.text)) !== JSON.stringify(ANNOUNCEMENTS.map((a) => a.text))) {
    if (JSON.stringify(ann.items.map((a) => a.text)) === JSON.stringify(OLD_ANNOUNCEMENTS)) changes.push({ path: 'settings/announcements', description: 'Announcement bar → Complimentary shipping… ✦ Enjoy 10% off… ✦ Exchanges within…', action: 'update', apply: (d) => d.set('settings', 'announcements', { items: ANNOUNCEMENTS }) });
    else changes.push({ path: 'settings/announcements', description: 'Announcement bar', action: 'skip', reason: 'customised messages' });
  }

  const footer = await db.get<{ groups: FooterLinkGroup[] }>('settings', 'footer');
  if (footer && JSON.stringify(footer.groups.map((g) => g.title)) === JSON.stringify(['Shop', 'Help', 'Company'])) {
    changes.push({ path: 'settings/footer', description: 'Footer → Customer Service · Policies · Brand', action: 'update', apply: (d) => d.set('settings', 'footer', { groups: FOOTER }) });
  } else if (footer && footer.groups[0]?.title !== 'Customer Service') {
    changes.push({ path: 'settings/footer', description: 'Footer columns', action: 'skip', reason: 'customised footer' });
  }

  if (!(await db.get('settings', 'siteCopy'))) changes.push({ path: 'settings/siteCopy', description: 'Footer description + newsletter copy (The Season, First)', action: 'create', apply: (d) => d.set('settings', 'siteCopy', { ...SITE_COPY }) });
  if (!(await db.get('settings', 'blog'))) changes.push({ path: 'settings/blog', description: 'Blog categories', action: 'create', apply: (d) => d.set('settings', 'blog', { categories: BLOG_CATEGORIES }) });
  const fit = PAGES.find((p) => p.slug === 'find-your-fit') as ContentPage;
  if (!(await db.get('pages', 'find-your-fit'))) changes.push({ path: 'pages/find-your-fit', description: 'Find Your Fit page copy', action: 'create', apply: (d) => d.set('pages', 'find-your-fit', { ...fit, updatedAt: Date.now() } as unknown as Record<string, unknown>) });

  return changes;
}

export async function applyRevision2(db: Db, changes: PlannedChange[]): Promise<number> {
  let n = 0;
  for (const c of changes) {
    if (c.action === 'skip' || !c.apply) continue;
    await c.apply(db);
    n++;
  }
  return n;
}
