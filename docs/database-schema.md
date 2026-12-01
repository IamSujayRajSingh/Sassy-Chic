# Firestore schema

All money is integer **paise**; all timestamps are **UTC epoch milliseconds**. TypeScript definitions: [`shared/types.ts`](../shared/types.ts). Browsers have **no write access**; reads are limited to `publicProducts`, the user’s own `users/{uid}` (+ addresses) and own `orders`. Everything else is server-only.

## Catalogue

| Collection | Key | Contents | Written by |
| --- | --- | --- | --- |
| `products/{productId}` | slug-like id | Canonical product: name, slug, descriptions, `categoryId`, manual `collectionIds`, `occasions`, prices, fabric, care, fit, model info, size guide, specifications, `media[]` (with optional colour tag), labels, SEO, `status` (draft/published/archived), `featuredRank`, `salesCount`, `hsnCode`, timestamps | Admin (`saveProduct`), checkout (`salesCount`) |
| `productVariants/{variantId}` | lowercase SKU | `productId`, `sku`, colour + hex, size, prices, **`availableStock`**, **`reservedStock`**, `lowStockThreshold`, media, weight, dimensions, status | Admin (`saveVariant`, `adjustStock`), checkout |
| `publicProducts/{productId}` | product id | **Derived** public projection: product fields + variants with `availability` only, `colours`, `sizes`, `inStock`, `collectionIds` (manual + rules), `searchTokens`, `salesRank`, `rating` | Projection only |
| `categories/{id}` | slug | name, description, image, sortOrder, visible | Admin |
| `collections/{id}` | slug | name, description, `kind` (manual/rule), `group` (edit/occasion), `rules[]`, `strategy`, banner, `gridBanners[]`, SEO | Admin |
| `collectionProducts/{collectionId}_{productId}` | composite | Manual membership + `position` | Admin |
| `sizeGuides/{id}` | id | unit, columns, rows, notes | Admin |
| `reviews/{id}` | auto | productId, rating, title, body, author, `verifiedPurchase`, `status` (pending/approved/rejected) | Moderation |

## Content & settings

| Doc | Contents |
| --- | --- |
| `settings/store` | Provisional business rules (shipping, COD, returns, GST slabs, contact, social, QR, `policiesApproved`, `codPurchaseMilestone`, `manualZones`) |
| `settings/announcements` | `{ items: Announcement[] }` |
| `settings/footer` | `{ groups: FooterLinkGroup[] }` |
| `homepageSections/{id}` | type, enabled, sortOrder, copy, `collectionId`, `slides[]`/`panels[]` (desktop/mobile media, CTA, schedule), schedule |
| `pages/{slug}` | title, safe-markdown body, SEO |

## Editorial (client revision 2)

| Path | Contents |
| --- | --- |
| `settings/siteCopy` | `footerDescription[]`, `newsletter { eyebrow, title, subtitle, ctaLabel, ctaOptions[] }` |
| `settings/blog` | `categories[]` |
| `videoCollaborations/{id}` | title, creatorName, description, `videoType` (upload/youtube/instagram), videoUrl, externalVideoUrl, thumbnailUrl, captionsUrl, productId, collectionId, ctaLabel, ctaUrl, displayOrder, isPublished, archived, timestamps |
| `blogPosts/{id}` | slug, title, excerpt, body (safe markdown), coverImage, category, authorName, status (draft/published/archived), publishedAt, productIds, collectionIds, SEO, timestamps |

Homepage sections may carry `eyebrow`, `ctaLabel`, `ctaHref`, `messages[]` (marquee/trust, each with optional `requires[]`), and slides/panels may carry `hideText` and `copyOptions`. Announcements may carry `requires[]`. Collections may carry `shortName`.

## Client revision 3 (all fields optional — older records work unchanged)

| Path | Contents |
| --- | --- |
| `products/{id}` / `publicProducts/{id}` | `video { url, posterUrl, alt, width?, height? }` (file in Cloud Storage), `relatedProductIds[]` (admin “You may also like” picks), `media[].hover` (card hover image) |
| `collections/{id}` | `gridLayout` (`regular` or `editorial`), `gridBanners[].description`, `gridBanners[].side` |
| `settings/store.qr` | `mode` (`auto` = generated from `destinationUrl`, `image`), `showOnMobile` |
| `settings/support` | Assistant: enabled, name, logoUrl, welcomeMessage, quickActions[], faqs[] { question, answer, keywords[], href, enabled }, email, phone, whatsapp, hours, escalationUrl |
| `productQuestions/{q_hash}` | name, email, phone, question, productId/Name/Slug, variantId/Label, source (product_page/assistant), status (open/resolved), note, uid, createdAt, updatedAt, resolvedAt, resolvedBy. Id = hash of email + product + question (de-duplication). Staff-only. |
| `pages/careers` | Careers page (default copy shown until created) |
| `migrations/revision-3` | Backup of documents changed by `migrate:revision-3` (used by `--rollback`) |

## Customers

