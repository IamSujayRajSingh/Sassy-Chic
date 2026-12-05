import { expect, test } from '@playwright/test';

/* Official brand & policy pages (client policies dated 1 December 2026). */

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('sc_consent_v1', JSON.stringify({ decided: true, analytics: false, marketing: false, at: 1 })));
});

const noOverflow = async (page: import('@playwright/test').Page) => {
  const [inner, scroll] = await page.evaluate(() => [document.documentElement.clientWidth, document.documentElement.scrollWidth]);
  expect(scroll).toBeLessThanOrEqual(inner);
};

test('Terms & Conditions: 24 numbered sections, table of contents and no placeholders', async ({ page }) => {
  await page.goto('/pages/terms-and-conditions');
  await expect(page.getByRole('heading', { level: 1, name: 'Terms & Conditions' })).toBeVisible();
  await expect(page.locator('.policy-section')).toHaveCount(24);
  await expect(page.getByText('Last updated 1 December 2026', { exact: false }).first()).toBeVisible();
  await expect(page.locator('#grievance-officer')).toContainText('info@sassychic.co.in');
  const text = await page.locator('main').innerText();
  expect(text).not.toMatch(/\[(insert|add)|placeholder|\{supportEmail\}|15 days/i);
  await expect(page).toHaveTitle(/Terms & Conditions/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/pages\/terms-and-conditions$/);
  await noOverflow(page);
});

test('Shipping & Returns: at-a-glance, 7-day windows and anchor navigation', async ({ page }, info) => {
  await page.goto('/pages/shipping-and-returns-policy');
  await expect(page.locator('.policy-section')).toHaveCount(8);
  const glance = page.locator('.policy-glance');
  await expect(glance).toContainText('1–3 business days');
  await expect(glance).toContainText('Within 7 days');
  await expect(page.locator('main')).toContainText('48 hours');
  await noOverflow(page);
  // The table of contents jumps to a section without hiding its heading under the sticky header.
  if (!info.project.name.startsWith('mobile') && !info.project.name.startsWith('tablet')) {
    await page.locator('.policy-toc a[href="#exchanges"]').filter({ visible: true }).first().click();
    const top = await page.locator('#exchanges').evaluate((el) => el.getBoundingClientRect().top);
    expect(top).toBeGreaterThan(40);
    expect(top).toBeLessThan(200);
  }
});

test('About Us: brand sections and category links to real collections', async ({ page }) => {
  await page.goto('/pages/about-us');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const hrefs = await page.locator('main a[href^="/collections/"]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  expect(hrefs.length).toBeGreaterThan(0);
  for (const href of new Set(hrefs)) {
    const res = await page.request.get(href as string);
    expect(res.status(), href as string).toBe(200);
  }
  await noOverflow(page);
});

test('legacy policy URLs redirect permanently to the canonical pages', async ({ request }) => {
  const cases: [string, string][] = [
    ['/about', '/pages/about-us'],
    ['/policies/terms', '/pages/terms-and-conditions'],
    ['/policies/shipping', '/pages/shipping-and-returns-policy'],
    ['/policies/returns', '/pages/shipping-and-returns-policy#returns-policy'],
    ['/privacy', '/pages/privacy-policy'],
  ];
  for (const [from, to] of cases) {
    const res = await request.get(from, { maxRedirects: 0 });
    expect(res.status(), from).toBe(301);
    expect(res.headers().location, from).toContain(to);
  }
  expect((await request.get('/pages/not-a-page')).status()).toBe(404);
});

test('sitemap lists published policy pages but not the draft Privacy Policy', async ({ request }) => {
  const xml = await (await request.get('/sitemap.xml')).text();
  expect(xml).toContain('/pages/terms-and-conditions');
  expect(xml).toContain('/pages/shipping-and-returns-policy');
  expect(xml).toContain('/pages/about-us');
  expect(xml).not.toContain('/pages/privacy-policy');
});
