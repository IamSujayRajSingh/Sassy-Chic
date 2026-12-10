import { describe, expect, it } from 'vitest';
import { canCompareColours, cardImages, colourOptions, editorialRows, galleryFor, rankRelated } from '../../shared/merchandising';
import { faqsFromPage, matchFaq, mergeSupport, policyAnswer, DEFAULT_SUPPORT } from '../../shared/support';
import { isAppDownloadUrl, qrCaptionProblem, qrVisible, homepageQr, BUILT_IN_QR, DEFAULT_SETTINGS, mergeSettings, publicSettings } from '../../shared/settings';
import { applyRevision3, planRevision3, rollbackRevision3 } from '../../shared/migrations/revision-3';
import { related, siteContent } from '../../shared/services/catalogue';
import { askQuestion, listQuestions, saveSupport, updateQuestion } from '../../shared/services/support';
import { saveCollection, saveProduct, saveSettings, getProduct } from '../../shared/services/admin';
import { ServiceError } from '../../shared/services/context';
import { PAGES, samplePublicProducts, COLLECTIONS } from '../../shared/sample-data';
import { qrSvg } from '../../src/lib/qr';
import type { ContentPage, GridBanner, HomepageSection, ProductQuestion, PublicProduct } from '../../shared/types';
import { createEnv, customerA, guest, superAdmin, support } from './helpers';

const tile = (id: string, position: number, extra: Partial<GridBanner> = {}): GridBanner => ({ id, position, image: { url: `/t/${id}.webp`, alt: id }, title: id, linkLabel: 'Shop', href: '/collections/all', ...extra });
const shape = (rows: ReturnType<typeof editorialRows<number>>) => rows.map((r) => (r.kind === 'products' ? `P${r.products.length}` : r.side === 'right' ? `${r.products.length}+T` : `T+${r.products.length}`));

describe('editorial product grid', () => {
  const twelve = Array.from({ length: 12 }, (_, i) => i);
  it('follows the client pattern: 4 · 2 + tile (right) · tile (left) + 2 · 4', () => {
    const rows = editorialRows(twelve, [tile('a', 4), tile('b', 6)]);
    expect(shape(rows)).toEqual(['P4', '2+T', 'T+2', 'P4']);
    // Tiles never count as products: every product appears exactly once, in order.
    expect(rows.flatMap((r) => r.products.map((p) => p.product))).toEqual(twelve);
  });
  it('falls back to a regular four-column grid without tiles, and never leaves gaps', () => {
    expect(shape(editorialRows(twelve, []))).toEqual(['P4', 'P4', 'P4']);
    // Only 5 products: a tile row would need two products after row 1 — only one remains, so no tile.
    expect(shape(editorialRows([0, 1, 2, 3, 4], [tile('a', 4)]))).toEqual(['P4', 'P1']);
  });
  it('honours a forced side and later-page positions', () => {
    expect(shape(editorialRows(twelve, [tile('a', 4, { side: 'left' })]))).toEqual(['P4', 'T+2', 'P4', 'P2']);
    // Page 2 (offset 12): a tile positioned at 16 appears in that page's second row.
    expect(shape(editorialRows(twelve, [tile('c', 16)], 12))).toEqual(['P4', '2+T', 'P4', 'P2']);
    // A tile without an image is ignored.
    expect(shape(editorialRows(twelve, [{ ...tile('x', 4), image: { url: '', alt: '' } }]))).toEqual(['P4', 'P4', 'P4']);
  });
});