| Path | Contents |
| --- | --- |
| `users/{uid}` | name, email, phone, notification preferences, `deletionRequestedAt` |
| `users/{uid}/addresses/{id}` | Saved addresses (max 20) |
| `carts/{uid}`, `wishlists/{uid}` | Account copy of the browser cart / wishlist (merged on login) |
| `customerStats/{customerKey}` | orderCount, lifetimePaise — `customerKey` = `u_{uid}` or `e_{sha256(email)}` |
| `customerNotes/{id}` | Internal notes (customerKey, text, by, at) |
| `newsletterSubscribers/{sha256(email)}` | email, state (subscribed/unsubscribed), consentText, consentVersion, consentAt, source, unsubscribeToken, unsubscribedAt |
| `deletionRequests/{uid}` | Pending account deletion requests |

## Orders & payments

| Path | Contents |
| --- | --- |
| `orders/{orderId}` | Id = `o_` + hash(customer key + idempotency key). Human `number` (`SC-YYMMxxxxxx`), `uid` or `guestTokenHash`, customer contact, shipping/billing **snapshots**, line **snapshots** (name, SKU, colour, size, HSN, unit price, MRP, discount, GST), coupon, subtotal, shipping, COD fee, tax, total, `refundedPaise`, `paymentMethod`, **independent** `orderStatus` / `paymentStatus` / `fulfilmentStatus`, shipment, `razorpayOrderId`, attribution, consent, `history[]`, reservation expiry, `fingerprint` |
| `orderNumbers/{number}` | `{ orderId }` lookup for tracking |
| `inventoryReservations/{orderId}` | state (active/committed/released), lines, `expiresAt` |
| `inventoryMovements/{id}` | variantId, sku, action (reserve/release/commit/commit_direct/restock/adjust), quantity, delta, reason, before/after, orderId, actor, at. Deterministic ids for order-driven movements |
| `payments/{providerOrderId or paymentId}` | Gateway order mapping and captured payment records |
| `refunds/{refundId}` | orderId, amount, reason, status, provider |
| `returns/{id}` | orderId, type (return/exchange), lines, status, refund amount |
| `shipments/{awb}` | `{ orderId, provider, courier }` lookup for courier webhooks |
| `coupons/{CODE}` | type, value, caps, min order, scope (products/collections/categories), first-order, `usageLimit`, `perCustomerLimit`, `usedCount`, schedule |
| `couponRedemptions/{CODE}_{customerKey}` | count, orderIds |

## Operations

| Path | Contents |
| --- | --- |
| `admins/{uid}` | Mirror of role claims for the team list (claims are authoritative) |
| `auditLogs/{id}` | at, actor, role, action, target, details — every admin change |
| `webhookEvents/{provider_eventId}` | De-duplication of provider callbacks |
| `notifications/{orderId}_{kind}` | Transactional outbox (channels, attempts, nextAttemptAt, state) |
| `rateLimits/{op}_{key}_{minute}` | Fixed-window counters; TTL on `expiresAt` |

## State machines

Defined in [`shared/order-state.ts`](../shared/order-state.ts) and enforced on every change:

- **Order:** pending_payment → placed → confirmed → processing → shipped → delivered → returned; cancelled/expired branches.
- **Payment:** pending → authorized → paid → refund_pending → partially_refunded/refunded; COD: cod_pending → cod_collected.
- **Fulfilment:** unfulfilled → packed → shipment_created → in_transit → out_for_delivery → delivered; NDR and RTO (rto_initiated → rto_delivered, which restocks).
- **Return:** requested → approved → pickup_scheduled → received (restocks) → refunded/exchanged → closed; rejected.

## Transaction strategy

| Operation | Guarantees |
| --- | --- |
| `placeOrder` | One transaction: re-reads variants/products/coupon/redemption/stats, re-prices, checks the expected total, reserves (prepaid) or commits (COD) stock, records coupon redemption and usage, creates order + order-number + reservation + movements + outbox. Idempotent by order id. |
| `settlePaid` | Idempotent: already-paid → no-op. Commits reserved stock (or re-commits after expiry only if stock exists; otherwise cancels and flags refund — never oversells or revives cancelled orders). |
| `expireReservations` | Per reservation transaction; skips paid/authorised orders; releases stock and rolls back coupon usage. |
| `cancel`, returns, RTO | Restock via movements with deterministic ids; coupon usage rolled back on cancellation. |
| Stock adjustments | Transaction + movement + audit log; cannot drop below reserved units. |

Firestore requires all reads before writes in a transaction; the in-memory test database enforces the same rule.

## Indexes

Composite indexes are in [`firestore.indexes.json`](../firestore.indexes.json) (orders by uid/customerKey/status + createdAt, reservations by state + expiry, notifications by state + nextAttempt, reviews, returns, collection membership order, notes, movements, products by status + updatedAt). Large fields (descriptions, variants, media, order lines/history/addresses, homepage slides) are excluded from indexing. `rateLimits.expiresAt` has a TTL policy.

## Listing queries

Public listings anchor on one indexed field and process ≤500 candidates in memory (see [architecture.md](architecture.md#listing-queries-and-limits)). This avoids one composite index per filter combination.
