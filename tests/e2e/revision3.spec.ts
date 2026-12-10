import { expect, test, type Page } from '@playwright/test';

/* Client revision 3 — product discovery, Quick View, product page, QR widget, support assistant. */

const isTouch = (name: string) => name.startsWith('mobile');
const isDesktop = (name: string) => name.startsWith('laptop') || name.startsWith('desktop');
const hydrated = (page: Page, component: string) => page.waitForFunction((c) => !document.querySelector(`astro-island[component-url*="${c}"][ssr]`), component);
type Box = { x: number; y: number; width: number; height: number } | null;
const overlap = (a: Box, b: Box) => !!a && !!b && a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test.beforeEach(async ({ page }) => {
  // Decide cookie consent up-front so the banner doesn't cover controls.
  await page.addInitScript(() => localStorage.setItem('sc_consent_v1', JSON.stringify({ decided: true, analytics: false, marketing: false, at: 1 })));
});

test('editorial grid alternates campaign tiles without changing product counts', async ({ page }, info) => {
  await page.goto('/collections/selected-for-you');
  const grid = page.locator('[data-grid-layout="editorial"]');
  await expect(grid.locator('[data-product-card]')).toHaveCount(8);
  await expect(grid.locator('[data-editorial-tile]')).toHaveCount(2);
  await expect(page.getByText('8 items', { exact: true }).filter({ visible: true })).toBeVisible();
  // Row 1: four products · row 2: two products + tile (right) · row 3: tile (left) + two products.
  expect(await grid.evaluate((g) => [...g.children].map((c) => (c.hasAttribute('data-editorial-tile') ? 'T' : 'P')).join(''))).toBe('PPPPPPTTPP');
  const cards = await grid.locator('[data-product-card] .card-media').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON() as DOMRect));
  const [t1, t2] = (await grid.locator('[data-editorial-tile] > a').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON() as DOMRect))) as [DOMRect, DOMRect];
  // Tile photographs line up exactly with the product photographs in their row.
  expect(Math.abs(t1.height - (cards[4] as DOMRect).height)).toBeLessThan(2);
  if (isDesktop(info.project.name)) {
    expect(t1.left).toBeGreaterThan((cards[5] as DOMRect).left); // right side
    expect(t2.left).toBeLessThan((cards[6] as DOMRect).left); // left side
    expect(Math.abs(t1.top - (cards[4] as DOMRect).top)).toBeLessThan(2);
  }
  // Filtered or re-sorted views fall back to the plain grid (tiles belong to the curated listing).
  await page.goto('/collections/selected-for-you?sort=price-asc');
  await expect(page.locator('[data-editorial-tile]')).toHaveCount(0);
  await expect(page.locator('[data-product-card]')).toHaveCount(8);
});

test('homepage grids line up: Lookbook rows follow 4 / 2 + wide / wide + 2 / 4 and occasion columns match the rails', async ({ page }, info) => {
  test.skip(!isDesktop(info.project.name), 'Four-column homepage grids are desktop layouts');
  await page.goto('/');
  const section = (title: string) => page.locator('section').filter({ has: page.getByRole('heading', { level: 2, name: title, exact: true }) });
  const rects = (sel: ReturnType<Page['locator']>) => sel.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON() as DOMRect));
  const round = (rs: DOMRect[], k: 'left' | 'right') => rs.map((r) => Math.round(r[k]));
  const lookbook = section('The Lookbook');
  const rows = await lookbook.locator(':scope > div.grid').all();
  // Each row's items in order: P = product card, W = double-width campaign tile.
  const pattern = await Promise.all(rows.map((row) => row.locator(':scope > *').evaluateAll((els) => els.map((e) => (e.matches('[data-lookbook-tile]') ? 'W' : 'P')).join(''))));
  expect(pattern).toEqual(['PPPP', 'PPW', 'WPP', 'PPPP']);
  // Four columns with small 8px gaps; each tile spans two of them and is exactly as tall as the photos beside it.
  const columns = await rects(rows[0]!.locator('[data-product-card] .card-media'));
  columns.slice(1).forEach((c, i) => expect(Math.round(c.left - columns[i]!.right)).toBe(8));
  expect(round(await rects(rows[3]!.locator('[data-product-card] .card-media')), 'left')).toEqual(round(columns, 'left'));
  for (const [row, span] of [[rows[1]!, [2, 3]], [rows[2]!, [0, 1]]] as const) {
    const [tile] = await rects(row.locator('[data-lookbook-tile] > a'));
    expect([Math.round(tile!.left), Math.round(tile!.right)]).toEqual([Math.round(columns[span[0]]!.left), Math.round(columns[span[1]]!.right)]);
    for (const p of await rects(row.locator('[data-product-card] .card-media'))) {
      expect(Math.abs(p.top - tile!.top)).toBeLessThan(2);
      expect(Math.abs(p.bottom - tile!.bottom)).toBeLessThan(2);
    }
  }
  // The rails, the occasion tiles and the Lookbook share the same four column edges (one 8px gap); occasion tiles share one top.
  const rail = await rects(section('New In').locator('[data-product-card] .card-media').filter({ visible: true }));
  expect(round(rail, 'left')).toEqual(round(columns, 'left'));
  expect(round(rail, 'right')).toEqual(round(columns, 'right'));
  const occasions = await rects(section('A look for every plan.').locator('li > a'));
  expect(round(occasions, 'left')).toEqual(round(columns, 'left'));
  expect(new Set(occasions.map((r) => Math.round(r.top))).size).toBe(1);
});

