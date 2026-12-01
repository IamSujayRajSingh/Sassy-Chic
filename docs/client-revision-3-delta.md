# Client revision 3 — delta report

Source: `references/sassy changes 30.11.docx` (30 November), compared with `references/sassy changes 2.docx`.
Pages 1–3 and 11–13 of the new document repeat revision 2 (typography, hero, section names, occasion edits, editorial tiles, marquee, cookie wording, announcement bar, newsletter, footer, social links, video section). Those items were already implemented and **were not changed**. This revision covers only the new instructions on pages 4–10 and 14–16.

**Status:** implemented and tested locally (preview data mode and the production build). Nothing has been deployed, no Firestore data has been changed, and the content migration has not been run against any Firebase project.

## 1. New requirements and status

| # | Requirement (reference page) | Status | Where |
| --- | --- | --- | --- |
| 1 | Alternating editorial listing grid: 4 · 2 + large tile (right) · large tile (left) + 2 · 4, repeating (pp. 4–5) | ✅ Done | `shared/merchandising.ts` (`editorialRows`), `ProductGrid.astro`, `EditorialTile.astro` |
| 2 | Desktop hover: hover image, previous/next arrows, photo position marks, Quick View button (pp. 6–7) | ✅ Done | `ProductCard.astro`, `src/scripts/card-actions.ts`, `global.css` |
| 3 | Desktop Quick View (p. 7) | ✅ Done | `QuickViewRoot.tsx`, `QuickViewDialog.tsx` |
| 4 | Mobile cards with “+” and mobile Quick View: swipe gallery, arrows, position, sticky “SELECT A SIZE — ₹…” → “ADD TO BAG — ₹…” (pp. 8–10) | ✅ Done | same, plus `SwipeGallery.tsx` |
| 5 | Mobile collection header: item count + “Filter & Sort” (p. 8) | ✅ Done | `FilterBar.tsx` (revision 2 filter tags kept) |
| 6 | Recently Viewed and You May Also Like, three-column grid with title and price (p. 5) | ✅ Done | `RecentlyViewed.tsx`, `RecommendationGrid.astro`, `rankRelated` |
| 7 | One fixed QR code on the homepage only, lower left, closable (p. 6) | ✅ Done — **off until a real destination is set** | `HomeQr.astro`, `src/lib/qr.ts` |
| 8 | Product page with extra-large photography (~62% width), sticky information panel (p. 11) | ✅ Done | `ProductDetail.tsx`, `src/pages/products/[slug].astro` |
| 9 | 4–5 photographs and one motion video per product (p. 11) | ✅ Supported — **client photos/videos pending** | `ProductVideoPlayer.tsx`, `ProductVideoEditor.tsx`, `MediaManager.tsx` |
| 10 | Information panel order: breadcrumb, title, rating, price, offer, colours + Compare colours, sizes + Discover your size + Size guide + model info, Select a size / Add to bag, About, accordions (p. 12) | ✅ Done | `ProductDetail.tsx` |
| 11 | Compare colours (p. 12) | ✅ Done — appears automatically once two colours have their own photographs | `CompareColours.tsx`, `canCompareColours` |
| 12 | Discover your size using Find Your Fit and the product's own size chart (p. 12) | ✅ Done | `DiscoverSize.tsx` (reuses `FitFinder`) |
| 13 | “Select a size” / “Add to bag” primary button (p. 12) | ✅ Done (Buy now kept) | `ProductDetail.tsx` |
| 14 | About + Product Details / Shipping & Returns / Reviews / Ask a Question (p. 12) | ✅ Done | `ProductDetail.tsx`, `AskQuestion.tsx`, `shared/services/support.ts` |
| 15 | Product Questions in admin (p. 12) | ✅ Done | Admin → Customer questions (`Questions.tsx`) |
| 16 | Floating branded support assistant “Sassy Chic Concierge” with quick actions (pp. 14–15) | ✅ Done — rule-based (no AI service) | `SupportLauncher.tsx`, `SupportPanel.tsx`, `src/lib/support/responder.ts`, Admin → Support assistant |
| 17 | Why People Choose Sassy Chic, three pillars, above the collaboration section (p. 15) | ✅ Done (revision 2 trust section enhanced and enabled) | `TrustSection.astro`, sample data, migration |
| 18 | Collaboration section copy → THE FEATURE · In Her Words · Creators and collaborators, styled with Sassy Chic. (p. 16) | ✅ Done (layout, videos, admin unchanged) | sample data, migration |
| 19 | Careers in the More menu + `/careers` page (p. 16) | ✅ Done — no vacancies invented | `MoreMenu.tsx`, `src/pages/careers.astro` |

