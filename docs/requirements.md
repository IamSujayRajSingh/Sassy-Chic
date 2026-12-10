# Sassy Chic — requirements from the reference files

This document records how the three client references were read and what was decided before implementation. Priority when sources conflict: **changes.docx → Sassy_Chic_final.html → Web.pdf → professional recommendation.**

## 1. Reference inventory

| File | What it is | How it was inspected |
| --- | --- | --- |
| `references/changes.docx` | Client revision notes: 9 short instructions plus 15 embedded screenshots. | Paragraph text and every embedded image (`word/media/image1–15.png`) were reviewed in document order. |
| `references/Sassy_Chic_final.html` | The client's single-file interactive prototype (hash-routed SPA, inline CSS/JS). | Data model, routes, copy, policies and interactions read from the source. |
| `references/Web.pdf` | Two full-page screenshots of the Bold & Blend storefront (homepage and product page). | Both pages rendered and reviewed. Only used as visual inspiration. |

## 2. changes.docx — explicit client changes (highest priority)

| # | Client note (verbatim intent) | Screenshot evidence | Implementation decision |
| --- | --- | --- | --- |
| 1 | "Account, wishlist, bag — right side + a search bar" | Prototype header with icons beside the logo | Right cluster: inline search field (desktop), account, wishlist and bag icons with counts. |
| 2 | "In center only sassy chic brand identity" | — | Centred wordmark only. No tagline or extra links in the centre. |
| 3 | "Left side home, the new, party, selected for you, bestseller" | Prototype second-row nav (NEW IN / SHOP / OCCASIONS…) is to be replaced | Left nav: **Home · The New · Party · Selected for You · Bestseller**. Category discovery moves to the mobile drawer, collection pages and footer. |
| 4 | "Writeup should be in the center" | Prototype category tiles with labels bottom-left | Campaign and tile overlay copy is centred (horizontally; vertically centred on campaign panels). |
| 5 | "Change the font to domain display 20% or tt chocolate 80%" | Split campaign (No Rules / Classic Fashion) screenshot | **Changed 10 Dec 2026:** the whole site uses **TT Chocolates** (TypeType), headlines included; the Domaine Display ≈20% / TT Chocolates ≈80% split no longer applies. The licensed files are not in the repo yet, so interim open-licence Figtree renders until they are added (enable them in `src/styles/fonts.css`). Both headline and body type are set in one place (`src/styles/tokens.css`). |
| 6 | "No box needed only underline + font change overall" | Prototype boxed labels (DRESSES & JUMPSUITS / CO-ORD SETS) | Replace boxed/filled CTAs on editorial content with **underlined text links**. Transactional buttons (Add to Bag, Checkout) stay as buttons for usability. |
| 7 | Occasion tiles screenshot (gradient placeholders) | Four gradient tiles with boxed labels | Replace with photographic editorial tiles, centred serif titles, underlined link. |
| 8 | "Change the grid to" + two Calvin Klein listing screenshots | Product grid interleaved with large campaign images that span two columns; compact metadata (swatches, name, struck MRP, price) | Collection grids support admin-inserted **editorial campaign tiles spanning 2 columns** between product cards. Product card metadata: swatches, name, price, MRP struck, discount. |
| 9 | "static qr" + Bonkers Corner screenshot | Small "Download our app" QR card bottom-left | Optional static QR card, **hidden until the admin supplies both a QR image and a valid destination URL**. Copy is configurable; no app is claimed unless app links exist. |
| 10 | Sort dropdown screenshot | Featured / Newest / Price ↑ / Price ↓ / Discount | Sort options: Featured, Newest, Price low→high, Price high→low, Discount, Bestselling. |
| 11 | Filter pills screenshots | Rounded pill dropdowns: Category · Color · Size · Collection · Price · All Filters, item count + "Sort By" right | Pill-style dropdown filter bar with exactly that order (+ Occasion, Availability inside "All Filters"), item count and sort on the right. |
| 12 | Prototype footer screenshot ("Font color size all need to change") | Navy footer with Shop/Help/Company columns and "Download the app" CTA | Keep the column structure; restyle typography/colours; remove the "Download the app" button (no app exists). |
| 13 | Prototype PDP screenshot | Thumbnails + main image left, info right | Larger gallery (≈60% width), refined info column. |
| 14 | Accordion screenshot — "look like the same as bold" | Product Details / Fabric & Care / Size & Fit / Shipping & Returns | Keep the four sections, **bold, clean uppercase headings**, thin dividers, Bold & Blend-style chevrons. |

## 3. Sassy_Chic_final.html — business structure (second priority)

