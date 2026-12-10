# Sassy Chic project instructions

Use `docs/requirements.md` and the client references in `references/` for product and design decisions (priority: changes.docx → prototype → Web.pdf). Use original campaign art or client-approved assets; never competitor photography or branding. Keep the primary storefront light, edit design tokens centrally in `src/styles/tokens.css`, and use TT Chocolates for the whole site, headlines included (the earlier Domaine Display ≈20% / TT Chocolates ≈80% split no longer applies). Until the licensed TT Chocolates files are supplied, interim Figtree renders; enable them in `src/styles/fonts.css`.

## Architecture rules

- Business logic lives once in `shared/services/*` against the `Db` interface. Cloud Functions (`functions/src`) wrap it with auth, App Check, rate limits and providers; the browser preview and tests run the same code. Do not duplicate pricing, stock or order logic elsewhere.
- Keep the Astro and Cloudflare layer limited to storefront rendering and public catalogue data (`src/lib/catalogue/*`). Keep Firebase Admin, customer records, authoritative pricing, inventory, orders, secrets and provider integrations in Functions. Never import `firebase-admin` into `src/`.
- Store money as integer paise and timestamps as UTC epoch milliseconds. Report business dates in Asia/Kolkata (`shared/settings.ts`).
- Firestore transactions must read before they write (MemoryDb enforces this in tests).
- Server-rendered pages: private routes are `no-store` + `noindex` (`src/lib/cache-policy.ts`); faceted URLs are `noindex` with a base canonical.

## Security rules

- Deny-by-default Firestore/Storage rules; server-side role checks (`shared/roles.ts`, custom claim `storeRole`, verified email required); App Check enforced in staging and production.
- On any order state change, use the validated transitions in `shared/order-state.ts`, preserve order snapshots, and maintain inventory (`shared/inventory.ts`) and payment invariants. Use signed provider callbacks and idempotent state changes (deterministic document ids, `webhookEvents` de-duplication).
- Protect customer information from shared caches and logs. Never log request bodies, OTPs, tokens or payment data.
- No fabricated reviews, ratings, delivery dates or business metrics. The demo payment provider runs only in the browser preview or the local emulator.

## Workflow

- Test changed routes and flows (`npm run verify`, `npm run test:e2e`; emulator suites for rules/integration).
- Seed only the local demo Firebase project (`demo-*`). Use staging for live-provider tests.
- Production deployment, production data changes and DNS changes require explicit authorization from the client.