describe('product media helpers', () => {
  const product = samplePublicProducts()[0] as PublicProduct;
  it('uses the flagged hover image, else the second photograph', () => {
    expect(cardImages(product.media).hover?.url).toBe(product.media[1]?.url);
    const flagged = product.media.map((m, i) => ({ ...m, hover: i === 2 }));
    expect(cardImages(flagged).hover?.url).toBe(product.media[2]?.url);
  });
  it('puts colour-specific photography first and offers Compare colours only with real photos for two colours', () => {
    expect(canCompareColours(product)).toBe(false); // sample data has no colour photography — nothing is recoloured
    const [c1, c2] = product.colours;
    const withPhotos = { ...product, media: [...product.media, { url: '/c1.webp', alt: c1!.name, colour: c1!.name }, { url: '/c2.webp', alt: c2!.name, colour: c2!.name }] };
    expect(canCompareColours(withPhotos)).toBe(true);
    expect(galleryFor(withPhotos, c2!.name)[0]?.url).toBe('/c2.webp');
    expect(colourOptions(withPhotos).find((o) => o.name === c1!.name)?.image?.url).toBe('/c1.webp');
  });
});

describe('you may also like', () => {
  const all = samplePublicProducts();
  const product = all.find((p) => p.id === 'midnight-slip-dress') as PublicProduct;
  it('puts administrator picks first, then the same category, never the product itself', () => {
    const picks = rankRelated({ ...product, relatedProductIds: ['cable-knit-cardigan', 'missing-product'] }, all, 6);
    expect(picks[0]?.id).toBe('cable-knit-cardigan');
    expect(picks.some((p) => p.id === product.id)).toBe(false);
    expect(picks[1]?.categoryId).toBe(product.categoryId);
    expect(new Set(picks.map((p) => p.id)).size).toBe(picks.length);
  });
  it('service returns published products only', async () => {
    const env = await createEnv();
    await env.db.delete('publicProducts', 'linen-wrap-midi-dress'); // e.g. unpublished
    const out = await related(env.ctx, 'tailored-blazer-jumpsuit', 6);
    expect(out.length).toBeGreaterThan(0);
    expect(out.some((p) => p.id === 'linen-wrap-midi-dress' || p.id === 'tailored-blazer-jumpsuit')).toBe(false);
  });
});

describe('product data (backward compatible)', () => {
  it('saves and projects a motion video, hover image and related products; old records still work', async () => {
    const env = await createEnv();
    const { product } = await getProduct(env.ctx, superAdmin, { id: 'satin-cowl-neck-top' });
    const { createdAt: _c, updatedAt: _u, publishedAt: _p, salesCount: _s, devData: _d, ...input } = product;
    void _c; void _u; void _p; void _s; void _d;
    await expect(saveProduct(env.ctx, superAdmin, { ...input, video: { url: 'https://example.com/clip.txt', posterUrl: '', alt: 'x' } })).rejects.toBeInstanceOf(ServiceError);
    await saveProduct(env.ctx, superAdmin, {
      ...input, media: input.media.map((m, i) => ({ ...m, hover: i === 2 })),
      video: { url: 'https://firebasestorage.googleapis.com/v0/b/x/o/public-media%2Fproducts%2Fclip.mp4', posterUrl: '/images/dev/p/satin-cowl-neck-top-1.webp', alt: 'Satin top in motion' },
      relatedProductIds: ['corset-detail-top'],
    });
    const pub = await env.db.get<PublicProduct>('publicProducts', 'satin-cowl-neck-top');
    expect(pub?.video?.alt).toBe('Satin top in motion');
    expect(pub?.relatedProductIds).toEqual(['corset-detail-top']);
    expect(cardImages(pub!.media).hover?.url).toContain('-3.webp');
    const untouched = await env.db.get<PublicProduct>('publicProducts', 'poplin-oversized-shirt');
    expect(untouched?.video).toBeUndefined();
  });
  it('collections accept the editorial layout with tile side/description', async () => {
    const env = await createEnv();
    const base = COLLECTIONS.find((c) => c.id === 'the-new')!;
    await saveCollection(env.ctx, superAdmin, { ...base, gridLayout: 'editorial', gridBanners: [tile('n1', 4, { side: 'left', description: 'Soft tailoring.' })] });
    const saved = await env.db.get<typeof base>('collections', 'the-new');
    expect(saved?.gridLayout).toBe('editorial');
    expect(saved?.gridBanners[0]?.side).toBe('left');
    await expect(saveCollection(env.ctx, support, { ...base })).rejects.toBeInstanceOf(ServiceError);
  });
});