**Routes/journeys:** home, shop (all/by category), occasions (by occasion), new-in, sale, product detail, wishlist, bag, checkout (COD/UPI/card in the demo), order confirmation, track order, account, lookbook, size guide, about, contact/FAQ, shipping, returns, privacy, terms.

**Taxonomy:** Categories — Tops & Shirts, Dresses & Jumpsuits, Co-ord Sets, Bottomwear, Winterwear. Occasions — Work Wear, Party Wear, Casual Outings, Vacation Edit.

**Sample catalogue (16 styles)** — preserved as development seed data (`shared/sample-data.ts`) with names, categories, occasions, prices (₹ selling / MRP), labels (new/best/sale) and three colourways each from the prototype palette (Navy, Ivory, Blush, Mustard, Wine, Sage, Black, Denim). Sizes XS–XL with the prototype's rule that one size per style is unavailable.

**Provisional business rules (require client approval):** free shipping ≥ ₹2,999; standard shipping ₹149; 7-day exchange (from delivery; client policy dated 1 December 2026 — change-of-mind returns handled as exchanges; damaged/defective/incorrect items reviewed by staff); processing 1–3 business days; metro 4–6 / other 6–8 business days; COD up to ₹10,000; refunds 5–7 business days; coupon SASSY10 = 10% off. All are admin-configurable settings, not code constants.

**Brand copy reused:** "Sassy cuts. Chic always.", "Dress loud, live chic.", "Dress the moment.", "Dress for every plan.", "No rules. Just style.", "Elevate. Express. Own."

**Deliberately not carried over:**
- Fabricated reviews (Ananya, Riya, Sneha, Meghna) and generated ratings/review counts — authentic reviews only.
- The PIN-code checker that invents "Delivery by <date>" for any six digits — delivery estimates come only from the logistics provider or admin-configured manual zones.
- "24/7 stylist support", "Download the app" — unverified claims.
- Gradient art placeholders — replaced by photographic development placeholders.

## 4. Web.pdf — visual inspiration (third priority)

Page 1 (homepage): announcement ticker; left nav / centred logo / right icons; full-bleed hero photo; split colour-field campaign ("New this season"); three-up editorial tiles; thin marquee statement; paired campaign panels (No Rules / Classic Fashion) with underlined "Shop now"; full-bleed "New arrivals" panel with centred copy.

Page 2 (PDP): very large single image (~65% width), compact info column (title, price, MRP struck, colour swatches, size boxes, solid Add to cart), chevron accordion list; "You may also like" carousel; dark newsletter footer with four columns (Contact, Collection, Customer care, Policies).

Adopted as patterns only. No Bold & Blend logo, photography, copy or identity is used.

**Update 10 Dec 2026:** Bold & Blend is the Sassy Chic client's own brand, not a competitor. The homepage QR widget opens its Android app (`https://play.google.com/store/apps/details?id=com.b2c.boldandblend`). This code is built into the site (`BUILT_IN_QR` in `shared/settings.ts`) and shows whenever Admin → Homepage → Homepage QR widget is off; switching that widget on with a valid destination shows a different code instead. Its design is still used as inspiration only.

## 5. Conflicts and resolutions

| Conflict | Resolution |
| --- | --- |
| Prototype nav (New In / Shop / Occasions / Lookbook / Size guide / Sale / About / Contact) vs docx left-nav list | docx wins. Remaining destinations live in the mobile drawer, footer and collection pages. |
| Prototype boxed labels vs docx "underline only" | docx wins for editorial links. |
| Prototype colours (navy/mustard) vs docx "font colour size all need to change" | Palette is provisional. Implemented a light editorial palette (ivory/white, ink navy, restrained wine and brass accents) in one token file so the client can adjust centrally. |
| Bold & Blend dark footer vs docx footer restyle | Dark ink footer kept (it is in both), restyled with new type and no app CTA. |
| Prototype "Selected for You" vs brief's no-false-personalisation rule | "Selected for You" is an admin-curated collection; copy does not claim personalisation. The data model has a `strategy` field for future recommendations. |

## 6. Assumptions and open questions for the client

1. Target audience (fashion-conscious Indian women 18–35) is a working assumption.
2. Licensed TT Chocolates webfont files are not supplied.
3. Final logo/wordmark not supplied; a typographic wordmark is used.
4. All photography is generated development art — not real garments, colours or fits.
5. Shipping fees, thresholds, COD limits, return/exchange windows, GST treatment, cancellation rules: provisional.
6. Real contact details, social handles, QR destination: not supplied (hidden until configured).
7. Razorpay, Shiprocket, WhatsApp, email provider, GA4/GTM/Meta IDs: not supplied (sandbox/disabled modes).
8. Size chart measurements and model information per product: placeholders flagged for replacement.

See [client-requirements.md](client-requirements.md) for the complete list of inputs needed before launch.