test('desktop card hover, in-card photos and Quick View', async ({ page }, info) => {
  test.skip(isTouch(info.project.name), 'Hover interactions apply to mouse/trackpad screens');
  await page.goto('/collections/selected-for-you');
  await hydrated(page, 'QuickViewRoot');
  const card = page.locator('[data-product-id="midnight-slip-dress"]');
  const media = card.locator('.card-media');
  await media.hover();
  const next = card.getByRole('button', { name: 'Next photo of Midnight Slip Dress' });
  await expect(next).toBeVisible();
  await next.click();
  await expect(media).toHaveAttribute('data-index', '1');
  await expect(page).toHaveURL(/\/collections\/selected-for-you$/); // browsing photos never opens the product page
  await card.getByRole('button', { name: 'Quick view: Midnight Slip Dress' }).click();
  const dialog = page.getByRole('dialog', { name: 'Midnight Slip Dress' });
  await expect(dialog).toBeVisible();
  // The shopper's place in the listing when Quick View opened must be kept after it closes.
  const scrollBefore = await page.evaluate(() => Math.round(scrollY));
  await expect(dialog.getByRole('link', { name: 'View full details' })).toHaveAttribute('href', '/products/midnight-slip-dress');
  await dialog.getByRole('button', { name: /select a size — ₹3,299/i }).click();
  await expect(dialog.getByText('Choose a size to add this to your bag.')).toBeVisible();
  await dialog.getByRole('button', { name: /^Size [A-Z]+(, only a few left)?$/ }).first().click();
  await dialog.getByRole('button', { name: /add to bag — ₹3,299/i }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Shopping bag, 1 item/ })).toBeAttached();
  expect(await page.evaluate(() => Math.round(scrollY))).toBe(scrollBefore);
  // Escape closes; the page behind can scroll again.
  await card.getByRole('button', { name: 'Quick view: Midnight Slip Dress' }).click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('');
});

test('mobile "+" Quick View with swipe gallery and sticky size action', async ({ page }, info) => {
  test.skip(!isTouch(info.project.name), 'Phone layout');
  await page.goto('/collections/selected-for-you');
  await hydrated(page, 'QuickViewRoot');
  await expect(page.getByRole('button', { name: /^Filter & Sort/ })).toBeVisible();
  const plus = page.getByRole('button', { name: 'Quick view: Corset Detail Top' });
  await expect(plus).toBeVisible();
  await plus.click();
  const dialog = page.getByRole('dialog', { name: 'Corset Detail Top' });
  await expect(dialog).toBeVisible();
  const gallery = dialog.getByRole('region', { name: 'Corset Detail Top photos' });
  await gallery.evaluate((el) => el.scrollTo({ left: el.clientWidth }));
  await expect(dialog.getByText('Photo 2 of 3')).toBeAttached();
  const cta = dialog.getByRole('button', { name: /select a size — ₹1,699/i });
  await expect(cta).toBeInViewport();
  await cta.click();
  await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '')).toMatch(/^Size /);
  await page.evaluate(() => (document.activeElement as HTMLElement).click());
  await dialog.getByRole('button', { name: /add to bag — ₹1,699/i }).click();
  await expect(page.getByRole('link', { name: /Shopping bag, 1 item/ })).toBeAttached();
});

