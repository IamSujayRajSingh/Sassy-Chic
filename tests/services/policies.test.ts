import { describe, expect, it } from 'vitest';
import { renderMarkdown } from '../../shared/markdown';
import { canonicalPolicyHref, fillPolicyTokens, formatPolicyDate, grievanceOfficerHtml, LEGACY_PAGE_REDIRECTS, renderPolicy, supportContactHtml, whatsappHref } from '../../shared/policy';
import { POLICY_PAGES, PRIVACY_POLICY_DRAFT } from '../../shared/policy-content';
import { DEFAULT_SETTINGS, publicSettings, missingGrievanceDetails, returnPolicyForOrder } from '../../shared/settings';
import { policyAnswer } from '../../shared/support';
import { adminOrderAction, requestReturn } from '../../shared/services/orders';
import { listPageRevisions, savePage, saveSettings } from '../../shared/services/admin';
import { applyPolicies202612, planPolicies202612, rollbackPolicies202612 } from '../../shared/migrations/policies-2026-12';
import { ServiceError, type Actor } from '../../shared/services/context';
import type { Order, StoreSettings } from '../../shared/types';
import { checkout, createEnv, customerA, superAdmin, variantWithStock } from './helpers';

const settings = publicSettings(DEFAULT_SETTINGS);
const contentManager: Actor = { uid: 'cm-1', email: 'content@example.com', emailVerified: true, phone: null, role: 'content_manager' };
const expectError = async (p: Promise<unknown>, code: ServiceError['code']) => {
  await expect(p).rejects.toSatisfy((e: unknown) => e instanceof ServiceError && e.code === code);
};
const page = (slug: string) => POLICY_PAGES.find((p) => p.slug === slug)!;

