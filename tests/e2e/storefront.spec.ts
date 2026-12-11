import { expect, test, type Page } from '@playwright/test';

const isMobile = (name: string) => name.startsWith('mobile');

async function prepare(page: Page) {
  // Decide cookie consent up-front so the banner doesn't cover controls.
  await page.addInitScript(() => localStorage.setItem('sc_consent_v1', JSON.stringify({ decided: true, analytics: false, marketing: false, at: 1 })));
}

test.beforeEach(async ({ page }) => prepare(page));

test('homepage renders campaign, navigation and sections without errors', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Command the Room' })).toBeVisible();
  await expect(page.getByText('For the woman who leads, not follows.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Sassy Chic home' }).first()).toBeVisible();
  if (isMobile(info.project.name) || info.project.name === 'tablet-768') {
    await page.getByRole('button', { name: 'Open menu' }).click();
    const menu = page.getByRole('dialog', { name: 'Menu' });
    await expect(menu.getByRole('link', { name: 'Dresses & Jumpsuits' })).toBeVisible();
    await expect(menu.getByRole('link', { name: 'Selected for You' })).toBeVisible();
    await page.keyboard.press('Escape');
  } else {
    const nav = page.getByRole('navigation', { name: 'Primary' });
    for (const label of ['Home', 'The New', 'Party', 'Selected for You', 'Bestseller']) await expect(nav.getByRole('link', { name: label })).toBeVisible();
  }
  for (const h of ['Refined Essentials', 'The Collections', 'New In', 'A look for every plan.', 'Our Edit, For You', 'Cult Favourites', 'The Lookbook']) await expect(page.getByRole('heading', { name: h, exact: true })).toBeVisible();
  // The approved second campaign is unchanged; winterwear copy is withheld for now.
  await expect(page.getByRole('heading', { name: 'No rules. Just style.' })).toBeVisible();
  await expect(page.getByText('Layer up. Stay sassy.')).toHaveCount(0);
  // No fabricated reviews in the sample data → the reviews section is hidden.
  await expect(page.getByRole('heading', { name: 'In their words' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('collection filters and sorting operate on catalogue data via the URL', async ({ page }) => {
  await page.goto('/collections/all?sort=price-asc');
  const prices = await page.locator('[data-product-card] p span.font-semibold').allTextContents();
  const values = prices.map((p) => Number(p.replace(/[^0-9]/g, '')));
  expect(values.length).toBeGreaterThan(4);
  expect([...values].sort((a, b) => a - b)).toEqual(values);
  await page.goto('/collections/dresses-jumpsuits?size=M');
  await expect(page.locator('[data-product-card]')).not.toHaveCount(0);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  await page.goto('/collections/all?price=under-2000');
  const cheap = (await page.locator('[data-product-card] p span.font-semibold').allTextContents()).map((p) => Number(p.replace(/[^0-9]/g, '')));
  expect(cheap.every((v) => v < 2000)).toBe(true);
});

test('search finds products by name and SKU', async ({ page, request }) => {
  await page.goto('/search?q=satin');
  await expect(page.getByRole('heading', { name: /Results for/ })).toBeVisible();
  await expect(page.locator('[data-product-card]').first()).toContainText(/Satin/i);
  const res = await request.get('/api/suggest?q=sc-drs-05');
  const body = (await res.json()) as { suggestions: { label: string; sku?: string }[] };
  expect(body.suggestions.some((s) => s.label === 'Midnight Slip Dress')).toBe(true);
  await page.goto('/search?q=zzzzqq');
  await expect(page.getByText(/No styles match/)).toBeVisible();
});

test('product page: variant selection, out-of-stock sizes, add to bag and wishlist', async ({ page }) => {
  await page.goto('/products/midnight-slip-dress');
  await expect(page.getByRole('heading', { level: 1, name: 'Midnight Slip Dress' })).toBeVisible();
  const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
  expect(ld.join('')).toContain('"ProductGroup"');
  expect(ld.join('')).not.toContain('aggregateRating');
  await page.waitForFunction(() => !document.querySelector('astro-island[component-url*="ProductDetail"][ssr]'));
  // Revision 3: the primary button reads "Select a size" until a size is chosen, then "Add to bag".
  await page.locator('[data-primary-cta]').click();
  await expect(page.getByText('Please select a size.')).toBeVisible();
  const sizes = page.getByRole('group', { name: 'Select size' }).getByRole('button', { name: /^Size /, disabled: false });
  await page.getByRole('button', { name: /^Size [A-Z]+(, only a few left)?$/ }).first().click();
  await expect(page.locator('[data-primary-cta]')).toHaveText(/add to bag/i);
  await page.locator('[data-primary-cta]').click();
  await expect(page.getByRole('link', { name: /Shopping bag, 1 item/ })).toBeAttached();
  await page.getByRole('button', { name: 'Save to wishlist' }).click();
  await page.goto('/wishlist');
  await expect(page.getByRole('link', { name: 'Midnight Slip Dress' }).first()).toBeVisible();
  void sizes;
});

test('missing products return a real 404', async ({ request }) => {
  const r = await request.get('/products/does-not-exist');
  expect(r.status()).toBe(404);
  const c = await request.get('/collections/nope');
  expect(c.status()).toBe(404);
});

test('guest checkout with cash on delivery, cart persistence and coupons', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1440' && info.project.name !== 'mobile-390', 'Full checkout runs on one desktop and one mobile size');
  await page.goto('/products/high-rise-straight-jeans');
  await page.getByRole('button', { name: /^Size [A-Z]+(, only a few left)?$/ }).first().click();
  await page.getByRole('button', { name: /Add to bag/i }).first().click();
  await page.goto('/cart');
  await page.reload(); // persistence
  await expect(page.getByRole('link', { name: 'High-Rise Straight Jeans' })).toBeVisible();
  await page.getByLabel('Promo code').fill('NOTACODE');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByText(/not valid/)).toBeVisible();
  await page.getByRole('button', { name: 'Remove' }).last().click();
  await page.getByLabel('Promo code').fill('SASSY10');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByText('SASSY10 applied')).toBeVisible();
  await page.getByRole('link', { name: 'Checkout securely' }).click();
  await expect(page.getByText(/Test mode/)).toBeVisible();
  await page.locator('#contact-name').fill('Test Customer');
  await page.locator('#contact-email').fill('e2e@example.com');
  await page.locator('#contact-phone').fill('9876543210');
  await page.locator('#ship-name').fill('Test Customer');
  await page.locator('#ship-phone').fill('9876543210');
  await page.locator('#ship-pin').fill('560001');
  await page.locator('#ship-line1').fill('12 MG Road');
  await page.locator('#ship-city').fill('Bengaluru');
  await page.locator('#ship-state').selectOption('Karnataka');
  await page.getByRole('radio', { name: 'Cash on delivery' }).check();
  await page.getByRole('button', { name: /Place order/ }).click();
  await expect(page.getByRole('heading', { name: /Thank you/ })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/SC-\d{4}[A-Z0-9]{6}/)).toBeVisible();
  await page.goto('/cart');
  await expect(page.getByText('Your bag is empty')).toBeVisible();
});

