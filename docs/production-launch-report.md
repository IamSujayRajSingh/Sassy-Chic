# Production launch report — policy pages and launch preparation

_Date: 5 December 2026 · Branch: `policy-pages-launch-prep` (local, not pushed)_

> **Status: NOT DEPLOYED. The commercial launch is blocked.** The work below is implemented and tested locally. The launch gate (§19–20) fails on client-supplied information, credentials and authorisation. Nothing was pushed to `main`, no Firebase deploy was run, and no production data was changed. See [client-launch-requirements.md](client-launch-requirements.md).

## 1. Policy pages created or updated

| Route | Page | State |
|---|---|---|
| `/pages/about-us` | About Us: 7 editorial sections (hero, story, values, everyday categories/audiences, quality, what's next, contact) | Published default |
| `/pages/terms-and-conditions` | Terms & Conditions: 24 numbered sections, last updated 1 December 2026 | Published default |
| `/pages/shipping-and-returns-policy` | Shipping & Returns Policy: 4 "at a glance" items, 8 sections, closing note | Published default |
| `/pages/privacy-policy` | Privacy Policy: **draft only**. Returns 404 on deployed sites; local preview shows it with a "Draft" banner and `noindex` | Unpublished |

All three published pages share one layout (`src/components/policy/PolicyPage.astro`). It includes a breadcrumb, centred heading, intro, last-updated date, a sticky desktop table of contents, a collapsible mobile table of contents, numbered sections, scrollable tables, notice callouts, a contact card, a closing band and related-policy links. Anchor targets clear the sticky header. Styling uses the existing design tokens and font stacks (Domaine Display / TT Chocolates with current fallbacks). The fonts and colours in the reference HTML were **not** imported.

## 2. Reference files used

- `references/terms-and-conditions (3).html`
- `references/shipping-and-returns-policy.html`
- `references/about-us (3).html`

Only the text was used. The standalone HTML is not served or uploaded.

## 3. Original policy sections preserved

- **Terms:** all 24 sections, in the original order and wording. Values that also live in Settings (support email, return/exchange days, processing time, delivery estimates) are inserted through tokens, so the pages and checkout cannot disagree. Section 22, "Grievance Officer", shows only the fields configured in Settings. Until a name and designation are configured it shows the support email, never a placeholder.
- **Shipping & Returns:** all 8 sections. Kept as written:
  - the 7-day window counted from delivery;
  - exchanges for size/colour;
  - change-of-mind requests handled as exchanges;
  - the preference to report damage within 48 hours with unboxing evidence (a preference, not an absolute bar: staff review each case);
  - non-returnable categories;
  - the refund method.
- **About Us:** all seven sections. Category chips link only to collections that exist (`/collections/tops-shirts`, `dresses-jumpsuits`, `co-ord-sets`, `bottomwear`). The call to action links to `/collections/all`.

## 4. Updated business policy settings

These are defaults in `shared/settings.ts`. The migration applies them to existing projects.

| Setting | Before | After |
|---|---|---|
| `exchangeDays` | 15 | 7 |
| `returnDays` | 15 | 7 |
| `processingTimeText` | — | 1–3 business days |
| `metroDeliveryText` | 2–4 business days | 4–6 business days |
| `otherDeliveryText` | 4–7 business days | 6–8 business days |
| `changeOfMindRefunds` | (implicitly yes) | **No**: handled as exchanges |
| `returnPolicyVersion` | — | `2026-12-01` |
| `grievanceOfficer` | — | empty fields (client must supply) |
| `contact.email` | empty | info@sassychic.co.in (as named in the Terms/Shipping references; see the discrepancy in the client requirements) |

**Not changed:** shipping fees, the free-shipping threshold, prices, coupons, COD rules.

**Policy versioning:** every new order stores a `returnPolicy` snapshot. Orders placed before this change have no snapshot and keep the old terms (`LEGACY_RETURN_POLICY`: 15/15 days, change-of-mind refunds allowed). Customers therefore keep the rights they had when they ordered.

**Backend rules:** `shared/services/orders.ts` `requestReturn`:
- requires a delivered order;
- counts the window from `deliveredAt` using the order's snapshot;
- rejects change-of-mind refunds when the snapshot disallows them;
- accepts a new `issue` type (damaged/defective/incorrect) with no time bar, so staff can review late reports.

## 5. Outdated policy references corrected

- **15-day windows → 7 days:** product page chip and accordion, announcement bar and marquee ("Exchanges within {exchangeDays} days" replaces "Easy Returns"), contact/FAQ answers, support assistant answers, account return form help text, and `docs/requirements.md` / `docs/client-requirements.md`.
- **Delivery estimates:** now 4–6 / 6–8 business days plus 1–3 processing days, and described as estimates (no guaranteed dates).
- **Links:** every `/policies/*` and `/about` link now goes to the canonical `/pages/*` routes. This covers sign-in, newsletter, consent banner, checkout footer, More menu, footer, product Q&A, support panel, support admin and the assistant responder.
- **Legacy URL redirects (301):** `/about`, `/about-us`, `/terms`, `/terms-and-conditions`, `/policies/terms`, `/shipping`, `/returns`, `/shipping-and-returns`, `/shipping-and-returns-policy`, `/pages/shipping-and-returns`, `/policies/shipping`, `/policies/returns` (→ `#returns-policy`), `/privacy`, `/privacy-policy`, `/policies/privacy`.

## 6. Demo content removed or unpublished

- **"In Her Words" videos:** the development placeholder videos and their "placeholder" notices and badges are gone. The section stays hidden until a real, published, non-placeholder video exists (`publishedVideos` and `VideoSection`).
- **Careers:** the placeholder introduction line is removed.
- **Privacy Policy:** kept as an unpublished draft; it is not linked publicly until approved.
- **Demo data audit (dry run):** `npm run migrate:policies` defaults to a dry run. It reports every change and every skip, and only changes values that still match the previous default. It never deletes documents, products, orders or customers. It was **not run** against any Firebase project (no authorisation; no staging project — see §10).
- **Still present (sample data):** the sample catalogue and photography remain while the deployment runs in `PUBLIC_DATA_MODE=preview`. They are replaced through Admin / CSV import once the real catalogue arrives. The seeder refuses non-`demo-*` projects.

## 7. Development messages removed

- **Contact page:** removed "Our customer care details will appear here once confirmed by the brand."
- **Video section:** placeholder notices removed.
- **Error message:** the generic backend error now reads "We couldn't complete your request. Please try again or contact customer support." Internal codes and stack traces are never shown.
- **Kept on purpose, shown only in preview/test mode:** the top "Development preview" bar, the checkout "Test mode" notice, the demo payment dialog, and the demo-account notes in sign-in and admin. They appear only when `PUBLIC_DATA_MODE=preview`, emulators are on, or Razorpay keys are `rzp_test_…`. They disappear in production (`firebase` mode, live keys). Removing them while the site runs on sample data would mislead visitors.

## 8. Files created

- `shared/policy.ts`: routes, redirects, token filling, section rendering, grievance/contact widgets.
- `shared/policy-content.ts`: client policy text and the privacy draft.
- `shared/migrations/policies-2026-12.ts`: migration plan, apply and rollback.
- `scripts/migrate-policies.ts`: the migration CLI.
- `src/pages/pages/[slug].astro`: the brand and policy route.
- `src/components/policy/PolicyPage.astro`, `AboutPage.astro`, `Breadcrumbs.astro`, `RelatedPolicies.astro`: page components.
- `src/components/admin/PageEditor.tsx`: the admin page editor.
- `tests/services/policies.test.ts` (16 tests) and `tests/e2e/policies.spec.ts` (5 tests × 6 viewports).
- `docs/production-launch-report.md` and `docs/client-launch-requirements.md`.
- The three reference HTML files, committed for traceability.

## 9. Files modified

- **Shared:** `shared/{types,settings,markdown,sample-data,support,schemas}.ts`, `shared/services/{admin,api,catalogue,checkout,orders,seed}.ts`.
- **Storefront:** `src/middleware.ts`, `src/layouts/BaseLayout.astro`, `src/pages/sitemap.xml.ts`, `src/pages/products/[slug].astro`, `src/pages/api/support.ts`, `src/lib/api/firebase-backend.ts`, `src/lib/catalogue/preview-source.ts`, `src/lib/support/responder.ts`, `src/styles/global.css`.
- **Components:** `src/components/{account/AccountApp,account/SignIn,admin/Pages,admin/Returns,admin/SettingsView,admin/SupportAdmin,home/VideoSection,navigation/MoreMenu,products/AskQuestion,products/ProductDetail,support/SupportPanel,ui/ConsentBanner,ui/ContentPage,ui/NewsletterForm}`.
- **Config, tests and docs:** `firestore.indexes.json`, `package.json`, `tests/services/{commerce,revision2}.test.ts`, `tests/e2e/{storefront,revision3}.spec.ts`, `docs/requirements.md`, `docs/client-requirements.md`.
- **Deleted:** `src/pages/about.astro` and `src/pages/policies/[slug].astro`, replaced by `/pages/*` and redirects.

## 10. Firebase changes

**New collections**, all server-only under the existing deny-by-default `firestore.rules` and written only by Functions/Admin SDK:
- `pageDrafts/{slug}`;
- `pageRevisions/{id}` (append-only publication history);
- `migrations/policies-2026-12` (backup used for rollback).

**Index:** `pageRevisions` (`slug` ASC, `publishedAt` DESC), added to `firestore.indexes.json`. Not deployed.

**Settings fields:** see §4.

**Not deployed.** Run the migration with a dry run first, on staging first:

```
npm run migrate:policies -- --project <staging-project-id>            # dry run: prints the plan
npm run migrate:policies -- --project <staging-project-id> --apply    # writes, with backup
npm run migrate:policies -- --project <staging-project-id> --rollback # restores the backup
```

Production use requires the client's written approval.

**Infrastructure observations:**
- `.firebaserc` maps both `default` and `staging` to `sassy-de13e`, so there is **no separate staging project**.
- The `catalogue` Cloud Function URL returns 404 (Functions not deployed).
- App Check site key not configured.

## 11. Admin dashboard changes

- **Admin → Pages:**
  - lists published pages, drafts and defaults;
  - the new Page Editor covers intro, effective date, at-a-glance, sections markdown, closing band, the About fields and SEO;
  - live preview uses the storefront renderer;
  - **Save draft** and **Publish** (with confirmation); **Discard draft**; **Publication history**.
- **Permissions:**
  - publishing a policy page requires `settings:write` (Super Admin) and an effective date;
  - content containing placeholders (`[insert…]`, "lorem ipsum", "placeholder", TBC/TODO) is rejected;
  - every action is audit-logged.
- **Admin → Settings:**
  - Grievance Officer card with a red "launch blocker" banner while the name or designation is missing;
  - processing time;
  - change-of-mind refunds (default: exchanges only);
  - return policy version;
  - WhatsApp validity hint.
- **Admin → Returns:** shows the new "Damaged, defective or incorrect" request type.

## 12. Security checks

- **Markdown renderer:** escapes HTML. `safeHref` allows only http(s), mailto, tel, relative and `#` links; `javascript:` is rejected. Tests cover `<script>` and `javascript:` payloads.
- **Rules and imports:** no changes to `firestore.rules` or `storage.rules`. No `firebase-admin` import in `src/`.
- **Logging:** no request bodies, tokens or personal data are logged by the new code.
- **Drafts:** cannot be read by the public. Deployed sites never serve drafts, and the sitemap excludes them.
- **Server-side checks:** grievance and settings inputs reject placeholders. Publishing is role-checked on the server.
- **Live headers (hosted preview):** HSTS, a strict CSP, `frame-ancestors 'none'` and `x-robots-tag: noindex` are present.
- **Secrets:** `.env` is excluded from the commit. No secrets are printed in this report.

## 13. Functional test results

| Suite | Result |
|---|---|
| `npm run check` (astro check + Functions tsc) | ✅ 0 errors |
| `npm run lint` | ✅ |
| `npm test` (Vitest, 6 files) | ✅ 91 / 91 passed |
| `npm run test:e2e` (Playwright, 6 viewports, production build via `astro preview`) | ✅ 118 passed, 0 failed, 20 skipped (viewport-specific, by design). The first run had 12 failures, all from two older tests that expected the development placeholder videos. Those tests now assert that the section stays hidden until real videos are published. |

**Manual checks (local dev server):**
- the four `/pages/*` routes return 200 (privacy as a labelled draft in preview only);
- every legacy URL returns 301 to its canonical route;
- `/pages/nope` returns 404;
- the sitemap includes About, Terms and Shipping, and excludes Privacy;
- there is no "15 days", "Easy Returns", unfilled `{token}` or placeholder text on the home, product, contact, FAQ and policy pages;
- the Terms grievance section shows only the support email;
- the contact FAQ shows "processed within 1–3 business days".

**Not run:** the emulator suites (`test:rules`, `test:integration`). No rules changed, and the new admin services are covered by the MemoryDb unit tests.

## 14. Responsive test results

The policy pages were checked at **360, 390, 768, 1024, 1440 and 1920 px**: no horizontal overflow (`scrollWidth ≤ clientWidth`).
- **Mobile and tablet:** the table of contents collapses into a disclosure; the at-a-glance box shows 2×2.
- **1024 px and up:** the table of contents is sticky in a left column; the at-a-glance box shows 1×4.
- **All widths:** anchor jumps land just below the 72 px sticky header, and wide tables scroll inside `.table-scroll`.

The Playwright policy spec repeats these checks at all six viewports.

## 15. Production build results

`npm run build` (Astro 7, Cloudflare adapter): ✅ completed with no errors (server built in ~5 s). The App Hosting build (`npm run build:firebase`) uses the same source and was not run separately.

## 16. Git commit details

- **Branch:** `policy-pages-launch-prep`, created from `main` at `af5aa84`.
- **Commit:** `ff82cff`, `feat: add official policy pages and prepare Sassy Chic production launch` (62 files).
- **Not pushed.** App Hosting has **automatic rollouts on `main`**, and the public domain serves that backend. Merging or pushing to `main` would publish to www.sassychic.co.in. That requires client authorisation (AGENTS.md).

## 17. Hosting deployment status

**Not deployed.** The current live build is the earlier revision-3 preview.

| Host | Current state (checked 5 Dec 2026) |
|---|---|
| `https://sassychic--sassy-de13e.asia-southeast1.hosted.app` | 200; preview build (sample catalogue, demo checkout), `noindex`; `/pages/terms-and-conditions` returns 404 because these changes are not deployed |
| `https://www.sassychic.co.in` | 200, served by the same App Hosting backend (preview build, `noindex`, canonical points at hosted.app) |
| `https://sassychic.co.in` | 200 (no redirect to www yet) |
| `https://asia-south1-sassy-de13e.cloudfunctions.net/catalogue` | 404 (Functions not deployed) |

## 18. Production website URL

The intended URL is **https://www.sassychic.co.in**. It is **not a live commercial store**: it currently shows the development preview build, without these policy pages.

## 19. Known limitations

- **Launch gate fails:**
  - Grievance Officer name and designation missing;
  - Privacy Policy unapproved;
  - shipping-timeline ambiguity;
  - no real catalogue or photography;
  - no Razorpay, Shiprocket or email credentials;
  - Functions not deployed;
  - no staging project;
  - App Check not registered;
  - `PUBLIC_DATA_MODE=preview` and `PUBLIC_NOINDEX=true`;
  - no production authorisation.
- **Support email discrepancy:** support@ (About reference) vs info@ (Terms/Shipping references). info@ is used everywhere until the client confirms.
- **Privacy draft and the law:** the DPDP Rules 2025 obligations are phased, and secondary sources disagree on the exact dates, so legal review must confirm them against the Gazette. The draft states no retention periods.
- **Typography:** licensed fonts are not yet supplied; fallbacks are in use.

## 20. Outstanding client requirements

See [client-launch-requirements.md](client-launch-requirements.md): 30 items with priorities, plus a finished-vs-blocked table.

## 21. Rollback instructions

- **Code:** the work is on its own branch. If it is ever merged and deployed, roll back in Firebase console → App Hosting → `sassychic` → Rollouts → choose the previous successful rollout → **Roll back**, or `git revert` the merge commit and push.
- **Data:** `npm run migrate:policies -- --project <id> --rollback` restores every document the migration touched from `migrations/policies-2026-12`, and removes documents it created.
- **Published page edits:** Admin → Pages → Publication history shows every published version. To roll back, re-save an earlier version as a draft and publish it.
- **Indexes:** the added `pageRevisions` index is harmless to leave. Remove it from `firestore.indexes.json` and redeploy indexes if needed.