test('product page layout, sizing, accordions, product questions and recommendations', async ({ page }, info) => {
  await page.goto('/products/midnight-slip-dress');
  await hydrated(page, 'ProductDetail');
  if (isDesktop(info.project.name)) {
    // Photography takes roughly 60–65% of the content width on desktop.
    const ratio = await page.evaluate(() => {
      const g = (document.querySelector('[data-pdp-gallery]') as HTMLElement).getBoundingClientRect().width;
      const i = (document.querySelector('[data-pdp-info]') as HTMLElement).getBoundingClientRect().width;
      return g / (g + i);
    });
    expect(ratio).toBeGreaterThan(0.55);
    expect(ratio).toBeLessThan(0.68);
  } else {
    await expect(page.getByRole('region', { name: 'Midnight Slip Dress photos' })).toBeVisible();
  }
  const panel = page.locator('[data-pdp-info]');
  await expect(panel.getByRole('navigation', { name: 'Breadcrumb' })).toContainText('Dresses & Jumpsuits');
  await expect(panel.getByRole('button', { name: 'Compare colours' })).toHaveCount(0); // no colour photography in the sample data
  await panel.getByRole('button', { name: 'Size guide' }).click();
  await expect(page.getByRole('dialog', { name: /Size guide/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await panel.getByRole('button', { name: 'Discover your size' }).click();
  const fit = page.getByRole('dialog', { name: 'Discover your size' });
  await hydrated(page, 'ProductDetail');
  await fit.getByLabel('Bust (in)').fill('35');
  await fit.getByLabel('Waist (in)').fill('28');
  await expect(fit.getByText('Suggested size:')).toContainText('M');
  await page.keyboard.press('Escape');
  for (const s of ['Product details', 'Shipping & returns', 'Reviews (0)', 'Ask a question']) await expect(panel.locator('summary', { hasText: s })).toBeVisible();
  await panel.locator('summary', { hasText: 'Ask a question' }).click();
  const form = panel.locator('[data-ask-form]');
  await form.getByLabel('Name').fill('Asha Tester');
  await form.getByLabel('Email').fill('asha@example.com');
  await form.getByLabel('Your question').fill('Is the slip dress lined, or is it sheer in daylight?');
  await page.waitForTimeout(2600); // people take a moment; instant submissions are treated as automated
  await form.getByRole('button', { name: 'Send question' }).click();
  await expect(panel.getByText('your question has reached our team')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'You May Also Like' })).toBeVisible();
  await expect(page.locator('[data-recommendations="related"] li')).toHaveCount(6);
  await page.goto('/products/satin-bias-skirt');
  const recent = page.locator('[data-recently-viewed]');
  await expect(recent.getByRole('heading', { name: 'Recently Viewed' })).toBeVisible();
  await expect(recent.getByRole('link', { name: 'Midnight Slip Dress' })).toBeVisible();
  await expect(recent.getByRole('link', { name: 'Satin Bias Skirt' })).toHaveCount(0);
});

test('homepage QR widget, trust section, In Her Words, support assistant and Careers', async ({ page }, info) => {
  await page.goto('/');
  const trust = page.locator('[data-trust-section]');
  await expect(trust.getByRole('heading', { name: 'Why People Choose Sassy Chic' })).toBeVisible();
  await expect(trust.getByRole('heading', { level: 3 })).toHaveText(['Considered Design', 'Easy Exchanges', 'Customer Support']);
  // In Her Words appears only once real collaboration videos are published (none in the sample data).
  await expect(page.getByRole('heading', { name: 'In Her Words' })).toHaveCount(0);
  await expect(page.getByText('Chic in Real Life')).toHaveCount(0);

  const qr = page.locator('[data-home-qr]');
  if (isTouch(info.project.name)) {
    await expect(qr).toBeHidden(); // phones only when switched on in admin
  } else {
    await expect(qr).toBeVisible();
    // Preview data: the client's Bold & Blend Android app.
    await expect(qr.getByRole('link')).toHaveAttribute('href', 'https://play.google.com/store/apps/details?id=com.b2c.boldandblend');
    await expect(qr).toContainText('Scan to get the Bold & Blend app on Android');
    const before = await qr.boundingBox();
    await page.mouse.wheel(0, 2400);
    await page.waitForTimeout(300);
    expect(await qr.boundingBox()).toEqual(before); // fixed in the viewport while scrolling
    await qr.getByRole('button', { name: 'Close QR code' }).click();
    await expect(qr).toHaveCount(0);
    await page.reload();
    await expect(page.locator('[data-home-qr]')).toHaveCount(0); // stays closed for this visit
  }
  await page.goto('/collections/all');
  await expect(page.locator('[data-home-qr]')).toHaveCount(0); // homepage only

  await hydrated(page, 'SupportLauncher');
  await page.getByRole('button', { name: /^Open Sassy Chic Concierge/ }).click();
  const assistant = page.getByRole('dialog', { name: 'Sassy Chic Concierge' });
  await expect(assistant.getByText('Welcome to Sassy Chic. How can we help you today?')).toBeVisible();
  await assistant.getByRole('button', { name: 'Shipping information' }).click();
  await expect(assistant.getByText(/free on orders above ₹2,999/)).toBeVisible();
  await assistant.getByRole('button', { name: 'Track your order' }).click();
  await assistant.getByLabel('Order number').fill('SC-2611ZZZZZZ');
  await assistant.getByLabel('Email or mobile used at checkout').fill('nobody@example.com');
  await assistant.getByRole('button', { name: 'Track order' }).click();
  await expect(assistant.getByRole('alert')).toContainText('could not find');
  await assistant.getByLabel('Type your question').fill('Is cash on delivery available?');
  await assistant.getByRole('button', { name: 'Send question' }).click();
  await expect(assistant.getByText(/Cash on delivery is available on eligible PIN codes/)).toBeVisible();
  await assistant.getByRole('button', { name: 'Close and end conversation' }).click();
  await expect(assistant).toHaveCount(0);

  await page.goto('/careers');
  await expect(page.getByRole('heading', { level: 1, name: 'Careers' })).toBeVisible();
  await expect(page.getByText('There are no open positions right now.')).toBeVisible();
  if (isDesktop(info.project.name)) {
    await page.getByRole('button', { name: 'More' }).click();
    await expect(page.getByRole('menu', { name: 'More' }).getByRole('menuitem', { name: 'Careers' })).toHaveAttribute('href', '/careers');
  }
});

test('floating widgets never overlap each other, sticky purchase controls or the cookie banner', async ({ page, browser }, info) => {
  await page.goto('/');
  await hydrated(page, 'SupportLauncher');
  const launcher = page.locator('[data-support-launcher]');
  await expect(launcher).toBeVisible();
  const qr = page.locator('[data-home-qr]');
  if (await qr.isVisible()) expect(overlap(await qr.boundingBox(), await launcher.boundingBox())).toBe(false);
  // Phones/tablets: the launcher moves above the sticky "Select a size" bar on product pages.
  await page.goto('/products/midnight-slip-dress');
  await hydrated(page, 'ProductDetail');
  if (!isDesktop(info.project.name)) {
    await page.mouse.wheel(0, 2200);
    const sticky = page.locator('div[data-sticky-cta]');
    await expect(sticky).toBeVisible();
    await expect(sticky.getByRole('button', { name: /select a size — ₹3,299/i })).toBeVisible();
    await page.waitForTimeout(400);
    expect(overlap(await sticky.boundingBox(), await launcher.boundingBox())).toBe(false);
  }
  // Until cookie consent is decided the banner owns the bottom of the screen; floating widgets step aside.
  const fresh = await browser.newContext({ viewport: page.viewportSize() ?? undefined, baseURL: info.project.use.baseURL });
  const p2 = await fresh.newPage();
  await p2.goto('/');
  await expect(p2.getByText('Your privacy, your choice')).toBeVisible();
  await hydrated(p2, 'SupportLauncher');
  await expect(p2.locator('[data-support-launcher]')).toBeHidden();
  await expect(p2.locator('[data-home-qr]')).toBeHidden();
  await p2.getByRole('button', { name: 'Essential only' }).click();
  await expect(p2.locator('[data-support-launcher]')).toBeVisible();
  await fresh.close();
});