describe('homepage QR widget', () => {
  it('is visible only with a real https destination (and an image when not generated)', () => {
    expect(qrVisible(DEFAULT_SETTINGS.qr)).toBe(false);
    expect(qrVisible({ ...DEFAULT_SETTINGS.qr, enabled: true, destinationUrl: 'https://www.sassychic.co.in/' })).toBe(true);
    expect(qrVisible({ ...DEFAULT_SETTINGS.qr, enabled: true, destinationUrl: 'http://insecure.example' })).toBe(false);
    expect(qrVisible({ ...DEFAULT_SETTINGS.qr, enabled: true, mode: 'image', imageUrl: '', destinationUrl: 'https://x.example' })).toBe(false);
    // Existing records (image QR from revision 2) keep their behaviour.
    expect(mergeSettings({ qr: { enabled: true, imageUrl: '/qr.png', destinationUrl: 'https://x.example', caption: 'Scan' } }).qr.mode).toBe('image');
    expect(publicSettings({ ...DEFAULT_SETTINGS, qr: { ...DEFAULT_SETTINGS.qr, enabled: true } }).qr.enabled).toBe(false);
  });
  it('shows the built-in Bold & Blend app code unless the admin has set up a valid one', () => {
    expect(qrVisible(BUILT_IN_QR)).toBe(true);
    expect(qrCaptionProblem(BUILT_IN_QR.caption, BUILT_IN_QR.destinationUrl)).toBeNull();
    expect(homepageQr(publicSettings(DEFAULT_SETTINGS).qr)).toBe(BUILT_IN_QR);
    expect(homepageQr({ ...DEFAULT_SETTINGS.qr, enabled: true })).toBe(BUILT_IN_QR); // switched on without a destination
    const custom = { ...DEFAULT_SETTINGS.qr, enabled: true, destinationUrl: 'https://www.sassychic.co.in/' };
    expect(homepageQr(custom)).toBe(custom);
  });
  it('only lets the caption mention an app for real app-store links', async () => {
    expect(qrCaptionProblem('Download our app', 'https://www.sassychic.co.in/')).toMatch(/App Store/);
    expect(qrCaptionProblem('Download our app', 'https://apps.apple.com/in/app/id123')).toBeNull();
    expect(isAppDownloadUrl('https://play.google.com/store/apps/details?id=x')).toBe(true);
    const env = await createEnv();
    await expect(saveSettings(env.ctx, superAdmin, { qr: { ...DEFAULT_SETTINGS.qr, enabled: true, destinationUrl: 'https://www.sassychic.co.in/', caption: 'Download our app' } })).rejects.toBeInstanceOf(ServiceError);
    await expect(saveSettings(env.ctx, superAdmin, { qr: { ...DEFAULT_SETTINGS.qr, enabled: true, destinationUrl: '' } })).rejects.toBeInstanceOf(ServiceError);
    const ok = await saveSettings(env.ctx, superAdmin, { qr: { ...DEFAULT_SETTINGS.qr, enabled: true, destinationUrl: 'https://www.sassychic.co.in/', showOnMobile: true } });
    expect(ok.qr.showOnMobile).toBe(true);
  });
  it('generates an SVG QR code for the destination', () => {
    const svg = qrSvg('https://www.sassychic.co.in/', { title: 'Scan' });
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('<path d="M');
    expect(svg).toContain('aria-label="Scan"');
  });
});

