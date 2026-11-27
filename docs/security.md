# Security

| Control | Implementation |
| --- | --- |
| Deny-by-default data rules | `firestore.rules`: browsers may read only `publicProducts`, their own `users/{uid}` (+ addresses) and their own orders. No client writes anywhere. `storage.rules`: public media readable; uploads only by verified admins with media roles, by folder, UUID file name, MIME type and size. |
| Server-side authorization | Every admin operation calls `requirePermission(actor, permission)` (`shared/roles.ts`). Roles come from the `storeRole` custom claim, honoured only for **verified email** accounts. Hiding UI is cosmetic only. |
| Least privilege roles | Super Admin, Store Manager, Inventory Manager, Order Manager, Content Manager, Customer Support — permission matrix in `shared/roles.ts`. Customer data export is Super-Admin only; refunds need `orders:refund`. |
| Admin provisioning | `scripts/create-admin.ts` (ADC, verified email required) and Admin → Team (Super Admin). Claims are set only by the Admin SDK; tokens are revoked on change. |
| App Check | reCAPTCHA Enterprise in the browser; callables enforce App Check via `ENFORCE_APP_CHECK` (default true). |
| Input validation | Zod schemas (`shared/schemas.ts`) on every server entry point; unknown attribution keys rejected; ids, SKUs, PINs, phones and emails validated. |
| Price/stock integrity | Server re-prices from Firestore; client totals are only compared, never trusted. Transactions + deterministic movement ids prevent overselling and double deduction. |
| Webhooks | Razorpay: HMAC-SHA256 over the exact raw body, constant-time compare, event-id de-duplication. Shiprocket: token header compared in constant time, payload de-duplication. |
| Idempotency | Order ids derive from the customer key + client idempotency key; `settlePaid`, reservation expiry and notifications are idempotent. |
| Rate limiting | Per-operation fixed-window limits per uid or hashed IP in Functions; Cloudflare WAF/rate-limit rule for search. |
| XSS | Astro/React escape by default. Admin-managed pages use an escaping markdown renderer (`shared/markdown.ts`, safe link schemes only). JSON-LD is serialised with `<`, `>` and `&` escaped. |
| CSP & headers | Middleware sets CSP (`default-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`, allow-listed script/connect/frame hosts), HSTS, `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, COOP. |
| CSRF | No cookie-authenticated state-changing endpoints exist. Firebase callables use bearer ID tokens, so cross-site requests cannot act as the user. |
| CORS | Callables restricted to `ALLOWED_ORIGINS`; the catalogue endpoint is public read-only data. |
| Caching & PII | Private routes `no-store` + `noindex`; personal data never in cacheable HTML. Guest order access uses a random token whose SHA-256 is stored. Tracking needs order number + matching email/phone and returns a minimal view without address. |
| Logging | Errors are logged with codes only — no request bodies, tokens, OTPs or payment payloads. |
| Payment data | Card numbers and UPI PINs are handled entirely by Razorpay Checkout. |
| Secrets | Firebase Secret Manager; `.env*`, `.secret.local`, service accounts and emulator exports are git-ignored. No secrets are needed by Cloudflare. |
| Demo safety | The demo payment provider exists only in the browser preview or when `FUNCTIONS_EMULATOR=true`; deployed projects without keys fail closed. The seeder refuses non-`demo-` projects. |

## Known limitations / hardening backlog

1. **CSP allows `'unsafe-inline'` scripts** because Astro island bootstrap and JSON config are inline. Astro 7’s hash-based CSP (`security.csp`) can replace this once third-party tag requirements are final; test it with GTM before enabling.
2. Rate limiting uses Firestore counters (cost scales with traffic). If abuse appears, move to Cloudflare rate limiting in front of Functions or Redis-backed limits.
3. Account deletion is a request queue processed by staff (orders are retained for tax law); automate after the client’s data-retention policy is agreed.
4. DPDP Act 2023 notices, consent records retention and grievance officer details must be added to the privacy policy by the client’s legal adviser.
5. Penetration testing has not been performed.