### How each feature behaves

**Editorial grid.** Collections get a *Grid layout* setting (Regular / Editorial). Regular keeps the previous behaviour, so existing collections are unchanged. In the editorial layout, rows two and three of every four carry a two-column campaign tile: right, then left, unless the admin forces a side. A tile appears only when at least two products remain for its row, so the grid never has gaps. Tiles are placed by overall product position (4 and 6 fill page 1, 16 and 18 page 2…). They never count as products: the item count, filters, sorting and pagination are unchanged. Filtered or re-sorted listings use the plain grid. On phones a tile spans both columns. An invisible 3:4 spacer makes the tile's photograph exactly as tall as the cards beside it (verified: 449 px vs 449 px at 1440 px).

**Product cards.** Only the primary photo loads with the page. The hover image (chosen in admin, default: second photo) loads the first time a mouse reaches the card. Browsing with the arrows loads one photo at a time. The arrow buttons sit outside the product link, so they never open the product page. On touch screens there is no hover; a circular “+” opens Quick View. The phone card shows title, price, MRP + discount, “+ N more colours” and the store promotion (Settings → product page promotion).

**Quick View.** One lazily loaded dialog per page, using live catalogue data:

- photos with arrows, position and thumbnails
- price, MRP and discount for the selected variant
- colours, and sizes with sold-out sizes disabled
- stock state, Size guide (fetched on demand) and View full details

It uses the existing cart store, closes with Escape or the close button, locks background scrolling, keeps the page's scroll position, and returns focus to the card. It has loading and error/retry states. On phones it fills the screen with a sticky action button. Pressing “Select a size” moves focus to the first available size.

**Product page.**

- *Desktop:* photos are stacked full-width at 3:4, about 62% of the width (tested at 55–68% across 1024/1440/1920 px). The information panel is sticky and scrolls on its own, so nothing is hidden.
- *Phones/tablets:* a full-width swipe gallery and a sticky “Select a size — ₹…” / “Add to bag — ₹…” bar. As in the reference, the bar shows whenever the main purchase button is off screen, and the page gets bottom padding so it never covers content.
- *Motion video:* sits after the first photo. It shows its poster first; the file loads only when play is pressed (`preload="none"`). Playback is muted and inline, with play/pause and mute controls; it pauses when scrolled away and never autoplays with sound. A video without a poster is not shown.
- *Zoom:* the full-screen zoom is kept.
- *Unchanged:* PIN code delivery check, COD information, Buy now and wishlist.

**Compare colours.** This uses only photographs uploaded for a colour: variant photos, or product photos tagged with that colour. Images are never recoloured. The link is hidden until at least two colours have photographs. The sample catalogue has none, so it is hidden in the preview. Selecting a colour updates the gallery, prices, sizes and stock.

**Discover your size.** This is the revision 2 size finder, limited to the product's own size chart and the sizes it is actually made in. It shows the product's fit note and model information. When no chart is linked, it offers the measuring guide instead of guessing. No XXL stock is added; XXL appears only if a real variant exists.

**You may also like.** Order:

1. administrator picks (new “You may also like” card on the product editor)
2. the same category
3. shared collections
4. complementary styles (another category for the same occasion)

Products come from one indexed query each, and only published products are eligible. Phones show a swipeable row.

**Recently viewed.** Stored on the shopper's device only, never sent to analytics. The list is most-recent-first, without duplicates and without the current product. Prices are fetched live. Unpublished or deleted products drop out automatically, and shoppers can clear the history.

**Ask a question.** Saves to `productQuestions`, with the product and (optionally) the selected colour and size. Spam protection:

- a honeypot field and a minimum fill time — automated submissions get the normal reply but nothing is stored
- a link limit
- de-duplication: the same email, product and question are stored once
- a per-client rate limit of 3 per minute (`askQuestion` callable, App Check as for all callables)

Contact details are never readable from browsers. Staff see them in Admin → Customer questions, reply by email or WhatsApp, add internal notes and mark questions open or resolved (permissions: `customers:read` / `customers:write`).

**Support assistant.** A lower-right launcher with the Sassy Chic monogram (or an uploaded logo). It appears on storefront pages, not checkout or admin. Its code and settings load only when opened. Minimise keeps the conversation; close ends it.

