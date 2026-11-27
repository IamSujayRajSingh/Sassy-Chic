# Cloudflare deployment

The storefront is an Astro 7 server app built with `@astrojs/cloudflare` 14 and deployed to **Cloudflare Workers with Static Assets**. `wrangler.jsonc` is the single Cloudflare config (no Pages config). The build writes `dist/client` (static assets) and `dist/server` (Worker + generated `wrangler.json`); `wrangler deploy` picks this up automatically.

| | |
| --- | --- |
| Install | `npm ci` |
| Build command | `npm run build` |
| Deploy command (production) | `npx wrangler deploy` |
| Deploy command (staging) | `npx wrangler deploy --env staging` |
| Node version | 22.12+ (set `NODE_VERSION=22` in the build environment) |
| Runtime flags | `nodejs_compat`, compatibility date in `wrangler.jsonc` |

`npx wrangler deploy --dry-run` was verified locally: ~1.4 MB Worker (≈500 KB gzip), 158 static assets, bindings `ASSETS` and `ENVIRONMENT`. No KV or Images bindings are required (`session: false`, `imageService: 'passthrough'`).

## 1. Connect the repository (Workers Builds)

1. Cloudflare dashboard → **Workers & Pages → Create → Import a repository** → choose the Git repo.
2. Worker name: `sassy-chic` (production) — must match `wrangler.jsonc`. Create a second Worker connected to the same repo for staging with deploy command `npx wrangler deploy --env staging`.
3. Build command `npm run build`; deploy command as above; root directory `/`.
4. **Build variables** (Settings → Build → Variables) — these are compiled into the bundle, so set them per Worker:

| Variable | Staging | Production |
| --- | --- | --- |
| `PUBLIC_SITE_URL` | `https://sassy-chic-staging.<account>.workers.dev` | `https://www.sassychic.co.in` |
| `PUBLIC_DATA_MODE` | `firebase` | `firebase` |
| `PUBLIC_NOINDEX` | `true` | `false` |
| `PUBLIC_FIREBASE_*` | staging web config | production web config |
| `PUBLIC_FIREBASE_FUNCTIONS_REGION` | `asia-south1` | `asia-south1` |
| `PUBLIC_FIREBASE_APP_CHECK_SITE_KEY` | staging key | production key |
| `PUBLIC_CATALOGUE_API_URL` | staging `catalogue` function URL | production `catalogue` function URL |
| `PUBLIC_RAZORPAY_KEY_ID` | `rzp_test_…` | `rzp_live_…` |
| `PUBLIC_AUTH_GOOGLE` / `PUBLIC_AUTH_PHONE` | as enabled | as enabled |
| `PUBLIC_GA_MEASUREMENT_ID`, `PUBLIC_GTM_ID`, `PUBLIC_META_PIXEL_ID` | test properties | live properties |
| `NODE_VERSION` | `22` | `22` |

No secrets are needed in Cloudflare: all private credentials live in Firebase Functions.

## 2. Custom domain and redirects

1. Add `sassychic.co.in` to Cloudflare and switch nameservers at the registrar (**requires client approval — DNS change**).
2. Worker → Settings → **Domains & Routes → Add custom domain** → `www.sassychic.co.in` (Cloudflare creates DNS + certificate).
3. Apex → www: add a **Redirect Rule**: hostname equals `sassychic.co.in` → dynamic redirect to `concat("https://www.sassychic.co.in", http.request.uri.path)` preserving query string, status **301**.
4. SSL/TLS mode **Full (strict)**; enable **Always Use HTTPS** and **HSTS** (the Worker also sends `Strict-Transport-Security`).
5. Add both hostnames to Firebase Auth authorized domains and to `ALLOWED_ORIGINS` for Functions.

## 3. Cache rules

The Worker sends `Cache-Control` headers; Cloudflare does not cache HTML unless told to:

- **Cache Rule** “Public catalogue HTML”: when hostname is `www.sassychic.co.in` **and** URI path does not start with `/account`, `/cart`, `/checkout`, `/admin`, `/wishlist`, `/search`, `/track-order`, `/order-confirmation`, `/api/` → *Eligible for cache*, **respect origin TTL** (`s-maxage=60`). Optional; start without it and enable after verifying.
- Never cache private paths (they send `private, no-store`).
- Purge: product edits appear within ~1–2 minutes via TTLs; use *Purge by URL* for urgent fixes.

## 4. Security and rate limiting

- WAF managed rules: enable the Cloudflare Managed Ruleset.
- **Rate limiting rule** (free plan allows one): `/search` and `/api/suggest` → 60 requests / 10 s per IP → managed challenge.
- Bot Fight Mode: enable; exclude `/merchant-feed.xml` and `/sitemap.xml` for Google crawlers if needed.
- Checkout, payment and admin endpoints are Firebase callables protected by App Check, auth and per-operation rate limits.

## 5. Rollback

- Dashboard → Worker → **Deployments** → select the previous version → *Rollback*, or `npx wrangler rollback`.
- Functions: redeploy the previous Git tag (`git checkout <tag>` → deploy functions). Rules/indexes are versioned in Git.

## 6. Staging smoke test

After each staging deploy: home, a collection with filters, a product page (JSON-LD), search, add to bag, Razorpay **test** payment, COD order, order confirmation, track order, admin login, stock adjustment, `robots.txt` (staging must disallow all).
