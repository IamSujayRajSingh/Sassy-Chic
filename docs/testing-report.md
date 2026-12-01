# Testing report

Run on 27 Nov 2026, Windows 11, Node 26, Chromium (Playwright 1.65), Temurin JDK 21 for the Firebase emulators (firebase-tools 15).

| Check | Command | Result |
| --- | --- | --- |
| Type check — storefront (135 files) + Cloud Functions | `npm run check` | ✅ 0 errors, 0 warnings |
| Lint (typescript-eslint) | `npm run lint` | ✅ 0 problems |
| Unit + service tests (Vitest) | `npm test` | ✅ 44 passed (3 files) |
| Functions bundle | `npm run functions:build` | ✅ type-checked, 190 KB ESM bundle; loads in Node and exports all 26 functions |
| Production build (Cloudflare adapter) | `npm run build` | ✅ |
| Wrangler deploy dry run | `npx wrangler deploy --dry-run` | ✅ Worker ≈1.4 MB (≈500 KB gzip), 158 assets, no extra bindings |
| End-to-end (Playwright on the production build in workerd via `astro preview`) | `npm run test:e2e` | ✅ 34 passed, 11 skipped by design, across 360 / 390 / 768 / 1024 / 1440 px |
| Firestore + Storage security rules (Emulator Suite) | `npm run test:rules` | ✅ 8 passed |
| Functions ↔ Firestore emulator integration | `npm run test:integration` | ✅ 1 passed (5 concurrent checkouts on 2 units → 2 succeed; expiry releases stock); Functions emulator loaded every HTTP/callable/trigger function (scheduled jobs are skipped by the emulator) |
| Live providers (Razorpay, Shiprocket, email, WhatsApp, Meta) | staging | ⚠️ **Not run** — no credentials or staging project yet |
| Real-device and Core Web Vitals measurement | — | ⚠️ Not measured |

## What the automated tests cover

**Service tests (in-memory Firestore-semantics database that also enforces read-before-write in transactions)** — `tests/services/commerce.test.ts`

- Browser-supplied prices are ignored; forged totals rejected (`aborted`).
- SASSY10 applied; unknown coupons rejected; per-customer limit enforced on the server even when the browser resubmits the code.
- Orders for out-of-stock variants rejected.
- **Concurrent checkouts:** 8 simultaneous orders for 3 units → exactly 3 succeed, no oversell.
- Expired reservations release stock and coupon usage; expiry is idempotent.
- Guest COD checkout commits stock; guest order access requires the token; another customer cannot read the order (same “not found” response).
- Idempotent order placement (retry returns the same order, stock deducted once).
- Order tracking requires matching contact details and hides the address.
- Payment marked paid only after signature + server confirmation; forged signature rejected; failed payment → retry → success.
- Razorpay webhook: invalid signature rejected; replay (same event id) ignored; duplicate event with new id settles nothing twice (stock deducted once).
- Payment arriving after reservation expiry when stock is gone → order cancelled, refund flagged, no oversell, no resurrection.
- Admin authorisation: customers denied; customer support can add notes but cannot refund.
- Full COD lifecycle: confirm → manual shipment → invalid transition rejected → in transit → delivered → COD collected → return request (duplicate request rejected) → approved → received (restocks) → refunded; over-refund rejected; audit entries written.
- Prepaid cancellation before shipment restocks and flags refund.

**Unit tests** — `tests/unit/*.test.ts`: money formatting and integer maths, URL filter parsing (unsafe values dropped), category/colour/size/price/availability filtering, sorting, pagination, prefix + SKU search, inventory invariants, state machines, coupon rules (limits, expiry, scope, first order, min order, caps), COD limit, GST slabs, Indian phone/PIN/address validation, attribution key allow-list, role permissions, markdown XSS escaping, QR visibility rule, IST business dates, sample-data integrity (16 styles, unique SKUs, distinct fabric copy), cart merge (no doubling), Razorpay HMAC cross-checked against Node/OpenSSL, Shiprocket status mapping incl. NDR/RTO, no fabricated delivery dates, private-route cache policy, JSON-LD without fake ratings and with script-safe escaping.

**Security rules (emulator)** — `tests/security/rules.test.ts`: public catalogue readable but not writable; products, variants, settings and coupons unreadable/unwritable by customers (prices and stock cannot be changed from the browser); customers read only their own orders, profile and addresses; nobody can grant themselves admin rights; Storage uploads only by verified media-role admins with valid image/video types and UUID names; private files denied.

**Emulator integration** — `tests/integration/functions.test.ts`: the shared checkout services running on real Firestore transactions — concurrent reservations never oversell and expired reservations release stock.

**End-to-end** — `tests/e2e/storefront.spec.ts` (each at 5 viewports unless noted)

- Homepage renders with the client’s navigation (desktop) or drawer (mobile/tablet), no page errors, no reviews section when no genuine reviews exist.
- Collection sort by price, size filter, price filter; faceted URLs are `noindex`.
- Search by name and by SKU (suggest API); empty state.
- Product page: size required, variant selection, add to bag (header count), wishlist; Product JSON-LD present without ratings.
- 404 status for missing product and collection.
- Guest COD checkout with cart persistence across reload, invalid coupon message, SASSY10 applied, test-mode banner, confirmation page, bag cleared (desktop + mobile 390).
- Prepaid checkout with the labelled demo gateway: simulated failure → retry → success → “Paid” (desktop).
- SEO and headers: robots blocks indexing in preview, sitemap includes products, Merchant feed has item groups, checkout is `no-store` + `noindex`, CSP and nosniff headers present, canonical URLs.
- Admin: Customer Support role hides Settings/Coupons; Super Admin adjusts stock (audit log entry appears); product creation rejected without a category, then created successfully.

## Manual checks performed

Visual review in the browser at 1440 px and 375 px: homepage sections, product page (gallery + purchase panel + accordions), cart, checkout → confirmation, admin dashboard, product editor, orders list. Fixed during review: Tailwind classes for newly created islands in dev, header count accessibility, quick-add overlay covering images on touch screens.

## Not yet verified

Live provider sandboxes, Firebase Auth phone/Google flows, App Check enforcement, Cloudflare production deployment, real-device performance and accessibility audit with assistive technology. These are listed in the [launch checklist](launch-checklist.md).

## Client revision 3 (1 Dec 2026)

| Check | Result |
| --- | --- |
| `npm run check` | ✅ 0 errors, 0 warnings (184 files) |
| `npm run lint` | ✅ 0 problems |
| `npm test` | ✅ 75 passed (5 files; 20 new revision 3 service/unit tests) |
| `npm run functions:build` | ✅ 219.7 KB; 28 exports incl. `askQuestion` |
| `npm run build` / `npm run build:firebase` | ✅ / ✅ |
| `npx wrangler deploy --dry-run` | ✅ 2,402 KB (558 KB gzip) |
| `npm run test:e2e` | ✅ 88 passed, 20 skipped by design, 0 failed — 360 / 390 / 768 / 1024 / 1440 / 1920 px (1920 added) |
| `npm run test:rules` | ✅ 10 passed |
| `npm run test:integration` | ✅ 1 passed (one earlier run logged a transient emulator discovery timeout; re-run loaded all 28 functions) |
| `migrate:revision-3` on the local emulator | ✅ dry run, apply (4 changes) and exact rollback |

Details, coverage and the bugs fixed during testing are in [client-revision-3-delta.md](client-revision-3-delta.md#5-test-results). Not yet verified: physical devices, a live Firebase project (staging), real product photos/videos.