The six quick actions use existing features:

- **Track your order:** the existing order-number + email/phone lookup, so customers cannot see others' orders.
- **Return & exchange and Shipping information:** answers built from live settings.
- **Find your fit.**
- **Product questions:** opens the product page's form when on a product.
- **Contact customer support:** the configured channels plus a message form.

Typed questions are answered in this order: published FAQs (admin FAQs plus the existing Contact & FAQs page), then live policy answers, then catalogue search. Anything else goes to a person. It is labelled “Automated help”, never changes orders or approves refunds, and does not call any paid AI service. `SupportResponder` in `src/lib/support/responder.ts` is the place to plug in an approved provider later.

**QR widget.** Fixed to the lower left on the homepage only. It is not part of the shared layout, so it disappears on every other page. It is generated on the server from the configured destination (no client-side QR library), or uses an uploaded image. It can be closed for the visit, and shows on phones only if enabled.

It is shown only when switched on with an https destination. The caption may mention an app (“Download our app”) only when the destination is an App Store, Google Play or app smart link; the server rejects anything else. It stays **off** in Firebase projects until the client supplies a destination. The local preview shows it pointing at the store homepage, for review only.

**Floating widgets.**

- The QR (left) and assistant (right) never overlap.
- Both hide while the cookie banner or any dialog is open.
- On product pages the assistant moves above the phone sticky purchase bar.
- Neither is shown on checkout.

This is covered by an automated test at every viewport.

## 2. Files

**Created**

- Shared logic:
  - `shared/merchandising.ts`: grid rows, card images, colour options, related ranking
  - `shared/support.ts`: assistant defaults, FAQ matching, policy answers
  - `shared/services/support.ts`: product questions, support settings
  - `shared/migrations/revision-3.ts`
- Scripts: `scripts/migrate-revision-3.ts`
- Storefront components:
  - Grid and cards: `src/components/products/{EditorialTile.astro, RecommendationGrid.astro}`
  - Quick View: `src/components/products/{QuickViewRoot, QuickViewDialog}.tsx`
  - Gallery and video: `src/components/products/{SwipeGallery, ProductVideoPlayer, SizeGuideTable}.tsx`
  - Product page tools: `src/components/products/{CompareColours, DiscoverSize, AskQuestion}.tsx`, `src/components/products/useVariantSelection.ts`
  - Shared UI: `src/components/ui/{Dialog.tsx, useDialog.ts}`
  - Assistant: `src/components/support/{SupportLauncher, SupportPanel}.tsx`
  - Homepage: `src/components/home/HomeQr.astro`
- Storefront libraries and routes:
  - `src/lib/qr.ts`, `src/lib/support/responder.ts`, `src/stores/quickview.ts`
  - `src/pages/api/{size-guide, support}.ts`, `src/pages/careers.astro`
- Admin: `src/components/admin/{Questions, SupportAdmin, ProductVideoEditor}.tsx`
- Tests: `tests/services/revision3.test.ts`, `tests/e2e/revision3.spec.ts`
- Docs: this report

**Modified**

- Shared:
  - `shared/{types, schemas, settings, sample-data}.ts`
  - `shared/services/{catalogue, admin, api, seed}.ts`
- Functions: `functions/src/{callables, index}.ts`
- Storefront pages and layout:
  - `src/layouts/BaseLayout.astro`
  - `src/pages/{index, search, sitemap.xml}.ts/astro`
  - `src/pages/collections/[slug].astro`, `src/pages/products/[slug].astro`
- Storefront components:
  - `src/components/products/{ProductCard.astro, ProductGrid.astro, ProductDetail.tsx, RecentlyViewed.tsx}`
  - `src/components/collections/FilterBar.tsx`, `src/components/home/{Sections, TrustSection}.astro`
  - `src/components/navigation/MoreMenu.tsx`, `src/components/ui/{ConsentBanner.tsx, ContentPage.astro}`
- Storefront scripts, styles and data:
  - `src/scripts/card-actions.ts`, `src/styles/global.css`
  - `src/lib/api/preview-backend.ts` (demo database key `sc_preview_db_v4`), `src/lib/catalogue/preview-source.ts`
- Admin: `src/components/admin/{AdminApp, Products, MediaManager, Collections, Homepage, MessagesEditor, Pages}.tsx`
- Config and tests:
  - `firestore.indexes.json`, `package.json` (+ `qrcode-generator`, `migrate:revision-3`), `playwright.config.ts` (+1920 px)
  - `tests/e2e/storefront.spec.ts`, `tests/security/rules.test.ts`, `tests/services/revision2.test.ts`
