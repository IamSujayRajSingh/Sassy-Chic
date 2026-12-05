import { describe, expect, it } from 'vitest';
import { activeCouponCodes, hasPlaceholder, NEWSLETTER_CONSENT, resolveMessages } from '../../shared/content-rules';
import { applyRevision2, planRevision2 } from '../../shared/migrations/revision-2';
import { publishedPosts, publishedPost, publishedVideos, siteContent } from '../../shared/services/catalogue';
import { subscribeNewsletter, unsubscribeNewsletter, type NewsletterSubscriber } from '../../shared/services/account';
import { saveVideo, savePost, saveSiteCopy, archiveVideo } from '../../shared/services/admin';
import { ServiceError } from '../../shared/services/context';
import { sortProducts } from '../../shared/catalogue';
import { DEFAULT_SETTINGS, publicSettings } from '../../shared/settings';
import { samplePublicProducts } from '../../shared/sample-data';
import { recommendSize } from '../../src/components/fit/FitFinder';
import type { BlogPost, Collection, HomepageSection, SizeGuide } from '../../shared/types';
import { createEnv, customerA, superAdmin, support } from './helpers';

const ctx = (over: Partial<typeof DEFAULT_SETTINGS> = {}, coupons: string[] = ['SASSY10']) => ({ settings: publicSettings({ ...DEFAULT_SETTINGS, ...over }), activeCoupons: new Set(coupons) });

describe('truthful promotional messages', () => {
  it('fills ₹ threshold and day counts from settings and never shows raw placeholders', () => {
    const out = resolveMessages([
      { text: 'Free Delivery over {freeShippingThreshold}', enabled: true, requires: ['freeShipping'] },
      { text: 'Exchanges within {exchangeDays} days', enabled: true, requires: ['exchanges'] },
      { text: 'Free over ₹X', enabled: true },
    ], ctx());
    expect(out.map((m) => m.text)).toEqual(['Free Delivery over ₹2,999', 'Exchanges within 7 days']);
    expect(hasPlaceholder('Free over ₹X')).toBe(true);
  });
  it('hides messages whose policy or coupon is not active', () => {
    const items = [
      { text: 'Free Delivery over {freeShippingThreshold}', enabled: true, requires: ['freeShipping' as const] },
      { text: 'Easy Returns', enabled: true, requires: ['returns' as const] },
      { text: 'Enjoy 10% off with code SASSY10', enabled: true, requires: ['coupon:SASSY10' as const] },
      { text: 'Considered Silhouettes', enabled: true },
    ];
    const out = resolveMessages(items, ctx({ freeShippingThresholdPaise: 0, returnDays: 0 }, []));
    expect(out.map((m) => m.text)).toEqual(['Considered Silhouettes']);
  });
  it('treats expired, inactive or exhausted coupons as inactive', () => {
    const base = { active: true, startsAt: null, endsAt: null, usageLimit: null, usedCount: 0 };
    const set = activeCouponCodes([{ code: 'A', ...base }, { code: 'B', ...base, endsAt: 10 }, { code: 'C', ...base, active: false }, { code: 'D', ...base, usageLimit: 1, usedCount: 1 }], 100);
    expect([...set]).toEqual(['A']);
  });
  it('site content applies the rules (announcement bar copy from revision 2)', async () => {
    const env = await createEnv();
    const content = await siteContent(env.ctx);
    expect(content.announcements.map((a) => a.text)).toEqual(['Complimentary shipping on orders above ₹2,999', 'Enjoy 10% off with code SASSY10', 'Exchanges within 7 days']);
    const marquee = content.homepage.find((s) => s.type === 'statement');
    expect(marquee?.messages?.map((m) => m.text)).toEqual(['The New', 'Free Delivery over ₹2,999', 'Exchanges within 7 days', 'Considered Silhouettes']);
    expect(content.copy.newsletter.title).toBe('The Season, First');
    // Revision 3 enables the trust section ("Why People Choose Sassy Chic") at the client's request.
    expect(content.homepage.find((s) => s.type === 'trust')?.messages?.map((m) => m.text)).toEqual(['Considered Design', 'Easy Exchanges', 'Customer Support']);
  });
});

