# Client revision 2 — implementation checklist

Source: `references/sassy changes 2.docx` (7 pages, 22 embedded screenshots). This revision supersedes earlier copy where it explicitly says so. Status legend: ✅ done · ⚠️ done with a limitation · ⏳ needs client input.

## Audit (before changes)

| Area | Where it lives |
| --- | --- |
| Framework | Astro 7 SSR + React islands + Tailwind 4; Cloudflare Workers (default) or Firebase App Hosting (`DEPLOY_TARGET=firebase`) |
| Homepage | `src/components/home/Sections.astro` renders admin-managed `homepageSections` in order |
| Homepage copy | **Data**, not code: Firestore `homepageSections`, `collections`, `settings/announcements`, `settings/footer`; defaults in `shared/sample-data.ts` |
| Hardcoded copy | Footer description + newsletter (`Footer.astro`), newsletter consent (`NewsletterForm.tsx`), cookie banner (`ConsentBanner.tsx`), rail/section links |
| Listings/filters | `src/pages/collections/[slug].astro`, `FilterBar.tsx`, facets from `shared/catalogue.ts` |
| Navigation | `Header.astro`, `HeaderActions.tsx`, `MobileMenu.tsx` |
| Firebase | Project `sassy-de13e` (set by the client) — **not modified** |
| Admin | `src/components/admin/*`, ops in `shared/services/api.ts` |

Because homepage copy is stored in Firestore, revision copy is applied in two places: new defaults (`shared/sample-data.ts`) and a guarded migration (`scripts/migrate-revision-2.ts`, dry run by default, only changes fields that still hold the previous default).

## Checklist