test('prepaid checkout uses the labelled demo gateway and handles failure then success', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1440', 'Desktop only');
  await page.goto('/products/satin-cowl-neck-top');
  await page.getByRole('button', { name: /^Size [A-Z]+(, only a few left)?$/ }).first().click();
  await page.getByRole('button', { name: /Buy now/i }).click();
  await page.locator('#contact-name').fill('Pay Tester');
  await page.locator('#contact-email').fill('pay@example.com');
  await page.locator('#contact-phone').fill('9876543210');
  await page.locator('#ship-name').fill('Pay Tester');
  await page.locator('#ship-phone').fill('9876543210');
  await page.locator('#ship-pin').fill('110001');
  await page.locator('#ship-line1').fill('1 Janpath');
  await page.locator('#ship-city').fill('New Delhi');
  await page.locator('#ship-state').selectOption('Delhi');
  await page.getByRole('button', { name: /^Pay / }).click();
  const dialog = page.getByRole('dialog', { name: /Simulated payment gateway/ });
  await expect(dialog.getByText('Demo payment — not real')).toBeVisible();
  await dialog.getByRole('button', { name: 'Simulate failure' }).click();
  await expect(page.getByRole('alert')).toContainText(/failed/i);
  await page.getByRole('button', { name: /Retry payment/ }).click();
  await page.getByRole('dialog', { name: /Simulated payment gateway/ }).getByRole('button', { name: 'Simulate success' }).click();
  await expect(page.getByRole('heading', { name: /Thank you/ })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('Paid', { exact: true })).toBeVisible();
});

