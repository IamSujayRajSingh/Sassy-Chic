# Go-live runbook: live store with Cash on Delivery

_Project `sassy-de13e` · domain https://www.sassychic.co.in · prepared 5 December 2026_

This runbook takes the storefront from the preview build (sample data held in the browser, demo checkout) to the **live store**:
- the catalogue, customer accounts and orders are stored in Firestore through Cloud Functions;
- customers can order with **Cash on Delivery** on the single-page checkout;
- **online payment (Razorpay) is built but switched off** until keys are added (see step 7).

Decisions recorded with the store owner on 5 December 2026:
- Publish the 16 launch styles shown on the site today as live listings. Their photos are generated campaign art and stock levels are starting values; update both in **Admin → Products**.
- Launch with App Check **not enforced** (`ENFORCE_APP_CHECK=false`). Security rules, server-side validation and rate limits still apply. Register App Check later and set it back to `true`.
- First Super Admin: **sujayraj4@gmail.com**.

Run the steps **in this order**. The App Hosting switch (step 5) must come after the backend and data exist, otherwise the live site shows "temporarily unavailable".

## 1. Secrets for integrations that are not used yet

Each secret a Function declares must exist before deploy. Unused integrations get the literal value `disabled`, which the code treats as "not configured". `RAZORPAY_KEY_SECRET` already exists; leave it alone.

```powershell
"disabled" | Set-Content -NoNewline -Encoding ascii $env:TEMP\disabled.txt
foreach ($s in 'RAZORPAY_WEBHOOK_SECRET','SHIPROCKET_CREDENTIALS','SHIPPING_WEBHOOK_SECRET','WHATSAPP_ACCESS_TOKEN','WHATSAPP_PHONE_NUMBER_ID','EMAIL_PROVIDER_API_KEY','META_CAPI_ACCESS_TOKEN') { npx -y firebase-tools@15 functions:secrets:set $s --data-file $env:TEMP\disabled.txt --project sassy-de13e --non-interactive }
Remove-Item $env:TEMP\disabled.txt
```

## 2. Deploy rules, indexes, Storage rules and Functions

`functions/.env.sassy-de13e` holds the production parameters. It is a local file and gitignored; there are no secrets in it. Deploy from this machine:

```powershell
npx -y firebase-tools@15 deploy --only "firestore:rules,firestore:indexes,storage,functions" --project sassy-de13e
```

Check that the catalogue endpoint answers. It returns an empty list until step 3 is done:

```powershell
curl.exe -s "https://asia-south1-sassy-de13e.cloudfunctions.net/catalogue?resource=list"
```

## 3. Publish the launch catalogue

The scripts below use Google Application Default Credentials. One-time setup: install the Google Cloud CLI, then sign in.

```powershell
winget install Google.CloudSDK
```
```powershell
gcloud auth application-default login
```

Run a dry run first. It reads only and prints what it would create:

```powershell
npm run import:launch-catalogue -- --project sassy-de13e
```

Then apply it. This creates missing documents only; existing data is never overwritten:

```powershell
npm run import:launch-catalogue -- --project sassy-de13e --apply
```

To undo, run `--rollback`. That removes only the documents this import created; orders are untouched.

## 4. Firebase Authentication

Firebase console → Authentication:
- **Sign-in method:** enable **Email/Password**.
- **Settings → Authorized domains:** add `www.sassychic.co.in` and `sassychic.co.in`.

Guest checkout works without an account. Accounts are needed for order history and the admin.

## 5. Switch App Hosting to the live store

`apphosting.yaml` already contains the change:
- `PUBLIC_DATA_MODE=firebase`;
- `PUBLIC_NOINDEX=false`;
- `PUBLIC_SITE_URL=https://www.sassychic.co.in`.

Push `main`; App Hosting rolls out automatically in about 5–10 minutes.

```powershell
git push origin main
```

## 6. First Super Admin