| # | Request | Status | Implementation |
| --- | --- | --- | --- |
| 1 | Typography: Domaine Display ≈20% / TT Chocolates ≈80% | ⚠️ | Central tokens already map display → Domaine Display, body → TT Chocolates. Licensed files not supplied; interim OFL fonts remain. `src/styles/fonts.css` holds the ready-to-enable `@font-face` block. *Superseded 10 Dec 2026: the whole site now uses TT Chocolates (see `docs/requirements.md`).* |
| 2 | Hero: THE NEW SEASON / Command the Room / For the woman who leads, not follows. / EXPLORE → new arrivals | ✅ | Hero slide defaults + migration. Alternatives (Poise, Perfected; two sublines) stored as `copyOptions` and selectable in Admin → Homepage. |
| 3 | Keep the second campaign (No Rules / Just Style) unchanged | ✅ | Panel 1 data and `CampaignPanel` styles untouched. |
| 4 | Seasonal banner → JUST DROPPED / Refined Essentials / Considered silhouettes… / DISCOVER | ✅ | `newSeason` section defaults + migration; blue highlight in screenshot treated as text selection. |
| 5 | Section renames (The Collections, New In, A look for every plan., Our Edit, For You, Cult Favourites, The Lookbook, Shop the Edit, Cut to flatter. Made to last.) | ✅ | Section titles/subtitles, new per-section `eyebrow` and `ctaLabel` fields; duplicate sublines removed; lookbook page heading. IDs/routes unchanged. |
| 6 | Occasion collections → The Office / Evening / Everyday / Resort Edit (short: Desk / Dusk / Weekend / Getaway) | ✅ | `collections.name` + new `shortName`; ids/URLs/products unchanged; editable in Admin → Collections. |
| 7 | Editorial tiles: The Evening Slip · DISCOVER; The Art of the Suit · SHOP TAILORING; The Tweed Edit · SHOP CO-ORDS | ✅ | Editorial grid panels; links to party-wear, work-wear, co-ord-sets. |
| 8 | Winterwear campaign: remove all messaging for now | ✅ | `hideText` on the seasonal panel: image only, copy retained (hidden) for later; section can be hidden in admin. No new copy invented. |
| 9 | Filters from real catalogue (Category, Colour, Size, Collection, Price, All Filters) | ✅ | Options come from facets of the current result set; any size value supported; zero-count options hidden. |
| 10 | Applied filter tags (“Black ×”, “Size M ×”, “Under ₹2,000 ×”, Clear all) | ✅ | Tags under the bar and in the mobile drawer; URL-based state preserved. |
| 11 | Sorting incl. Bestselling without fabricated data | ✅ | Bestselling uses recorded sales, then the curated bestseller label, then featured order. Development sample sales counts set to 0. |
| 12 | Marquee: The New ✦ Free Delivery over ₹X ✦ Easy Returns ✦ Considered Silhouettes | ✅ | Editable messages with tokens; ₹X filled from settings; a message is hidden if its backing setting is off (threshold, return window). |
| 13 | Announcement bar copy | ✅ | Complimentary shipping… / Enjoy 10% off with code SASSY10 / Exchanges within 15 days — values from settings; coupon message hidden when the coupon is inactive/expired. |
| 14 | Cookie consent wording + preferences panel; functional consent incl. server-side | ✅ | New copy; consent withdrawal revokes GA/Meta consent; **fixed**: Meta Conversions API now follows cookie marketing consent instead of the email opt-in checkbox. |
| 15 | Newsletter: THE SASSY LIST / The Season, First / Early access to new collections / JOIN THE LIST + exact consent wording | ✅ | Admin-editable copy (consent wording fixed and versioned); duplicate-safe; stores consent text, version and time; unsubscribe page + token. |
| 16 | Footer description | ✅ | “Premium women’s western wear. / Considered design, made accessible.” (admin-editable). |
| 17 | Footer layout (Underneat reference) + social links | ⚠️ | Brand · Customer Service · Policies · Brand · Find Us. Social icons appear only for configured official URLs — ⏳ URLs not supplied, so the Find Us column is hidden. Rewards / Refer & Earn not added (no such programmes). |
| 18 | Video / collaboration section (≥6 cards, above footer) | ⚠️ | New `videos` section + `videoCollaborations` collection; 9:16 cards, carousel, accessible modal player, consent-aware YouTube embeds. ⏳ No client videos: labelled placeholders appear in development preview only. |
| 19 | Admin: Videos & Collaborations module | ✅ | Add/upload/link/reorder/publish/archive/delete; section toggle in Homepage. |
| 20 | Three-dot More menu | ✅ | Desktop dots menu (Blogs, Find Your Fit, About Us, My Account, The Lookbook, Size Guide, Track Order, Contact Us, FAQs); merged into the mobile drawer. |
| 21 | Blogs | ⚠️ | `/blogs`, `/blogs/[slug]`, categories, related products/collections, SEO + JSON-LD, share links, sitemap; Admin → Blog. ⏳ No articles published (none approved) — empty state shown. |
| 22 | Find Your Fit | ⚠️ | `/find-your-fit`: measuring guide, size charts, recommender using only the stored charts. ⏳ Charts are still placeholders, so the tool shows that warning. |
| 23 | Optional trust section (Why Sassy Chic) | ⚠️ | Reusable, editable section; **disabled by default** until the client confirms which claims are true. Above the video section. |
| 24 | Everything editable in admin | ✅ | Homepage, collections, announcements, marquee, site copy (footer/newsletter), social URLs, videos, blog, trust, visibility/order. |
| 25 | Firebase compatibility, no credential changes | ✅ | Backward-compatible fields; new collections `videoCollaborations`, `blogPosts`, doc `settings/siteCopy`, `settings/blog`; Storage folders `videos/`, `blog/`. |
| 26 | Cloudflare compatibility | ✅ | No new runtime dependencies; both build targets verified. |

## Needs the client

Licensed font files · official social URLs · real collaboration videos (+ creator permissions) · final winterwear copy · approved blog articles · verified size charts · confirmation of chosen alternative copy (defaults: Command the Room / For the woman who leads, not follows. / EXPLORE / JOIN THE LIST / long collection names) · trust-section claims · whether live streaming is wanted (not built — no provider specified) · approval of shipping/returns policy values (still marked provisional in Settings).

## What changed in the system

### New admin modules

