# Deploying the storefront to Firebase App Hosting

The storefront is a **server-rendered** Astro app, so it needs a server, not just static files. Classic *Firebase Hosting* only serves static files. Firebase's **App Hosting** service runs the site as a Node.js server on Google Cloud Run, connected to your GitHub repository; every push to `main` redeploys automatically.

The project supports both targets:

| | Cloudflare Workers (default) | Firebase App Hosting |
| --- | --- | --- |
| Build | `npm run build` | `npm run build:firebase` (sets `DEPLOY_TARGET=firebase`) |
| Runs as | Cloudflare edge Worker | Node server on Cloud Run (`node ./dist/server/entry.mjs`) |
| Config | `wrangler.jsonc` | `apphosting.yaml` |
| Support status | Official Astro adapter | App Hosting officially supports Next.js and Angular. Astro runs through its generic Node.js path, which Firebase describes as generally working but not guaranteed. |

Both builds were verified locally: the Node build serves every route with the same headers, and the desktop end-to-end suite passes against it (9/9).

## Current setup

- Firebase project: `sassy-de13e` (also hosts the Sassy iOS and Android apps). `apphosting.yaml` uses its web app `Sassy-Chic-RR`.
- App Hosting backend: `sassychic` in `asia-southeast1`, linked to `IamSujayRajSingh/Sassy-Chic`, root `/`. URL: `https://sassychic--sassy-de13e.asia-southeast1.hosted.app`.
- Steps 1–5 below are already done. To deploy, push to `main` (if automatic rollouts are on) or run:

```powershell
npx -y firebase-tools@15 apphosting:rollouts:create sassychic --git-branch main --project sassy-de13e
```

Because the project is shared with the mobile apps, read the warning in Step 6 before deploying rules, indexes or storage rules.

## What you need

- A Firebase project on the **Blaze (pay-as-you-go)** plan. App Hosting runs on Cloud Run and Cloud Build. Set a budget alert in Google Cloud Billing.
- Owner access to the GitHub repository `IamSujayRajSingh/Sassy-Chic`.
- Node.js 22+ on your computer.

## Step 1 — Create the Firebase project

1. Open https://console.firebase.google.com → **Create a project** (e.g. `sassy-chic-staging`). Start with a staging project; create production later.
2. **Upgrade** → Blaze plan, and set a budget alert.
3. **Build → Firestore Database → Create database** → Native mode, location **asia-south1 (Mumbai)**.
4. **Build → Storage → Get started** → same location.
5. **Build → Authentication → Get started** → enable **Email/Password** (Google and Phone are optional).
6. **Project settings → General → Your apps → Web (`</>`)** → register an app named `Sassy Chic web`. Copy the `firebaseConfig` values; you'll need them in Step 3.

## Step 2 — Sign in to the Firebase CLI

In PowerShell, inside the project folder:

```powershell
npx -y firebase-tools@15 login
```

A browser window opens. Sign in with the Google account that owns the Firebase project. Then link the folder to the project:

```powershell
npx -y firebase-tools@15 use --add
```

Choose your project and give it the alias `staging`.

## Step 3 — Fill in `apphosting.yaml`

Open `apphosting.yaml` and replace each `REPLACE_…` value with your web app config from Step 1.6:

