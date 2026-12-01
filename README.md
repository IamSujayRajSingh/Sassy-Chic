# Sassy Chic — D2C fashion storefront

Premium women’s western wear storefront for **Sassy Chic** (sassychic.co.in).

- **Storefront:** Astro 7 + React islands + Tailwind 4, server-rendered on **Cloudflare Workers** (Workers Static Assets).
- **Backend:** **Firebase** — Authentication, Cloud Firestore, Cloud Storage, Cloud Functions (2nd gen, `asia-south1`), App Check.
- **Business logic** (pricing, coupons, stock, orders, payments, returns, admin) lives once in [`shared/services`](shared/services) and runs in Cloud Functions, in the in-browser demo preview, and in the test suite.

> **Status:** feature-complete for development and staging. **Not production-ready** until live Firebase/Razorpay/Shiprocket credentials are configured and tested in staging, the client approves policies and supplies real photography/fonts. See [docs/launch-checklist.md](docs/launch-checklist.md).

---

## 1. Quick start — see the site in 3 commands (no Firebase needed)

Requirements: **Node.js 22.12 or newer** (check with `node -v`). Works in Windows PowerShell, macOS and Linux terminals.

```powershell
npm install
Copy-Item .env.example .env
npm run dev
```

(macOS/Linux: use `cp .env.example .env`.)

Open **http://localhost:4321**. This **preview mode** (`PUBLIC_DATA_MODE=preview`) uses the bundled development catalogue (the 16 prototype styles) and runs the real checkout/admin logic **inside your browser** with a clearly labelled demo payment dialog. Nothing is charged, shipped or emailed.

- Store admin: **http://localhost:4321/admin** → pick a demo role (Super Admin, Store Manager, …).
- Admin edits in preview are stored in *your browser only*; the server-rendered storefront keeps showing the bundled sample catalogue. Use the Firebase Emulator Suite (below) to see admin edits on the storefront.
- After adding new component files while `npm run dev` is running, restart the dev server if new styles don’t appear.

## 2. Run the full stack locally with the Firebase Emulator Suite

Additional requirement: **Java 21** (for the Firestore/Storage emulators). On Windows: `winget install EclipseAdoptium.Temurin.21.JDK`, then open a new terminal so `java` is on the PATH (or install the Temurin 21 JDK from adoptium.net).

```powershell
npm install
npm --prefix functions install
npm run functions:build
Copy-Item functions/.env.local.example functions/.env.local
Copy-Item functions/.secret.local.example functions/.secret.local
```

Edit `.env`:

```dotenv
PUBLIC_DATA_MODE=firebase
PUBLIC_FIREBASE_EMULATORS=true
PUBLIC_FIREBASE_PROJECT_ID=demo-sassy-chic
PUBLIC_FIREBASE_API_KEY=demo-key
PUBLIC_FIREBASE_AUTH_DOMAIN=demo-sassy-chic.firebaseapp.com
PUBLIC_CATALOGUE_API_URL=http://127.0.0.1:5001/demo-sassy-chic/asia-south1/catalogue
```

Then use three terminals:

```powershell
npm run emulators
```

```powershell
npm run seed
```

```powershell
npm run dev
```

`npm run seed` loads the development catalogue and creates two **emulator-only** accounts (an admin and a customer) and prints their one-time generated passwords. Emulator UI: http://127.0.0.1:4000. Payments use the emulator-only demo dialog unless you put Razorpay **test** keys in `functions/.env.local` / `functions/.secret.local`.

## 3. Tests and checks

```powershell
npm run check
```

```powershell
npm run lint
```

```powershell
npm test
```

```powershell
npm run build
```

```powershell
npx playwright install chromium
```

```powershell
npm run test:e2e
```

Emulator suites (need Java 21):

```powershell
npm run test:rules
```

```powershell
npm run test:integration
```

`npm run verify` runs check + lint + unit tests + build. Results are recorded in [docs/testing-report.md](docs/testing-report.md).

## 4. Configure Firebase, Cloudflare, payments and shipping

| Task | Guide |
| --- | --- |
| Create Firebase projects (staging, production), Auth providers, App Check, secrets, deploy Functions/rules/indexes | [docs/firebase-setup.md](docs/firebase-setup.md) |
| Create the first administrator | `npm run create-admin -- --project <id> --email <verified email> --role super_admin` — see [firebase-setup.md](docs/firebase-setup.md#first-administrator) |
| Connect Cloudflare Workers, Git integration, domain, redirects, cache rules, rollback | [docs/cloudflare-deployment.md](docs/cloudflare-deployment.md) |
| **Alternative:** host the storefront on Firebase App Hosting (step-by-step) | [docs/firebase-app-hosting.md](docs/firebase-app-hosting.md) |
| Razorpay, Shiprocket, WhatsApp, email, GA4/GTM, Meta Pixel + CAPI, Merchant Center | [docs/integrations.md](docs/integrations.md) |
| Daily store operations | [docs/admin-user-guide.md](docs/admin-user-guide.md) |

Client revision 2 changed homepage copy that lives in Firestore. For a project that already has content, run `npm run migrate:revision-2 -- --project <id>` (dry run) and then add `--apply` — see [docs/client-revision-2.md](docs/client-revision-2.md).

Client revision 3 (editorial grid, Quick View, product page, QR widget, support assistant, product questions, Careers) adds optional fields only. For existing content run `npm run migrate:revision-3 -- --project <id>` (dry run), then `--apply`; `--rollback` restores the backed-up documents — see [docs/client-revision-3-delta.md](docs/client-revision-3-delta.md).

Deploy commands (only after staging sign-off; production requires explicit approval):

```powershell
npx -y firebase-tools@15 deploy --only functions,firestore,storage --project sassy-chic-staging
```

```powershell
npm run deploy:staging
```

## 5. Project map

```
shared/            Domain types, money, pricing, inventory, order state machines, schemas, sample data
shared/services/   Business services (checkout, payments, orders, admin, catalogue) + Db interface
src/               Astro pages, layouts, React islands, stores, API adapters, styles (design tokens)
functions/         Cloud Functions: callables, catalogue endpoint, triggers, webhooks, schedules, providers
scripts/           seed-database, create-admin, build-placeholder-images
tests/             unit, services (in-memory), security + integration (emulator), e2e (Playwright)
docs/              Requirements, architecture, schema, setup, deployment, security, testing, launch
references/        Client references (HTML prototype, Web.pdf, changes.docx)
```

## 6. Documentation

[Requirements](docs/requirements.md) · [Client inputs](docs/client-requirements.md) · [Architecture](docs/architecture.md) · [Database schema](docs/database-schema.md) · [Firebase setup](docs/firebase-setup.md) · [Cloudflare deployment](docs/cloudflare-deployment.md) · [Integrations](docs/integrations.md) · [Security](docs/security.md) · [Admin guide](docs/admin-user-guide.md) · [Testing report](docs/testing-report.md) · [Launch checklist](docs/launch-checklist.md)