describe('product questions', () => {
  const ask = { name: 'Asha', email: 'asha@example.com', question: 'Is the satin lined, and is it see-through?', productId: 'satin-cowl-neck-top', elapsedMs: 9000 };
  it('stores one record per question (de-duplicated) with the selected variant', async () => {
    const env = await createEnv();
    const product = await env.db.get<PublicProduct>('publicProducts', 'satin-cowl-neck-top');
    const variant = product!.variants[0]!;
    expect(await askQuestion(env.ctx, guest, { ...ask, variantId: variant.id })).toEqual({ ok: true });
    await askQuestion(env.ctx, guest, { ...ask, variantId: variant.id, question: '  Is the satin lined, and is it   see-through? ' });
    const rows = await env.db.query<ProductQuestion>('productQuestions', {});
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ productName: 'Satin Cowl Neck Top', status: 'open', variantLabel: expect.stringContaining(variant.sku), source: 'product_page' });
  });
  it('quietly drops bot submissions and rejects invalid input', async () => {
    const env = await createEnv();
    expect(await askQuestion(env.ctx, guest, { ...ask, website: 'http://spam.example' })).toEqual({ ok: true });
    expect(await askQuestion(env.ctx, guest, { ...ask, elapsedMs: 300 })).toEqual({ ok: true });
    expect(await env.db.count('productQuestions', {})).toBe(0);
    await expect(askQuestion(env.ctx, guest, { ...ask, email: 'nope' })).rejects.toBeInstanceOf(ServiceError);
    await expect(askQuestion(env.ctx, guest, { ...ask, question: 'short' })).rejects.toBeInstanceOf(ServiceError);
    await expect(askQuestion(env.ctx, guest, { ...ask, productId: 'no-such-product' })).rejects.toBeInstanceOf(ServiceError);
    await expect(askQuestion(env.ctx, guest, { ...ask, question: 'see https://a.example https://b.example https://c.example now' })).rejects.toBeInstanceOf(ServiceError);
  });
  it('is visible to staff with customer access only; support can resolve with a note', async () => {
    const env = await createEnv();
    await askQuestion(env.ctx, guest, { ...ask, productId: '', source: 'assistant' });
    await expect(listQuestions(env.ctx, customerA, {})).rejects.toBeInstanceOf(ServiceError);
    const [q] = await listQuestions(env.ctx, support, { status: 'open' });
    expect(q?.productName).toBe('');
    await updateQuestion(env.ctx, support, { id: q!.id, status: 'resolved', note: 'Replied by email' });
    expect(await listQuestions(env.ctx, support, { status: 'open' })).toHaveLength(0);
    const [done] = await listQuestions(env.ctx, superAdmin, { status: 'resolved' });
    expect(done).toMatchObject({ status: 'resolved', note: 'Replied by email', resolvedBy: 'support@example.com' });
  });
});

describe('support assistant', () => {
  it('answers from FAQs (store-written and Contact page) and escalates when nothing matches', () => {
    const contact = PAGES.find((p) => p.slug === 'contact') as ContentPage;
    const faqs = [...faqsFromPage(contact), { id: 'gift', question: 'Do you offer gift wrapping?', answer: 'Not yet.', keywords: ['gift', 'wrap'], enabled: true }];
    expect(faqs.length).toBeGreaterThan(2);
    expect(matchFaq('can I get it gift wrapped?', faqs)?.faq.id).toBe('gift');
    expect(matchFaq('Is cash on delivery available?', faqs)?.faq.question).toMatch(/cash on delivery/i);
    expect(matchFaq('what is the meaning of life', faqs)).toBeNull();
  });
  it('builds policy answers from live settings', () => {
    const s = publicSettings({ ...DEFAULT_SETTINGS, exchangeDays: 10 });
    expect(policyAnswer('returns', s)).toContain('within 10 days');
    expect(policyAnswer('shipping', s)).toContain('₹2,999');
  });
  it('is configurable by content staff and published in site content (or hidden when off)', async () => {
    const env = await createEnv();
    expect((await siteContent(env.ctx)).support?.name).toBe('Sassy Chic Concierge');
    await expect(saveSupport(env.ctx, support, DEFAULT_SUPPORT)).rejects.toBeInstanceOf(ServiceError);
    await saveSupport(env.ctx, superAdmin, { ...DEFAULT_SUPPORT, name: 'Style Desk', faqs: [{ id: 'a', question: 'Do you ship abroad?', answer: 'Within India only for now.', keywords: [], enabled: true }] });
    const content = await siteContent(env.ctx);
    expect(content.support?.name).toBe('Style Desk');
    expect(content.support?.faqs.some((f) => f.question === 'Do you ship abroad?')).toBe(true);
    await saveSupport(env.ctx, superAdmin, { ...DEFAULT_SUPPORT, enabled: false });
    expect((await siteContent(env.ctx)).support).toBeNull();
    expect(mergeSupport({ quickActions: [{ id: 'contact', label: 'Help', enabled: true }] }).quickActions.map((a) => a.id)).toEqual(['contact', 'track', 'returns', 'fit', 'shipping', 'productQuestions']);
  });
});