describe('policy content (client references, 1 December 2026)', () => {
  it('keeps all 24 Terms & Conditions sections in order', () => {
    const { sections, introHtml } = renderPolicy(page('terms-and-conditions').body, settings);
    expect(sections.map((s) => s.title)).toEqual([
      'About Sassy Chic', 'Eligibility to Use the Website', 'Products and Descriptions', 'Pricing and Taxes', 'Orders and Order Confirmation', 'Payments',
      'Shipping and Delivery', 'Returns and Exchanges', 'Order Cancellation', 'Promotions, Discounts and Offers', 'Customer Accounts and Information',
      'Acceptable Use of the Website', 'Intellectual Property', 'Third-Party Services and Links', 'Website Availability and Security', 'Force Majeure',
      'Limitation of Liability', 'Indemnification', 'Privacy and Data Protection', 'Changes to These Terms', 'Governing Law and Dispute Resolution',
      'Grievance Officer', 'Severability and Waiver', 'Contact Us',
    ]);
    expect(sections[23]?.number).toBe('24');
    expect(introHtml).toContain('Welcome to Sassy Chic.');
  });

  it('keeps the 8 Shipping & Returns sections and states the 7-day windows and delivery estimates', () => {
    const { sections } = renderPolicy(page('shipping-and-returns-policy').body, settings);
    expect(sections.map((s) => s.id)).toEqual(['shipping-policy', 'returns-policy', 'exchanges', 'damaged-defective-or-incorrect-products', 'order-cancellation', 'promotions-and-sale-purchases', 'customer-support', 'policy-updates']);
    const html = sections.map((s) => s.html).join('');
    expect(html).toContain('<strong>7 days</strong> from the date of delivery');
    expect(html).toContain('<td>4–6 business days</td>');
    expect(html).toContain('<td>6–8 business days</td>');
    expect(html).toContain('<strong>1–3 business days</strong>');
    expect(html).toContain('preferably within <strong>48 hours</strong>');
    expect(html).toContain('does not extinguish any consumer rights');
    expect(html).toContain('mailto:info@sassychic.co.in');
    expect(html).not.toMatch(/15[- ]day|\{\w+\}/);
  });

  it('never publishes placeholders: grievance rows appear only when configured', () => {
    const html = renderPolicy(page('terms-and-conditions').body, settings, { widgets: { 'grievance-officer': grievanceOfficerHtml(settings) } }).sections[21]!.html;
    expect(html).not.toMatch(/Insert|\[/);
    expect(html).toContain('info@sassychic.co.in');
    expect(html).not.toContain('Designation');
    const named = grievanceOfficerHtml({ ...settings, grievanceOfficer: { ...settings.grievanceOfficer, name: 'A. Person', designation: 'Grievance Officer' } });
    expect(named).toContain('<th scope="row">Name</th><td>A. Person</td>');
    expect(missingGrievanceDetails(DEFAULT_SETTINGS.grievanceOfficer, 'info@sassychic.co.in')).toEqual(['name', 'designation']);
  });

  it('shows WhatsApp only for a valid number', () => {
    expect(whatsappHref('[Insert number]')).toBeNull();
    expect(whatsappHref('98765 43210')).toBe('https://wa.me/919876543210');
    expect(supportContactHtml(settings, 'https://www.sassychic.co.in')).not.toContain('WhatsApp');
  });

  it('the About Us page keeps the client copy and the privacy policy is only a draft', () => {
    const about = page('about-us').about!;
    expect(about.hero.title).toBe('Western wear that feels like you.');
    expect(about.values.items.map((v) => v.title)).toEqual(['Trend-Led', 'Comfort First', 'Fair Value', 'Made for India']);
    expect(about.everyday.categories.map((c) => c.label)).toEqual(['Tops', 'Casual Shirts', 'Dresses', 'Co-ord Sets', 'Skirts', 'Tailored Trousers']);
    expect(POLICY_PAGES.some((p) => p.slug === 'privacy-policy')).toBe(false);
    expect(PRIVACY_POLICY_DRAFT.body).not.toMatch(/\d+ (days|months|years) after/);
  });

  it('formats dates and fills tokens', () => {
    expect(formatPolicyDate('2026-12-01')).toBe('1 December 2026');
    expect(fillPolicyTokens('{returnDays}/{exchangeDays}/{supportEmail}', settings)).toBe('7/7/info@sassychic.co.in');
  });
});

describe('safe markdown', () => {
  it('renders tables, numbered steps and notices while escaping HTML', () => {
    const html = renderMarkdown('| A | B |\n| --- | --- |\n| <b>x</b> | y |\n\n1. one\n2. two\n\n> **Note** <script>alert(1)</script>\n\n[bad](javascript:alert(1))');
    expect(html).toContain('<th scope="col">A</th>');
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(html).toContain('<ol><li>one</li><li>two</li></ol>');
    expect(html).toContain('<aside class="notice"><strong>Note</strong> &lt;script&gt;');
    expect(html).not.toContain('javascript:');
    expect(renderMarkdown('{{unknown}}')).toBe('');
  });
});

describe('redirects and links', () => {
  it('maps every old route to a canonical /pages/ route', () => {
    for (const from of ['/about', '/about-us', '/terms', '/terms-and-conditions', '/shipping', '/returns', '/shipping-and-returns', '/pages/shipping-and-returns', '/privacy', '/privacy-policy', '/policies/terms']) {
      expect(LEGACY_PAGE_REDIRECTS[from]).toMatch(/^\/pages\/(about-us|terms-and-conditions|shipping-and-returns-policy|privacy-policy)/);
    }
    expect(canonicalPolicyHref('/policies/returns')).toBe('/pages/shipping-and-returns-policy#returns-policy');
    expect(canonicalPolicyHref('/collections/all')).toBe('/collections/all');
  });

  it('support assistant answers use the current policy', () => {
    const text = policyAnswer('returns', settings);
    expect(text).toContain('within 7 days of delivery');
    expect(text).toContain('handled as exchanges');
    expect(text).not.toContain('15');
    expect(policyAnswer('shipping', settings)).toContain('4–6 business days');
  });
});

describe('return eligibility', () => {
  async function deliveredOrder(env: Awaited<ReturnType<typeof createEnv>>) {
    const v = variantWithStock(3);
    const res = await checkout(env, customerA, { variantId: v.id, productId: v.productId });
    for (const a of [{ action: 'confirm' }, { action: 'create_shipment', manual: { courier: 'Test Courier', awb: 'AWB12345', trackingUrl: '' } }, { action: 'fulfilment', status: 'in_transit', note: '' }, { action: 'fulfilment', status: 'delivered', note: '' }]) {
      await adminOrderAction(env.ctx, superAdmin, { orderId: res.orderId, ...a });
    }
    return { orderId: res.orderId, v };
  }

  it('counts the window from the delivery date and keeps damaged-item reports open', async () => {
    const env = await createEnv();
    const { orderId, v } = await deliveredOrder(env);
    env.clock.now += 8 * 86_400_000; // 8 days after delivery
    await expectError(requestReturn(env.ctx, customerA, { orderId, type: 'exchange', lines: [{ variantId: v.id, quantity: 1, reason: 'Size' }] }), 'failed-precondition');
    const issue = await requestReturn(env.ctx, customerA, { orderId, type: 'issue', lines: [{ variantId: v.id, quantity: 1, reason: 'Wrong colour delivered' }] });
    expect(issue.status).toBe('requested');
  });

  it('allows an exchange inside 7 days of delivery', async () => {
    const env = await createEnv();
    const { orderId, v } = await deliveredOrder(env);
    env.clock.now += 6 * 86_400_000;
    await expect(requestReturn(env.ctx, customerA, { orderId, type: 'exchange', lines: [{ variantId: v.id, quantity: 1, reason: 'Size' }] })).resolves.toMatchObject({ type: 'exchange' });
  });

  it('does not reduce the rights of orders placed before policy versioning', async () => {
    const env = await createEnv();
    const { orderId, v } = await deliveredOrder(env);
    await env.db.update('orders', orderId, { returnPolicy: null });
    const legacy = (await env.db.get<Order>('orders', orderId))!;
    expect(returnPolicyForOrder({ returnPolicy: legacy.returnPolicy ?? undefined })).toMatchObject({ returnDays: 15, changeOfMindRefunds: true });
    await env.db.update('orders', orderId, { returnPolicy: { version: 'legacy', returnDays: 15, exchangeDays: 15, changeOfMindRefunds: true } });
    env.clock.now += 12 * 86_400_000;
    await expect(requestReturn(env.ctx, customerA, { orderId, type: 'return', lines: [{ variantId: v.id, quantity: 1, reason: 'Changed my mind' }] })).resolves.toMatchObject({ type: 'return' });
  });
});

describe('admin policy publishing', () => {
  it('saves drafts, restricts policy publishing to settings admins and records revisions', async () => {
    const env = await createEnv();
    const terms = { ...page('terms-and-conditions') };
    const { updatedAt: _u, ...data } = terms;
    void _u;
    await expect(savePage(env.ctx, contentManager, { ...data, publish: false })).resolves.toMatchObject({ published: false });
    expect(await env.db.get('pageDrafts', 'terms-and-conditions')).toBeTruthy();
    await expectError(savePage(env.ctx, contentManager, { ...data, publish: true }), 'permission-denied');
    await expectError(savePage(env.ctx, superAdmin, { ...data, body: `${data.body}\n\n[Insert Grievance Officer's name]`, publish: true }), 'invalid-argument');
    await expect(savePage(env.ctx, superAdmin, { ...data, publish: true })).resolves.toMatchObject({ published: true });
    expect(await env.db.get('pageDrafts', 'terms-and-conditions')).toBeNull();
    const history = await listPageRevisions(env.ctx, superAdmin, { slug: 'terms-and-conditions' });
    expect(history).toHaveLength(1);
    expect(history[0]?.publishedBy).toBe('owner@example.com');
  });

  it('rejects placeholder grievance details in settings', async () => {
    const env = await createEnv();
    await expectError(saveSettings(env.ctx, superAdmin, { grievanceOfficer: { name: '[Insert name]', designation: '', email: '', phone: '', address: '' } }), 'invalid-argument');
    const next = (await saveSettings(env.ctx, superAdmin, { grievanceOfficer: { name: 'A. Person', designation: 'Director', email: '', phone: '', address: '' } })) as StoreSettings;
    expect(next.grievanceOfficer.name).toBe('A. Person');
    expect(next.standardShippingPaise).toBe(DEFAULT_SETTINGS.standardShippingPaise);
  });
});

describe('policies migration', () => {
  it('updates only previous defaults, never touches fees, and can be rolled back', async () => {
    const env = await createEnv();
    // Simulate a project seeded before the new policy.
    await env.db.set('settings', 'store', { ...DEFAULT_SETTINGS, exchangeDays: 15, returnDays: 15, metroDeliveryText: '2–4 business days', otherDeliveryText: '4–7 business days', processingTimeText: undefined, grievanceOfficer: undefined, contact: { ...DEFAULT_SETTINGS.contact, email: '' } });
    for (const slug of ['about-us', 'terms-and-conditions', 'shipping-and-returns-policy']) await env.db.delete('pages', slug);
    await env.db.delete('pageDrafts', 'privacy-policy');
    const before = await env.db.get<StoreSettings>('settings', 'store');
    const plan = await planPolicies202612(env.db);
    expect(plan.filter((c) => c.action === 'create').map((c) => c.path)).toContain('pageDrafts/privacy-policy');
    expect(plan.some((c) => c.path === 'pages/privacy-policy')).toBe(false);
    await applyPolicies202612(env.db, plan);
    const after = (await env.db.get<StoreSettings>('settings', 'store'))!;
    expect([after.exchangeDays, after.returnDays, after.metroDeliveryText, after.otherDeliveryText]).toEqual([7, 7, '4–6 business days', '6–8 business days']);
    expect([after.standardShippingPaise, after.freeShippingThresholdPaise, after.codEnabled, after.codLimitPaise]).toEqual([before!.standardShippingPaise, before!.freeShippingThresholdPaise, before!.codEnabled, before!.codLimitPaise]);
    expect(after.contact.email).toBe('info@sassychic.co.in');
    expect(await env.db.get('pages', 'terms-and-conditions')).toBeTruthy();
    await rollbackPolicies202612(env.db);
    expect((await env.db.get<StoreSettings>('settings', 'store'))?.exchangeDays).toBe(15);
    expect(await env.db.get('pages', 'terms-and-conditions')).toBeNull();
  });

  it('skips values the team already customised', async () => {
    const env = await createEnv();
    await env.db.set('settings', 'store', { ...DEFAULT_SETTINGS, exchangeDays: 10 });
    const plan = await planPolicies202612(env.db);
    expect(plan.find((c) => c.path === 'settings/store' && c.action === 'skip')?.reason).toContain('exchangeDays is “10”');
  });
});
