# Architecture

```
 Browser ──► Cloudflare Worker (Astro SSR + static assets) ──GET──► Firebase `catalogue` HTTPS function ──► Firestore publicProducts
    │                     (public pages, SEO, feeds)                     (public projection only, edge-cached)
    │
    └──► Firebase Web SDK ──► Auth · App Check · Callable Functions (quote, placeOrder, startPayment, account, admin …)
                                                     │
                                        shared/services (business logic)
                                                     │
                     Firestore (source of truth) · Storage · Razorpay · Shiprocket · Email · WhatsApp · Meta CAPI
```

| Layer | Responsibility | Code |
| --- | --- | --- |
| Cloudflare Worker | Server-rendered storefront, SEO metadata, JSON-LD, sitemap, Merchant feed, security headers, cache policy. Reads public catalogue only. | `src/pages`, `src/layouts`, `src/middleware.ts`, `src/lib/catalogue` |
| React islands | Header actions/search, filters, product purchase panel & gallery, cart, checkout, account, admin SPA. Shared state via nanostores. | `src/components/**.tsx`, `src/stores` |
| API adapters | `firebase-backend.ts` (Auth, App Check, callables, Storage) or `preview-backend.ts` (in-browser demo DB). Chosen by `PUBLIC_DATA_MODE`; loaded as separate chunks. | `src/lib/api` |
| Business services | Pricing, coupons, inventory reservation, orders, payments, webhooks, returns, refunds, admin, reporting, catalogue projection — written once against the `Db` interface. | `shared/services` |
| Cloud Functions | Wrap services with App Check, auth→actor, rate limits, safe errors; provider adapters; triggers; schedules; webhooks. | `functions/src` |
| Firestore / Storage | System of record; deny-by-default rules. | `firestore.rules`, `storage.rules`, `firestore.indexes.json` |

## Data flow highlights

- **Catalogue projection.** Admin writes go to `products` / `productVariants`. Triggers (and the admin service directly) rebuild `publicProducts/{id}` with only public fields: variant availability (`in_stock` / `low_stock` / `out_of_stock`, never exact counts), facets, collection memberships (manual + rule-based) and prefix search tokens. Unpublished products are removed, so their URLs return 404.
- **Checkout.** The browser sends only `{productId, variantId, quantity}` plus customer details. `quote` and `placeOrder` re-read prices, stock, coupon and settings from Firestore. `placeOrder` rejects the order if the server total differs from the total the customer saw (`expectedTotalPaise`), so price changes are never silently applied.
- **Stock.** Prepaid orders *reserve* stock (expires after `reservationMinutes`); verified payment *commits* it. COD orders commit immediately on acceptance. Every change writes an `inventoryMovements` document with a deterministic id, so retries and duplicate webhooks cannot double-deduct.
- **Payments.** Razorpay order created server-side from the stored total → Checkout → signature verified **and** payment fetched server-to-server → idempotent `settlePaid`. Webhooks and a reconciliation job call the same function.
- **Notifications** use a transactional outbox (`notifications` collection written in the same transaction as the state change), delivered by a scheduled function with retries.

## Caching

| Content | Policy |
| --- | --- |
| `/_astro/*` hashed assets | `immutable`, 1 year (adapter `_headers`) |
| Public HTML (home, collections, products, content pages) | `public, max-age=0, s-maxage=60, stale-while-revalidate=600` |
| Catalogue API responses (Worker → Functions) | Edge-cached 30–300 s by resource; product edits appear within ~1 minute |
| Account, cart, checkout, wishlist, search, track-order, order-confirmation, admin, `/api/*` | `private, no-store` + `X-Robots-Tag: noindex` |
| Preview/staging (`PUBLIC_NOINDEX=true`) | `noindex` on every page, `robots.txt` disallows all |

Cloudflare only caches HTML when a Cache Rule enables it — see [cloudflare-deployment.md](cloudflare-deployment.md#cache-rules). Personalised data is never rendered into cacheable HTML (cart/wishlist/session are client-side).

## Search

Search uses Firestore prefix tokens (`searchTokens`, `array-contains`) over product name, category, collections, occasions, colours and SKUs, then filters all query words in memory. It is **not** full-text search: no fuzzy matching or typo tolerance. The `CatalogueSource` / `suggest` abstraction allows swapping in Algolia, Typesense or Elastic later without changing pages.

## Listing queries and limits

Each listing anchors on one indexed dimension (category equality, collection `array-contains`, or a search token), fetches at most 500 candidates, and applies the remaining filters (colour, size, price, occasion, availability), sorting and pagination in memory with the same pure functions used in tests. This supports arbitrary filter combinations without composite-index explosion. If a single category grows beyond ~500 styles, results show a “narrow your filters” notice — at that point move listings to a search service.

## Recommendations-ready

“Selected for You” is a manually curated collection (`strategy: 'curated'`). The collection model has a `strategy` field so a future recommendation service can supply product ids without storefront changes. No behavioural tracking or personalisation claims are made today.