describe('revision 3 migration (existing Firestore content)', () => {
  async function revision2Env() {
    const env = await createEnv();
    // Content as revision 2 left it.
    await env.db.update('homepageSections', 'videos', { eyebrow: 'The Sassy community', title: 'Chic in Real Life', subtitle: 'Real women. Real style. Worn your way.' });
    await env.db.update('homepageSections', 'trust', { enabled: false, title: 'Why Sassy Chic', subtitle: 'Considered design. Confident style. Everyday versatility.', messages: [{ id: 't1', text: 'Considered Design', enabled: true }] });
    await env.db.delete('pages', 'careers');
    await env.db.delete('settings', 'support');
    return env;
  }
  it('updates only previous defaults, backs up first, and rolls back exactly', async () => {
    const env = await revision2Env();
    const plan = await planRevision3(env.db);
    expect(plan.filter((c) => c.action !== 'skip').map((c) => c.path)).toEqual(['homepageSections/videos', 'homepageSections/trust', 'pages/careers', 'settings/support']);
    expect(await applyRevision3(env.db, plan)).toBe(4);
    const videos = await env.db.get<HomepageSection>('homepageSections', 'videos');
    expect([videos?.eyebrow, videos?.title, videos?.subtitle]).toEqual(['The Feature', 'In Her Words', 'Creators and collaborators, styled with Sassy Chic.']);
    const trust = await env.db.get<HomepageSection>('homepageSections', 'trust');
    expect(trust).toMatchObject({ enabled: true, title: 'Why People Choose Sassy Chic' });
    expect(trust!.sortOrder).toBeLessThan(videos!.sortOrder);
    expect(await env.db.get('pages', 'careers')).not.toBeNull();
    // Running again changes nothing; applying twice without a rollback is refused.
    expect((await planRevision3(env.db)).filter((c) => c.action !== 'skip')).toHaveLength(0);
    await expect(applyRevision3(env.db, plan)).rejects.toThrow(/already applied/);
    expect(await rollbackRevision3(env.db)).toBe(4);
    expect((await env.db.get<HomepageSection>('homepageSections', 'videos'))?.title).toBe('Chic in Real Life');
    expect((await env.db.get<HomepageSection>('homepageSections', 'trust'))?.enabled).toBe(false);
    expect(await env.db.get('pages', 'careers')).toBeNull();
    expect(await env.db.get('settings', 'support')).toBeNull();
  });
  it('skips content an administrator has customised', async () => {
    const env = await revision2Env();
    await env.db.update('homepageSections', 'videos', { title: 'Our Community' });
    const plan = await planRevision3(env.db);
    expect(plan.find((c) => c.path === 'homepageSections/videos')).toMatchObject({ action: 'skip' });
    await applyRevision3(env.db, plan);
    expect((await env.db.get<HomepageSection>('homepageSections', 'videos'))?.title).toBe('Our Community');
  });
});