- **Content → Videos & Collaborations** — add (upload MP4/WebM, YouTube or Instagram link), thumbnail, captions (.vtt), creator, title, description, linked product/collection, link label/destination, reorder, publish/unpublish, archive/restore, permanent delete.
- **Content → Blog** — articles with cover image, category, author, safe-markdown body with live preview, SEO title/description, related products and collections, draft/publish/unpublish/delete; editable category list.
- **Homepage & banners** (extended) — new section types (Trust pillars, Videos & collaborations), per-section eyebrow and link label/destination, marquee and trust messages with “show only when…” conditions, client-approved alternative copy picker on campaign slides, “image only” toggle, footer description and newsletter copy.
- **Collections** — short-name field. **Settings** — WhatsApp, LinkedIn and X social URLs (https only).

### Firestore (backward compatible — nothing renamed or deleted)

| Change | Notes |
| --- | --- |
| `homepageSections` | Optional `eyebrow`, `ctaLabel`, `ctaHref`, `messages[]`; slides/panels gain optional `hideText`, `copyOptions`; new section types `trust`, `videos` |
| `settings/announcements` | Items gain optional `requires[]` |
| `collections` | Optional `shortName` |
| `settings/siteCopy` (new) | Footer description, newsletter copy |
| `settings/blog` (new) | Blog categories |
| `videoCollaborations` (new) | Video cards (public only when `isPublished` and not archived) |
| `blogPosts` (new) | Articles (public only when `status = published` and publish date has passed) |
| `newsletterSubscribers` | Adds `consentText`, `consentVersion`, `unsubscribeToken`, `state`, `unsubscribedAt` |
| `orders.consent` | Adds `emailOffers`; `marketing` now means cookie marketing consent |
| Indexes | `videoCollaborations (isPublished, displayOrder)`, `blogPosts (status, publishedAt desc)`, `blogPosts (status, category, publishedAt desc)`; `blogPosts.body` not indexed |

### Security rules

- **Firestore:** unchanged (deny by default; the new collections are server-only and reach the public through the catalogue endpoint, published items only).
- **Storage:** media editors may also upload to `public-media/videos/` and `public-media/blog/`; video (MP4/WebM ≤40 MB) and captions (`text/vtt` ≤1 MB) allowed alongside images. Customers and support staff still cannot upload. Covered by a new emulator test.

### New environment variables

None. CSP now also allows `https://www.youtube-nocookie.com` in `frame-src` (privacy-enhanced YouTube embeds, consent-gated).

### Applying to an existing Firebase project

Homepage copy is stored in Firestore, so deployed content keeps the old copy until migrated:

```powershell
npm run migrate:revision-2 -- --project <projectId>
```

```powershell
npm run migrate:revision-2 -- --project <projectId> --apply
```

The first command is a dry run. Only fields still holding the previous default are changed; anything an admin edited is listed as SKIP. Run on staging first. The project `sassy-de13e` also hosts the client's mobile apps, so deploying rules/indexes there needs the client's go-ahead.

## Verification (run on 30 Nov 2026)

| Check | Result |
| --- | --- |
| Type check (storefront + Functions) | ✅ 0 errors |
| Lint | ✅ |
| Unit + service tests | ✅ 55 passed (11 new for this revision) |
| Security rules (Emulator Suite) | ✅ 9 passed (1 new: video/captions uploads) |
| Functions ↔ Firestore integration (Emulator) | ✅ 1 passed; all 27 functions load incl. new `unsubscribe` |
| Migration script on the Firestore emulator | ✅ seeded + dry run: no false changes on already-revised content |
| Production build — Cloudflare (default) | ✅ |
| Production build — Firebase App Hosting (`npm run build:firebase`) | ✅ |
| End-to-end (Playwright, 360/390/768/1024/1440) | ✅ 49 passed, 11 skipped by design (3 new revision tests × 5 sizes) |
| Browser checks (dev server) | Homepage copy and section order, announcement + marquee values, hidden winterwear copy, cookie Customise / Essential only / footer reopen / save, More menu keyboard + Escape, video modal focus + Escape, filter tag removal + count, admin Homepage/Videos/Blog load and save, 390px drawer + footer (no horizontal overflow), 1024px header (no overlap) |

Bugs found and fixed while testing: checkout sent the email opt-in as cookie marketing consent (affected Meta server-side tracking); the preview catalogue ranked “Bestselling” by position even with no sales; footer newsletter could be submitted before its script loaded (now hydrates on idle).

Not verified: real devices, live Firebase project, actual videos/fonts (not supplied).