- Docs: `docs/{admin-user-guide, database-schema, launch-checklist, testing-report}.md`, `README.md`

**Dependency added:** `qrcode-generator` (MIT, no dependencies). Used on the server for the homepage QR and in the admin preview; it is not shipped to shoppers' browsers.

## 3. New admin controls

| Where | Control |
| --- | --- |
| Products → Images | Choose the **hover image**, ★ make any image primary, **replace** an image (keeps alt text/colour), reorder, delete, alt text, colour tag, image type (front/back/side/detail/fabric/styling) |
| Products → Motion video | Upload MP4/WebM (≤ 40 MB) or paste a URL, poster image (required), description, remove |
| Products → You may also like | Hand-pick up to 12 products, reorder, remove |
| Collections → collection | Grid layout (Regular / Editorial); per tile: image, campaign headline, description, CTA label, CTA destination, product position, side (auto/left/right); up to 24 tiles |
| Homepage & banners → Homepage QR widget | On/off, show on phones, destination URL, supporting text (app wording validated), automatic code or uploaded image, live preview |
| Homepage & banners → Trust pillars | Heading, subline, pillar titles/descriptions, icon per pillar, order, visibility (existing section editor) |
| Support assistant (new) | On/off, name, launcher logo, welcome message, quick actions (labels, order, visibility), FAQs (question, answer, keywords, link), support email/phone/WhatsApp/hours, human-support page |
| Customer questions (new) | List open/resolved/all, product + variant, contact details, reply by email/WhatsApp, internal note, resolve/reopen |
| Pages & size guides | Careers appears with a **Create** button until saved (the site shows the default copy meanwhile) |

## 4. Firebase changes (all backward compatible)

| Path | Change |
| --- | --- |
| `products/{id}` → `publicProducts/{id}` | Optional `video { url, posterUrl, alt, width?, height? }`, optional `relatedProductIds[]`; `media[].hover` (optional). Records without them work unchanged. |
| `collections/{id}` | Optional `gridLayout` (`regular` default); `gridBanners[]` gains optional `description` and `side` |
| `settings/store.qr` | Gains `mode` (`auto`/`image`) and `showOnMobile`; existing image QR records default to `image` |
| `settings/support` (new doc) | Assistant settings (defaults applied when missing) |
| `productQuestions/{q_hash}` (new collection) | Shopper questions/messages: name, email, phone, question, product/variant snapshot, source, status, note, timestamps, resolvedBy |
| `pages/careers` (new doc, optional) | Careers page; the site shows default copy until it exists |
| `migrations/revision-3` (new doc) | Backup written by the migration for rollback |
| `firestore.indexes.json` | New composite index `productQuestions (status ASC, createdAt DESC)` |

Videos and images are stored in Cloud Storage (`public-media/products/…`); only URLs are stored in Firestore.

**Security rules:** `firestore.rules` and `storage.rules` are **unchanged**. Deny-by-default already keeps `productQuestions`, `settings/support` and `migrations` server-only (new rules test added). The existing Storage rules already allow MP4/WebM ≤ 40 MB and images ≤ 10 MB in `public-media/products` for verified media editors only.

**Content migration** (`npm run migrate:revision-3 -- --project <id>`, dry run by default; `--apply`; `--rollback`):

- updates the collaboration copy and the trust section only where they still hold the revision 2 defaults
- creates `pages/careers` and `settings/support` if missing
- backs up every affected document first; `--rollback` restores them exactly
- skips content an admin has customised, and refuses to run twice without a rollback

**Not run against any project.**

## 5. Test results

Run on 1 Dec 2026 (Windows 11, Chromium/Playwright 1.65, Temurin JDK 21 for the emulators). All commands were executed; nothing below is assumed.