| Variable | Where to find it |
| --- | --- |
| `PUBLIC_FIREBASE_API_KEY` | `apiKey` |
| `PUBLIC_FIREBASE_AUTH_DOMAIN` | `authDomain` |
| `PUBLIC_FIREBASE_PROJECT_ID` | `projectId` |
| `PUBLIC_FIREBASE_STORAGE_BUCKET` | `storageBucket` |
| `PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | `messagingSenderId` |
| `PUBLIC_FIREBASE_APP_ID` | `appId` |
| `PUBLIC_CATALOGUE_API_URL` | Replace `REPLACE_project-id` with your project id |
| `PUBLIC_SITE_URL` | Leave for now — you get the URL in Step 5 |

These values are public (they are visible in any browser). Never put secret keys in this file.

Keep `PUBLIC_DATA_MODE: preview` for the first deploy. The site then runs on the sample catalogue with the clearly labelled demo checkout, so you can review it online before the backend is live. Keep `PUBLIC_NOINDEX: "true"` so search engines don't index it.

Commit and push the file:

```powershell
git add apphosting.yaml
git commit -m "Configure Firebase App Hosting"
git push
```

## Step 4 — Create the App Hosting backend

```powershell
npx -y firebase-tools@15 apphosting:backends:create --project staging
```

Answer the prompts:

1. **Region** — choose the region closest to India from the list offered.
2. **Connect GitHub** — authorise the Firebase GitHub app and select `IamSujayRajSingh/Sassy-Chic`.
3. **Root directory** — `/`
4. **Live branch** — `main`
5. **Automatic rollouts** — Yes (each push to `main` deploys).
6. **Backend name** — e.g. `sassy-chic-web`.

You can do the same from the console: **Build → App Hosting → Get started**.

The first rollout starts automatically and takes about 5–10 minutes. Watch it under **App Hosting → your backend → Rollouts**. If a build fails, open the rollout to see the Cloud Build log.

## Step 5 — Open the site and set its URL

1. When the rollout finishes, App Hosting shows the site URL (it ends in `.hosted.app`). Open it — you should see the Sassy Chic homepage with the “Development preview” notice.
2. Put that URL into `PUBLIC_SITE_URL` in `apphosting.yaml`, then commit and push. This redeploys with correct canonical URLs and sitemap links.
3. **Authentication → Settings → Authorized domains** → add the `.hosted.app` domain.

## Step 6 — Deploy the backend (Cloud Functions, rules, indexes)

> **Shared project warning.** A project has one set of Firestore and Storage rules. If the project also serves mobile apps (as `sassy-de13e` does), deploying `firestore:rules` or `storage` replaces the rules those apps rely on, and `firestore:indexes` may offer to delete their indexes. Merge both apps' rules into `firestore.rules` / `storage.rules` first, or deploy only `functions` (they use their own `sassy-chic` codebase and leave other functions alone).

Required before switching to real data. Follow [firebase-setup.md](firebase-setup.md) §3–4 to set the Functions parameters and secrets. In `functions/.env.<project-id>`, include the App Hosting URL in `ALLOWED_ORIGINS`:

```dotenv
ALLOWED_ORIGINS=https://<your-backend>.hosted.app
SITE_URL=https://<your-backend>.hosted.app
```

Then deploy:

```powershell
npm --prefix functions install
```

```powershell
npx -y firebase-tools@15 deploy --only firestore:rules,firestore:indexes,storage,functions --project staging
```

Do **not** add a `hosting` section to `firebase.json`. App Hosting deploys the storefront from GitHub; `firebase deploy` is only for the backend.

## Step 7 — Create your admin account

1. On the live site, go to `/account` → **Create account** with your email → verify it from the email you receive.
2. On your computer:

```powershell
gcloud auth application-default login
```

```powershell
npm run create-admin -- --project <your-project-id> --email <your email> --role super_admin
```

(`gcloud` comes from the Google Cloud CLI: `winget install Google.CloudSDK`.)

3. Sign out and back in, then open `/admin`.

## Step 8 — Switch from the demo to real data

1. In `/admin`, add categories, products, variants, stock and images (or use **Import CSV**). The development seeder only works on local `demo-` projects, so a real project starts empty.
2. In `apphosting.yaml`, set `PUBLIC_DATA_MODE` to `firebase`. Once App Check is registered ([firebase-setup.md](firebase-setup.md) §2), also add `PUBLIC_FIREBASE_APP_CHECK_SITE_KEY`. Commit and push.
3. Test checkout: COD first, then Razorpay **test mode** ([integrations.md](integrations.md)).

## Step 9 — Custom domain (when you're ready to launch)

**App Hosting → your backend → Settings → Domains → Add custom domain** → `www.sassychic.co.in`. Firebase shows DNS records to add at your domain registrar. Then:

- add the domain to Authentication → Authorized domains
- add it to `ALLOWED_ORIGINS` and `SITE_URL` for Functions, and redeploy Functions
- set `PUBLIC_SITE_URL` to `https://www.sassychic.co.in` and `PUBLIC_NOINDEX` to `"false"`

DNS changes and switching off `noindex` are launch decisions — see [launch-checklist.md](launch-checklist.md).

## Rollback and troubleshooting

- **Roll back:** App Hosting → backend → Rollouts → pick an earlier successful rollout → **Roll back**.
- **Build failed:** open the rollout's Cloud Build log. Common causes are a missing `package-lock.json` (it is committed) or a typo in `apphosting.yaml`.
- **Site loads but says “We’re refreshing the store”:** `PUBLIC_DATA_MODE` is `firebase` but the `catalogue` function isn't deployed yet, or `PUBLIC_CATALOGUE_API_URL` is wrong.
- **Sign-in fails with “unauthorized domain”:** add the site's domain under Authentication → Authorized domains.
- **Checkout calls are blocked (CORS):** the site URL is missing from `ALLOWED_ORIGINS` in the Functions env file; redeploy Functions after fixing it.

## Costs

Cloud Run bills only while requests are served when `minInstances: 0`; the first request after a quiet period is slower (cold start). In production, set `minInstances: 1` for consistent speed, which adds a small fixed monthly cost. Cloud Build minutes, Artifact Registry storage and outbound traffic are billed under Blaze. Check the current pricing page and keep the budget alert on.
