# Launch checklist

**Current status: development complete, not production-ready.** Live payments, shipping, notifications, Firebase rules on a real project and the Cloudflare deployment have not been exercised because no credentials or cloud projects exist yet.

## Blockers (must be done before going live)

- [ ] Client inputs in [client-requirements.md](client-requirements.md): real photography, fonts, catalogue, approved policies, legal pages.
- [ ] Firebase staging + production projects created ([firebase-setup.md](firebase-setup.md)); App Check registered; all secrets set.
- [x] Firestore/Storage rules tests and Functions integration tests pass against the Emulator Suite (`npm run test:rules`, `npm run test:integration`).
- [ ] Staging Worker deployed with staging variables and `PUBLIC_NOINDEX=true`.
- [ ] Razorpay **test mode** in staging: success, failure, window closed, retry, duplicate webhook, partial + full refund, reconciliation of a payment whose browser callback was lost.
- [ ] Shiprocket in staging: serviceability for metro/non-metro/unserviceable PINs, shipment + AWB + label, webhook updates incl. NDR and RTO.
- [ ] Notifications: order confirmation email received; WhatsApp templates approved and tested (if used).
- [ ] Analytics: consent banner behaviour, GA4 DebugView events, Meta Events Manager test events with browser + server de-duplication.
- [ ] Admin roles: first Super Admin created; each staff member’s role verified; customer support cannot refund or change settings.
- [ ] `Policies approved` ticked in Settings after the client signs off.
- [ ] Development data removed: production must be populated through the admin/CSV only (the seeder cannot target non-demo projects).

- [ ] Client revision 2: confirm chosen alternative copy, supply social URLs, videos, fonts, winterwear copy, blog articles, verified size charts, trust claims; run `npm run migrate:revision-2` on staging (then production with approval).
- [ ] Client revision 3 ([delta report](client-revision-3-delta.md)): 4–5 photos + motion clip per product, colour photography, editorial tile campaigns, QR destination (app links), model height/worn size, support contacts/hours/FAQs, Careers copy, trust pillar confirmation; deploy Functions (`askQuestion`) and the `productQuestions` index to staging; run `npm run migrate:revision-3` on staging (dry run → `--apply`; `--rollback` to undo), then production with approval.

## Go-live (needs explicit client approval)

- [ ] Production Firebase deploy (rules, indexes, functions) — wait for indexes to build.
- [ ] Production Worker build variables (live keys, `PUBLIC_NOINDEX=false`, `PUBLIC_DATA_MODE=firebase`).
- [ ] DNS: move nameservers to Cloudflare, attach `www.sassychic.co.in`, apex → www 301 redirect, Full (strict) TLS, HSTS.
- [ ] Firebase Auth authorized domains and `ALLOWED_ORIGINS` updated.
- [ ] Razorpay live webhook pointing at production; Shiprocket webhook pointing at production.
- [ ] Submit `sitemap.xml` to Google Search Console; add Merchant Center feed.
- [ ] Firestore PITR + scheduled backups; Cloud Billing budget alerts; Functions error alerting.
- [ ] Place one real low-value prepaid order and one COD order; refund the prepaid one.

## After launch

- [ ] Monitor Functions logs, Razorpay settlements vs collected revenue, webhook failure counts, reservation releases.
- [ ] Review Core Web Vitals in Search Console (targets: LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1 — targets, not yet measured on real devices).
- [ ] Consider a dedicated search service once the catalogue exceeds a few hundred styles per category.

## Expected infrastructure costs (estimates — confirm current pricing)

| Service | Expected at launch scale (≈ thousands of visits/day) |
| --- | --- |
| Cloudflare Workers | Free plan (100k requests/day) likely sufficient initially; Workers Paid ≈ US$5/month for headroom and higher limits |
| Firebase (Blaze) | Pay-as-you-go: Firestore reads/writes, Functions invocations and Storage egress — typically a few hundred to low thousands of ₹/month at this scale; set budget alerts |
| Razorpay | Per-transaction fee (≈2% domestic, varies by method/plan) |
| Shiprocket | Per-shipment courier rates + plan |
| Email | Resend/SendGrid free tiers cover early volume |
| WhatsApp Cloud API | Per-conversation pricing (utility templates) |
| Phone OTP (if enabled) | Per-SMS charges via Firebase Authentication |
| reCAPTCHA Enterprise (App Check) | Free tier then per-assessment pricing |