| Check | Result |
| --- | --- |
| `npm run check` (Astro + Functions types) | ✅ 0 errors, 0 warnings (184 files) |
| `npm run lint` | ✅ 0 problems |
| `npm test` (unit + service) | ✅ 75 passed — 20 new in `tests/services/revision3.test.ts` |
| `npm run functions:build` | ✅ 219.7 KB bundle; loads in Node with 28 exports including `askQuestion` |
| `npm run build` (Cloudflare) | ✅ |
| `npx wrangler deploy --dry-run` | ✅ 2,402 KB / 558 KB gzip |
| `npm run build:firebase` (App Hosting) | ✅ |
| `npm run test:e2e` (production build in workerd) | ✅ **88 passed, 20 skipped by design** (hover-only vs phone-only tests), 0 failed — 6 viewports: 360, 390, 768, 1024, 1440, 1920 px |
| `npm run test:rules` (emulator) | ✅ 10 passed (1 new: questions, support settings and migration backups are server-only) |
| `npm run test:integration` (emulator) | ✅ 1 passed. The first run logged a one-off 10 s timeout while the Functions emulator discovered functions (the test still passed); the re-run loaded all 28 definitions, including `askQuestion`. |
| Migration on the local emulator | ✅ fresh seed → no changes planned. After resetting content to revision-2 defaults: `--apply` made 4 changes, `--rollback` restored all 4 exactly. |

**Unit/service tests cover:**

- **Editorial grid:** row pattern, gaps, forced sides, later pages, image-less tiles.
- **Product media and compare:** hover-image choice, colour galleries, Compare colours only with real photos.
- **Recommendations:** admin picks, category/occasion ranking, unpublished products excluded.
- **Product save:** video, hover image and related picks validated and projected; records without them still work.
- **Editorial collection save:** permission checks.
- **QR:** visibility rules, the app-wording check, server rejection, SVG generation.
- **Product questions:** de-duplication, honeypot, timing, link limit, bad input, staff-only access, resolve flow.
- **Assistant:** FAQ matching (store and Contact-page FAQs), escalation, live policy answers, admin permissions, disabled state, merging stored quick actions.
- **Migration:** plan, apply, idempotency, refusal to double-apply, exact rollback, customised-content skip.

**Browser (Playwright) tests cover:**

- **Editorial grid:** order PPPPPPTTPP, tiles aligned with the cards (±2 px), right/left on desktop, plain grid when re-sorted, counts unchanged.
- **Desktop card:** hover arrows, photo browsing without navigation.
- **Desktop Quick View:** opens; “Select a size — ₹3,299” prompts for a size; adds to the bag; closes; the page position is kept; Escape works; scroll lock is released.
- **Phone Quick View:** “+” opens it; swipe shows photo 2 of 3; the sticky “Select a size — ₹1,699” focuses the sizes; adds to the bag.
- **Product page:**
  - photos take 55–68% of the width on desktop
  - breadcrumb, Size guide and Discover your size (suggests M from the product chart)
  - the four accordions; Ask a question submits
  - You May Also Like shows 6; Recently Viewed shows the previous product
- **Homepage:**
  - trust pillars and In Her Words copy
  - QR fixed while scrolling, closable for the session, absent on other pages and on phones
  - assistant shipping answer, secure order lookup (unknown order refused), FAQ answer
  - Careers page and More-menu link
- **Floating widgets at every size:** QR/launcher never overlap; the launcher stays clear of the sticky phone bar; both hide behind the cookie banner until consent is chosen.
- **Existing suites:** all revision 1/2 tests pass. The product-page test was updated for the new “Select a size” button.

**Bugs found and fixed during testing:**

- A portrait tile image stretched its row (tiles now sized by a 3:4 spacer).
- Recently Viewed never loaded: a `client:visible` island with no initial markup is never observed. It now uses `client:idle`.
- Screen-reader price labels escaped the phone carousels and made product pages 1,389 px wide on phones (items now positioned).
- The header was 8 px too wide at 360 px (gap reduced on phones; this predated revision 3).
- The phone sticky bar did not appear after a fast scroll past the purchase button; it now shows whenever that button is off screen, as in the reference.
- Quick View's size prompt and focus return could scroll the page behind; the dialog now scrolls only itself and restores the page position.

**Checked in the browser (dev server, desktop 1440 px and phone 375 px):**

- **Listing:** editorial grid, card hover/arrows, desktop and phone Quick View.
- **Product page:** layout, Discover your size, Ask a question, You May Also Like, Recently Viewed.
- **Motion video:** checked with a temporary local test clip, removed afterwards. Nothing downloads before play, it plays muted and inline, mute and pause work, and it sits after the first photo.
- **Homepage:** QR widget (fixed, dismissible, homepage-only), trust section, In Her Words.
- **Assistant:** quick actions, order lookup, FAQ answer, product search, message form, minimise.
- **Admin:** Customer questions (resolve), Support assistant, product hover image + recommendations saved, editorial collection saved, Homepage QR widget card.

## 6. Hosting compatibility