describe('revision 2 migration (existing Firestore content)', () => {
  async function oldContentEnv() {
    const env = await createEnv();
    const sections = await env.db.query<HomepageSection>('homepageSections', {});
    const byId = new Map(sections.map((s) => [s.id, s]));
    const hero = byId.get('hero')!;
    await env.db.update('homepageSections', 'hero', { slides: hero.slides!.map((s) => ({ ...s, title: 'Sassy cuts. Chic always.', subtitle: 'Sharp tailoring…', copyOptions: undefined })) });
    await env.db.update('homepageSections', 'categories', { title: 'Shop by category', ctaLabel: null });
    await env.db.update('homepageSections', 'bestsellers', { title: 'Bestsellers', subtitle: 'The pieces everyone keeps coming back for.' });
    // An administrator customised this one — it must be left alone.
    await env.db.update('homepageSections', 'occasions', { title: 'Plans? Sorted.' });
    const grid = byId.get('editorial-grid')!;
    await env.db.update('homepageSections', 'editorial-grid', { panels: grid.panels!.map((p) => (p.id === 'eg-1' ? { ...p, title: 'Liquid satin, after dark.' } : p)) });
    await env.db.update('collections', 'party-wear', { name: 'Party Wear', shortName: null });
    await env.db.update('collections', 'work-wear', { name: 'Workwear Heroes' });
    await env.db.delete('homepageSections', 'videos');
    await env.db.delete('settings', 'siteCopy');
    return env;
  }

  it('updates only fields that still hold the previous defaults and skips customised content', async () => {
    const env = await oldContentEnv();
    const split1Before = JSON.stringify((await env.db.get<HomepageSection>('homepageSections', 'split'))!.panels![0]);
    const plan = await planRevision2(env.db);
    const skipped = plan.filter((c) => c.action === 'skip').map((c) => c.path);
    expect(skipped).toContain('homepageSections/occasions');
    expect(skipped).toContain('collections/work-wear');
    const n = await applyRevision2(env.db, plan);
    expect(n).toBeGreaterThan(5);
    const hero = await env.db.get<HomepageSection>('homepageSections', 'hero');
    expect(hero?.slides?.[0]?.title).toBe('Command the Room');
    expect(hero?.slides?.[0]?.copyOptions?.titles).toContain('Poise, Perfected');
    expect((await env.db.get<HomepageSection>('homepageSections', 'categories'))?.title).toBe('The Collections');
    expect((await env.db.get<HomepageSection>('homepageSections', 'bestsellers'))?.subtitle).toBe('');
    expect((await env.db.get<HomepageSection>('homepageSections', 'occasions'))?.title).toBe('Plans? Sorted.');
    expect((await env.db.get<HomepageSection>('homepageSections', 'editorial-grid'))?.panels?.[0]?.title).toBe('The Evening Slip');
    expect((await env.db.get<Collection>('collections', 'party-wear'))).toMatchObject({ name: 'The Evening Edit', shortName: 'Dusk', id: 'party-wear' });
    expect((await env.db.get<Collection>('collections', 'work-wear'))?.name).toBe('Workwear Heroes');
    expect(await env.db.get('homepageSections', 'videos')).toBeTruthy();
    expect(await env.db.get('settings', 'siteCopy')).toBeTruthy();
    // The approved second campaign is untouched.
    expect(JSON.stringify((await env.db.get<HomepageSection>('homepageSections', 'split'))!.panels![0])).toBe(split1Before);
    // Idempotent: a second run has nothing to update.
    expect((await planRevision2(env.db)).filter((c) => c.action !== 'skip')).toHaveLength(0);
  });
});

describe('newsletter', () => {
  it('stores the exact consent wording, version and time; prevents duplicates; unsubscribes by token', async () => {
    const env = await createEnv();
    await expect(subscribeNewsletter(env.ctx, { email: 'x@example.com', consent: false })).rejects.toBeInstanceOf(ServiceError);
    expect(await subscribeNewsletter(env.ctx, { email: 'X@Example.com', consent: true })).toEqual({ ok: true, alreadySubscribed: false });
    expect(await subscribeNewsletter(env.ctx, { email: 'x@example.com', consent: true })).toEqual({ ok: true, alreadySubscribed: true });
    const subs = await env.db.query<NewsletterSubscriber>('newsletterSubscribers', {});
    expect(subs).toHaveLength(1);
    expect(subs[0]).toMatchObject({ email: 'x@example.com', state: 'subscribed', consentText: NEWSLETTER_CONSENT.text, consentVersion: NEWSLETTER_CONSENT.version });
    await expect(unsubscribeNewsletter(env.ctx, { id: subs[0]!.id, token: 'f'.repeat(32) })).rejects.toBeInstanceOf(ServiceError);
    await unsubscribeNewsletter(env.ctx, { id: subs[0]!.id, token: subs[0]!.unsubscribeToken });
    expect((await env.db.get<NewsletterSubscriber>('newsletterSubscribers', subs[0]!.id))?.state).toBe('unsubscribed');
  });
});