test('SEO endpoints and private pages', async ({ request, page }) => {
  const robots = await request.get('/robots.txt');
  expect(await robots.text()).toContain('Disallow: /'); // preview mode blocks indexing entirely
  const sitemap = await request.get('/sitemap.xml');
  expect(sitemap.status()).toBe(200);
  expect(await sitemap.text()).toContain('/products/midnight-slip-dress');
  const feed = await request.get('/merchant-feed.xml');
  expect(await feed.text()).toContain('<g:item_group_id>');
  const checkout = await request.get('/checkout');
  expect(checkout.headers()['cache-control']).toContain('no-store');
  expect(checkout.headers()['x-robots-tag']).toContain('noindex');
  const home = await request.get('/');
  expect(home.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(home.headers()['x-content-type-options']).toBe('nosniff');
  await page.goto('/products/midnight-slip-dress');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/products\/midnight-slip-dress$/);
});

test('admin: role-based navigation, product edit and audited stock adjustment', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1440', 'Desktop only');
  await page.goto('/admin');
  await page.getByRole('button', { name: /Customer Support/ }).click();
  await expect(page.getByRole('link', { name: 'Orders' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Settings' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Coupons' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByRole('button', { name: /Super Admin/ }).click();
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Admin' });
  await nav.getByRole('link', { name: 'Inventory' }).click();
  await page.getByLabel('Search inventory').fill('SC-DRS-05-NAV-M');
  await page.getByRole('button', { name: 'Adjust' }).first().click();
  await page.getByLabel(/Change/).fill('5');
  await page.getByLabel('Reason').selectOption('received_stock');
  await page.getByRole('button', { name: 'Save adjustment' }).click();
  await expect(page.getByText('Stock updated')).toBeVisible();
  await nav.getByRole('link', { name: 'Team & audit log' }).click();
  await expect(page.getByText('inventory.adjust').first()).toBeVisible();
  // Create a product: server validation rejects missing category, then succeeds once complete.
  await nav.getByRole('link', { name: 'Products' }).click();
  await page.getByRole('button', { name: /New product/ }).click();
  await page.getByLabel('Name', { exact: true }).fill('E2E Test Blazer');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('status')).toContainText(/invalid|choose|category/i);
  await page.getByLabel('Category').selectOption('winterwear');
  await page.getByLabel('Selling price (incl. GST)').fill('2999');
  await page.getByLabel(/^MRP/).fill('3999');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page).toHaveURL(/#\/products\/e2e-test-blazer/);
  await expect(page.getByRole('button', { name: /Add variant/ })).toBeVisible();
});

test('revision 2: filter tags remove individually and Clear all resets', async ({ page }) => {
  await page.goto('/collections/all?colour=black&size=m&price=under-2000');
  const tags = page.getByRole('button', { name: /^Remove filter/ });
  await expect(tags).toHaveText(['Black', 'Size M', 'Under ₹2,000']);
  await page.getByRole('button', { name: 'Remove filter Size M' }).click();
  await expect(page).toHaveURL(/colour=black&price=under-2000$/);
  await expect(page.getByRole('button', { name: /^Remove filter/ })).toHaveCount(2);
  await page.getByRole('link', { name: 'Clear all' }).click();
  await expect(page).toHaveURL(/\/collections\/all$/);
  await expect(page.getByRole('button', { name: /^Remove filter/ })).toHaveCount(0);
});

test('All filters drawer fills the screen and its Clear all resets or unticks', async ({ page }, info) => {
  const islandReady = () => page.waitForFunction(() => !document.querySelector('astro-island[component-url*="FilterBar"][ssr]'));
  const openDrawer = async () => {
    await islandReady();
    await page.getByRole('button', { name: isMobile(info.project.name) ? /^Filter & Sort/ : 'All Filters' }).click();
    return page.getByRole('dialog', { name: 'All filters' });
  };
  // With a filter applied. The sticky filter bar's backdrop blur once squashed this "fixed" drawer to the bar's height.
  await page.goto('/collections/all?colour=black');
  let drawer = await openDrawer();
  expect(Math.round((await drawer.boundingBox())?.height ?? 0)).toBe(page.viewportSize()?.height);
  await expect(drawer.getByRole('button', { name: 'Show results' })).toBeInViewport();
  await drawer.getByRole('button', { name: 'Clear all' }).click();
  await expect(page).toHaveURL(/\/collections\/all$/);
  await expect(page.getByRole('button', { name: /^Remove filter/ })).toHaveCount(0);
  // Nothing applied: Clear all is off until something is ticked, then unticks it in place without reloading.
  drawer = await openDrawer();
  const clear = drawer.getByRole('button', { name: 'Clear all' });
  await expect(clear).toBeDisabled();
  const first = drawer.getByRole('checkbox').first();
  await first.check();
  await expect(clear).toBeEnabled();
  await clear.click();
  await expect(first).not.toBeChecked();
  await expect(clear).toBeDisabled();
  await expect(drawer).toBeVisible();
  await expect(page).toHaveURL(/\/collections\/all$/);
});

test('filter pills open usable dropdowns that apply to the URL', async ({ page }, info) => {
  test.skip(isMobile(info.project.name), 'Phones use the Filter & Sort drawer instead of pills');
  await page.goto('/collections/all');
  await page.waitForFunction(() => !document.querySelector('astro-island[component-url*="FilterBar"][ssr]'));
  // The pill row scrolls sideways and once clipped these dropdowns to its own height, so only All Filters worked.
  // Price is the last pill: on narrow screens it sits past the row's visible edge until the row scrolls.
  await page.getByRole('button', { name: 'Price', exact: true }).click();
  const price = page.getByRole('dialog', { name: 'Price filter' });
  await expect(price).toBeInViewport();
  await price.getByRole('checkbox').first().check();
  await page.keyboard.press('Escape');
  await expect(price).toBeHidden();

  await page.getByRole('button', { name: 'Colour', exact: true }).click();
  const colour = page.getByRole('dialog', { name: 'Colour filter' });
  await expect(colour).toBeInViewport();
  await colour.getByRole('checkbox', { name: /Black/ }).check();
  await colour.getByRole('button', { name: 'Apply' }).click();
  await expect(page).toHaveURL(/\/collections\/all\?colour=black$/);
  await expect(page.getByRole('button', { name: 'Remove filter Black' })).toBeVisible();
});

test('revision 2: More menu, footer structure, newsletter consent and cookie preferences', async ({ page }, info) => {
  await page.goto('/');
  if (!isMobile(info.project.name) && info.project.name !== 'tablet-768') {
    await page.getByRole('button', { name: 'More' }).click();
    const menu = page.getByRole('menu', { name: 'More' });
    for (const l of ['Blogs', 'Find Your Fit', 'About Us', 'My Account', 'The Lookbook', 'Size Guide', 'Track Order', 'Contact Us', 'FAQs']) await expect(menu.getByRole('menuitem', { name: l })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
  }
  const footer = page.locator('footer');
  await page.waitForFunction(() => !document.querySelector('astro-island[component-url*="NewsletterForm"][ssr]'));
  for (const h of ['Customer Service', 'Policies', 'Brand']) await expect(footer.getByRole('heading', { name: h })).toBeVisible();
  await expect(footer.getByText('Considered design, made accessible.')).toBeVisible();
  await expect(footer.getByRole('heading', { name: 'Find us' })).toHaveCount(0); // no official social URLs configured yet
  await expect(footer.getByRole('heading', { name: 'The Season, First' })).toBeVisible();
  await footer.getByLabel('Email address').fill('list@example.com');
  await footer.getByRole('button', { name: 'Join the list' }).click();
  await expect(footer.getByRole('alert')).toContainText('tick the box');
  await footer.getByRole('checkbox').check();
  await footer.getByRole('button', { name: 'Join the list' }).click();
  await expect(footer.getByRole('status')).toContainText('on the list');
  await footer.getByRole('button', { name: 'Cookie Preferences' }).click();
  await expect(page.getByText('Your preferences')).toBeVisible();
  await page.getByRole('button', { name: 'Essential only' }).click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('sc_consent_v1') || '{}'))).toMatchObject({ decided: true, analytics: false, marketing: false });
});

test('revision 2: video section, blogs and Find Your Fit', async ({ page }) => {
  await page.goto('/');
  // The video section stays hidden until real, published client videos exist — no development placeholders.
  await expect(page.getByRole('button', { name: /^Play video/ })).toHaveCount(0);
  await expect(page.getByText('Development placeholder')).toHaveCount(0);
  await page.goto('/blogs');
  await expect(page.getByRole('heading', { level: 1, name: 'The Journal' })).toBeVisible();
  await expect(page.getByText('New stories are on their way.')).toBeVisible();
  await page.goto('/find-your-fit');
  await page.getByLabel('Bust (in)').scrollIntoViewIfNeeded();
  await page.waitForFunction(() => !document.querySelector('astro-island[component-url*="FitFinder"][ssr]'));
  await page.getByLabel('Bust (in)').fill('35');
  await page.getByLabel('Waist (in)').fill('28');
  await expect(page.getByText('Suggested size:')).toContainText('M');
});