- **Stack and builds:** stack, adapters and build commands are unchanged (`npm run build` for Cloudflare Workers, `npm run build:firebase` for Firebase App Hosting). No new environment variables or bindings.
- **New public endpoints:** `/api/size-guide` and `/api/support` serve public, non-personal data with short cache lifetimes. `/api/products` (already present) feeds Quick View and Recently viewed.
- **Private data:** customer data never goes through shared caches. Product questions are written through a callable and are never cached or logged; the service logs no request bodies.
- **Cache freshness:** product, collection and settings edits re-project immediately. The catalogue endpoint's edge cache (30–300 s) refreshes them within about a minute, five minutes for “You may also like”.

## 7. Missing client assets and decisions

- **Product photography:** 4–5 large vertical (3:4) photos per product: front, back, side/three-quarter, fabric detail, styled full-length. The sample catalogue still has 3 placeholder images per style.
- **Colour photography:** colour-specific photos for every colourway. Compare colours stays hidden until they exist.
- **Motion clips:** one short clip per product (MP4/WebM ≤ 40 MB, ideally 5–10 s, 3:4, no sound needed) plus a poster image.
- **Editorial tiles:** campaign images, headlines and CTAs for each collection that should use the editorial grid. The preview uses existing campaign art on “Selected for You”.
- **QR destination:** App Store / Google Play links (or another real destination). Until supplied the QR stays off and “Download our app” cannot be used.
- **Sizing:** verified size charts per product, and model height + worn size for each product. The sample data says “Placeholder — replace with actual model details”.
- **Customer support:** support email, phone and/or WhatsApp, support hours, FAQs, an optional human-support page, and approval of the name “Sassy Chic Concierge” and the welcome message.
- **Careers:** brand introduction, open roles and how to apply. The default page says there are no open positions.
- **Trust section:** confirmation that the three proposed pillars are accurate (no 24/7, same-day dispatch or customer-count claims were used).
- **Still pending from revision 2:** licensed fonts, official social URLs, creator videos, winterwear copy, blog articles.

## 8. Known limitations

- **Assistant:** rule-based. It answers only from FAQs, policies and catalogue search; there is no live chat or AI. Staff see new questions in the admin list; there is no email alert for new questions yet.
- **Customer replies:** sent from the store's own email/WhatsApp (mailto / wa.me links). There is no in-app reply.
- **Media optimisation:** there is no automatic image resizing/AVIF conversion or video transcoding (the deployment uses the pass-through image service). Upload optimised WebP/AVIF photos (≈1200×1600) and compressed MP4 clips.
- **Spam protection:** honeypot, fill-time check, rate limits and App Check. There is no CAPTCHA.
- **Recently viewed:** per device; it is not synced to the customer's account.
- **Editorial tiles:** shown on the curated listing (no filters, featured sort) only.
- **Testing scope:** not yet tested on physical devices or with a live Firebase project.

## 9. Deployment steps (staging first; production only with the client's approval)

1. Review and merge.
2. Staging Firebase: deploy Functions (adds `askQuestion`) and indexes (adds the `productQuestions` index):

   ```powershell
   npx -y firebase-tools@15 deploy --only functions,firestore:indexes --project <staging-id>
   ```

   Rules are unchanged. For `sassy-de13e` (shared with the mobile apps), index/function deploys need the client's go-ahead.
3. Run the content migration on staging:

   ```powershell
   npm run migrate:revision-3 -- --project <staging-id>
   ```

   Review the dry run, then re-run with `--apply`. To undo: `--rollback`.
4. Deploy the storefront as before (Cloudflare `npm run deploy:staging`, or App Hosting from the branch).
5. In admin:
   - set support contacts/FAQs
   - upload product photos/videos and choose hover images
   - configure editorial tiles
   - set the QR destination (only if real)
   - create/edit the Careers page
6. Production: repeat steps 2–5 only after explicit client approval.

## 10. Revision 2 preserved

All revision 2 changes remain in place and their tests still pass:

- typography tokens, hero/section copy, occasion names and editorial tiles
- marquee and announcement rules, cookie consent wording and preferences, newsletter consent
- footer, More menu, blogs, Find Your Fit, video section layout/player/admin, filter tags

Two revision 2 elements changed on purpose because revision 3 asks for it:

- **Trust section:** now enabled with the new copy, so one revision 2 test expectation was updated.
- **Collaboration section:** heading copy updated.

Product IDs, SKUs, collection IDs and all product/collection URLs are unchanged.