1. Sign up at https://www.sassychic.co.in/account with **sujayraj4@gmail.com**.
2. Verify the email address using the link Firebase sends.
3. Grant the role:

```powershell
npm run create-admin -- --project sassy-de13e --email sujayraj4@gmail.com --role super_admin
```

4. Sign out and back in, then open https://www.sassychic.co.in/admin.

COD orders appear in **Admin → Orders**: confirm them, then ship them with the courier and AWB number (manual shipping until Shiprocket is connected).

## 7. Later: enable online payment (Razorpay)

1. Set the secret: `npx -y firebase-tools@15 functions:secrets:set RAZORPAY_KEY_SECRET --project sassy-de13e`. Paste the secret when prompted; never put it in a file in the repo.
2. Set `RAZORPAY_KEY_ID=rzp_live_…` in `functions/.env.sassy-de13e` and set the webhook secret `RAZORPAY_WEBHOOK_SECRET`.
3. Redeploy Functions: `npx -y firebase-tools@15 deploy --only functions --project sassy-de13e`.
4. In `apphosting.yaml`, uncomment `PUBLIC_RAZORPAY_KEY_ID` with the same key id, then push `main`.

Checkout then offers "Pay online" automatically. Until then it reads "Online payment is coming soon" and pre-selects Cash on Delivery.

## Shared Firebase project: the iOS/Android apps

`sassy-de13e` also serves the existing iOS/Android shopping apps. They use the client SDK directly, with their own collections:
- `products`, `orders`, `users`;
- `category`, `subCategory`, `brands`, `banner`, `coupon`, `adminUser`, `companyInformation`.

To keep the two systems apart:

- **Separate namespace:** every website collection is stored with the prefix **`site_`** (`site_products`, `site_orders`, `site_users`, …; see `functions/src/lib/collections.ts`). The website never reads, writes or triggers on app documents.
- **Firestore rules:**
  - `site_*` is deny-by-default (server-only), apart from the public catalogue and a customer's own profile and orders;
  - everything else keeps the apps' previous **open** access.
- **Storage rules:**
  - `public-media/` and `private/` belong to the website;
  - every other path keeps the apps' previous open access.
- **The apps' open access is a security risk:** anyone can read or change app users, orders and the `adminUser` record. It was like this before the website. The apps should move to Firebase Authentication with per-user rules.

**Incident, 5 Dec 2026:**
- **19:28 IST:** the first website deploy replaced the project's fully-open rules with the website's deny-by-default rules, so the apps could not read or write Firestore/Storage.
- **About 19:50 IST:** split rules restored the apps' access.
- **Same time:** 16 website products imported into the shared `products` collection at 19:45 IST were removed again (rollback), and the website moved to the `site_` namespace.
- **Unverified:** the first deploy ran with `--force`, which removes Firestore indexes that are not in `firestore.indexes.json`. If an app query reports "requires an index", open the link in the error to recreate it.

## About the gcloud sign-in

Customers and staff never use gcloud. They sign in on the website with **email and password** (Firebase Authentication), or check out as guests. `gcloud auth application-default login` is only a developer credential on the computer that runs the one-off scripts (`import:launch-catalogue`, `create-admin`).

## Verification checklist after go-live

- [ ] Home, collection, product, cart and checkout pages load on www.sassychic.co.in, with no "Development preview" bar.
- [ ] A real low-value COD test order goes through and appears in Admin → Orders. Cancel it there afterwards so the stock is released.
- [ ] `/pages/privacy-policy` returns 404 (draft, unpublished) until it is approved and published.
- [ ] `robots.txt` and `sitemap.xml` allow indexing, and canonical URLs use www.sassychic.co.in.

## Rollback

- **Site:** Firebase console → App Hosting → `sassychic` → Rollouts → roll back to the previous rollout (the preview build), or revert the `apphosting.yaml` commit and push.
- **Data:** `npm run import:launch-catalogue -- --project sassy-de13e --rollback`.