describe('videos and blog visibility', () => {
  it('only published, non-archived videos are public; publishing requires media; customers cannot manage videos', async () => {
    const env = await createEnv();
    const base = { title: 'Styling the slip', creatorName: 'Creator', description: '', videoType: 'upload', videoUrl: 'https://firebasestorage.googleapis.com/v0/b/x/o/v.mp4', externalVideoUrl: '', thumbnailUrl: 'https://firebasestorage.googleapis.com/v0/b/x/o/t.webp', captionsUrl: '', productId: '', collectionId: '', ctaLabel: '', ctaUrl: '', displayOrder: 1, isPublished: false };
    await expect(saveVideo(env.ctx, customerA, base)).rejects.toMatchObject({ code: 'permission-denied' });
    await expect(saveVideo(env.ctx, support, base)).rejects.toMatchObject({ code: 'permission-denied' });
    await expect(saveVideo(env.ctx, superAdmin, { ...base, isPublished: true, videoUrl: '' })).rejects.toMatchObject({ code: 'invalid-argument' });
    const draft = await saveVideo(env.ctx, superAdmin, base);
    const live = await saveVideo(env.ctx, superAdmin, { ...base, title: 'Live one', isPublished: true });
    env.ctx.devData = false; // production behaviour: no placeholders
    expect((await publishedVideos(env.ctx)).map((v) => v.id)).toEqual([live.id]);
    await archiveVideo(env.ctx, superAdmin, { id: live.id, mode: 'archive' });
    expect(await publishedVideos(env.ctx)).toHaveLength(0);
    void draft;
  });

  it('drafts and future-dated posts stay private', async () => {
    const env = await createEnv();
    const post = (over: Partial<BlogPost>) => ({ slug: 'how-to-style-satin', title: 'How to style satin', excerpt: '', body: '## Hi', coverImage: null, category: 'Styling Tips', authorName: '', status: 'draft', publishedAt: null, productIds: [], collectionIds: [], seoTitle: '', seoDescription: '', ...over });
    await savePost(env.ctx, superAdmin, post({}));
    expect(await publishedPost(env.ctx, 'how-to-style-satin')).toBeNull();
    await savePost(env.ctx, superAdmin, post({ id: 'how-to-style-satin', status: 'published' }));
    expect((await publishedPost(env.ctx, 'how-to-style-satin'))?.title).toBe('How to style satin');
    await savePost(env.ctx, superAdmin, post({ id: 'later', slug: 'later', status: 'published', publishedAt: env.clock.now + 86_400_000 }));
    expect((await publishedPosts(env.ctx, null)).map((p) => p.slug)).toEqual(['how-to-style-satin']);
    await expect(savePost(env.ctx, superAdmin, post({ id: 'dupe', slug: 'how-to-style-satin' }))).rejects.toMatchObject({ code: 'already-exists' });
  });

  it('site copy is editable by content managers only', async () => {
    const env = await createEnv();
    const copy = { footerDescription: ['A', 'B'], newsletter: { eyebrow: 'E', title: 'The Season, First', subtitle: 'S', ctaLabel: 'Join', ctaOptions: ['Join the list', 'Join'] } };
    await expect(saveSiteCopy(env.ctx, support, copy)).rejects.toMatchObject({ code: 'permission-denied' });
    await saveSiteCopy(env.ctx, superAdmin, copy);
    expect((await siteContent(env.ctx)).copy.newsletter.ctaLabel).toBe('Join');
  });
});

describe('catalogue behaviour', () => {
  it('Bestselling uses real sales first, then the curated bestseller label — never invented counts', () => {
    const products = samplePublicProducts();
    expect(products.every((p) => p.salesRank === products[0]!.salesRank)).toBe(true); // no sales recorded in sample data
    const sorted = sortProducts(products, 'bestselling');
    const firstNonBest = sorted.findIndex((p) => !p.labels.includes('bestseller'));
    expect(sorted.slice(0, firstNonBest).every((p) => p.labels.includes('bestseller'))).toBe(true);
    expect(sorted.slice(firstNonBest).some((p) => p.labels.includes('bestseller'))).toBe(false);
  });

  it('size finder recommends strictly from the stored chart', () => {
    const guide: SizeGuide = { id: 'g', name: 'Test', unit: 'in', columns: ['Bust', 'Waist', 'Hip'], rows: [{ size: 'S', values: ['34', '28', '37'] }, { size: 'M', values: ['36', '30', '39'] }] };
    expect(recommendSize(guide, { bust: 35, waist: 28 }, 'in').size).toBe('M');
    expect(recommendSize(guide, { bust: 86 }, 'cm').size).toBe('S');
    expect(recommendSize(guide, { hips: 45 }, 'in').size).toBeNull();
  });
});
