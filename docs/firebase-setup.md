# Firebase setup

Use **separate Firebase projects** for each environment:

| Environment | Project id (suggested) | Purpose |
| --- | --- | --- |
| Local | `demo-sassy-chic` | Emulator Suite only (the `demo-` prefix guarantees no cloud resources are touched) |
| Staging | `sassy-chic-staging` | Test-mode Razorpay, Shiprocket test address, staging Worker |
| Production | `sassy-chic-prod` | Live — deploy only with written approval |

The Firebase CLI is used via `npx -y firebase-tools@15 …` (no global install needed). Sign in once with `npx -y firebase-tools@15 login`.

## 1. Create each cloud project

1. Firebase console → **Add project** → enable Google Analytics only if you will use GA4 there.
2. Upgrade to the **Blaze** plan (required for 2nd-gen Functions, secrets and outbound calls to Razorpay/Shiprocket). Set a **budget alert** in Google Cloud Billing.
3. **Firestore** → Create database → *Native mode*, location **asia-south1 (Mumbai)**.
4. **Storage** → Get started → same region.
5. **Authentication** → Sign-in method:
   - Email/Password: enable.
   - Google: enable (optional) and set `PUBLIC_AUTH_GOOGLE=true`.
   - Phone: enable (optional), add test phone numbers for staging, set `PUBLIC_AUTH_PHONE=true`. Phone auth sends real SMS (billed) and uses reCAPTCHA.
   - **Settings → Authorized domains:** add `www.sassychic.co.in`, `sassychic.co.in`, the staging `*.workers.dev` hostname, and `localhost`.
   - Optionally enable email enumeration protection.
6. **Project settings → Your apps → Web app** → copy the config into the Cloudflare build variables (`PUBLIC_FIREBASE_*`).

## 2. App Check

1. Google Cloud console → **reCAPTCHA Enterprise** → create a *website* key for your domains.
2. Firebase console → **App Check** → register the web app with reCAPTCHA Enterprise and that key.
3. Put the site key in `PUBLIC_FIREBASE_APP_CHECK_SITE_KEY`.
4. Functions enforce App Check when `ENFORCE_APP_CHECK=true` (default). For local debugging use the emulator (App Check is not enforced there). Turn on enforcement for **Firestore** and **Storage** in the App Check console after verifying traffic.

## 3. Functions parameters and secrets

Non-secret parameters per project: copy `functions/.env.example` to `functions/.env.sassy-chic-staging` (and `.env.sassy-chic-prod`) and fill:

| Name | Example |
| --- | --- |
| `RAZORPAY_KEY_ID` | `rzp_test_…` (staging) / `rzp_live_…` (production) |
| `ENFORCE_APP_CHECK` | `true` |
| `ALLOWED_ORIGINS` | `https://www.sassychic.co.in,https://sassychic.co.in` |
| `SITE_URL` | `https://www.sassychic.co.in` |
| `EMAIL_PROVIDER` / `EMAIL_FROM` | `resend` or `sendgrid` / `orders@sassychic.co.in` |
| `META_PIXEL_ID` | Pixel id used for Conversions API |
| `WHATSAPP_TEMPLATE_LANG` | `en` |

Secrets (Google Secret Manager). **Every** secret must exist before deploying; set unused ones to the literal `disabled`:

```powershell
npx -y firebase-tools@15 functions:secrets:set RAZORPAY_KEY_SECRET --project sassy-chic-staging
```

Repeat for: `RAZORPAY_WEBHOOK_SECRET`, `SHIPROCKET_CREDENTIALS` (JSON: `{"email":"…","password":"…","pickupLocation":"Primary","pickupPin":"110001"}`), `SHIPPING_WEBHOOK_SECRET`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `EMAIL_PROVIDER_API_KEY`, `META_CAPI_ACCESS_TOKEN`.

Never commit secret values. Local emulator values live in `functions/.secret.local` (git-ignored).

## 4. Deploy order (staging first)

```powershell
npm --prefix functions install
```

```powershell
npx -y firebase-tools@15 deploy --only firestore:rules,firestore:indexes,storage --project sassy-chic-staging
```

```powershell
npx -y firebase-tools@15 deploy --only functions --project sassy-chic-staging
```

Then:

1. Note the `catalogue` function URL (`https://asia-south1-<project>.cloudfunctions.net/catalogue`) → set `PUBLIC_CATALOGUE_API_URL` in Cloudflare.
2. Configure the **TTL policy** for `rateLimits.expiresAt` if the CLI reports it pending (Firestore → TTL).
3. Seed **real** catalogue data through the admin dashboard or CSV import (the development seeder refuses non-`demo-` projects).
4. Deploy the Cloudflare Worker ([cloudflare-deployment.md](cloudflare-deployment.md)).
5. Register webhooks ([integrations.md](integrations.md)).

Wait for composite indexes to finish building (Firestore → Indexes) before testing order lists.

## First administrator

1. The owner signs up on the website (`/account`) and verifies their email.
2. On a trusted machine with project Owner access:

```powershell
gcloud auth application-default login
```

```powershell
npm run create-admin -- --project sassy-chic-staging --email owner@example.com --role super_admin
```

3. The owner signs out and back in, then opens `/admin`. Further team members are granted roles from **Admin → Team & audit log**. Public users can never assign roles: claims are set only by the Admin SDK, and the rules deny writes to `admins`.

## Local Emulator Suite

See README §2. Notes:

- Requires Java 21. Ports: Auth 9099, Functions 5001, Firestore 8080, Storage 9199, UI 4000.
- `npm run emulators` imports/exports `./emulator-data` (git-ignored; may contain test personal data).
- `npm run seed` refuses to run unless the project id starts with `demo-`.
- Notifications are logged, not sent, in the emulator.

## Backups

Enable **Firestore point-in-time recovery** and scheduled exports (Firestore → Disaster recovery) in production before launch.
