# Client launch requirements — Sassy Chic

_Prepared 5 December 2026. Companion to [production-launch-report.md](production-launch-report.md)._

**The commercial launch is blocked.** The policy pages are built and tested locally. The website is **not deployed** with these changes. The items below need information, approvals or access that only the client can provide. Nothing here has been guessed or filled in with placeholders.

Legend: **Blocker**: launch cannot happen without it. **Required**: needed for full operation; a workaround exists. **Recommended**: improves quality or compliance.

## 1. Legal, business and contact details

| # | Item | Status | Priority | Why it is needed / where it is used |
|---|---|---|---|---|
| 1 | **Grievance Officer — name** | Missing | **Blocker** | Consumer Protection (E-Commerce) Rules 2020 require the name of the Grievance Officer on the platform. Enter it in Admin → Settings → Grievance Officer. The Terms page shows only the fields that are filled in; Settings shows a red warning until this is done. |
| 2 | **Grievance Officer — designation** | Missing | **Blocker** | Same rule. Admin → Settings → Grievance Officer. |
| 3 | Grievance Officer — direct phone / postal address | Missing | Required | Optional fields. Without them, the Terms page uses the support email only. |
| 4 | Registered business name, legal entity type and registered address (and GSTIN if displayed) | Not supplied | **Blocker** | The E-Commerce Rules require the legal name and address of the seller/platform. Needed for the Terms, invoices and the contact page. |
| 5 | **Official customer-support email** | Unclear | **Blocker** | The About Us reference says **support@sassychic.co.in**. The Terms and Shipping & Returns references say **info@sassychic.co.in**. All pages currently use **info@** (from Admin → Settings → Contact). Please confirm which mailbox is official and that it is set up and monitored. One setting changes every page. |
| 6 | **Official WhatsApp number** | Missing | Required | WhatsApp links stay hidden until a valid number (10–15 digits, with country code) is saved in Settings. A fake or placeholder number is never shown. |
| 7 | Customer-care phone number and hours | Missing | Recommended | Contact page and support assistant. |

## 2. Policies

| # | Item | Status | Priority | Notes |
|---|---|---|---|---|
| 8 | **Approved Privacy Policy** | Draft only, unpublished | **Blocker** | No reference was supplied. A draft based on the site's real data flows is saved in Admin → Pages → Privacy Policy (draft). It is **not** linked publicly and is excluded from the sitemap. It needs legal review against the DPDP Act 2023 / DPDP Rules 2025, which are being phased in. Confirm the commencement dates in the official Gazette. The draft has no retention periods, because the business must decide them. See the questions below. |
| 9 | **Shipping timelines — clarification** | Ambiguous | **Blocker** | The policy gives processing time of 1–3 business days and delivery of 4–6 (metro) / 6–8 (other) business days. Please confirm whether delivery estimates **include** processing time or come after it. The "at a glance" box currently shows "4–8 business days" for delivery. |
| 10 | Refund timeline and cancellation window wording | Partly given | Required | The Shipping & Returns text is used as supplied. Confirm that the refund method and timing for prepaid vs COD orders match what Razorpay and the bank can deliver. |
| 11 | Sign-off on the published Terms, Shipping & Returns and About Us text | Pending | **Blocker** | The text follows the supplied HTML files exactly, with the client's dates (1 December 2026). A formal "approved" confirmation is still needed. Then tick **Policies approved** in Settings. |

Privacy questions for the client or counsel:
1. How long are order, invoice, account, support-chat and marketing records kept?
2. Who is the contact for data-protection requests? Is it the same person as the Grievance Officer?
3. Which processors are actually used in production (email provider, WhatsApp/Meta, analytics, Shiprocket couriers)? Are any servers outside India?
4. Is a Data Protection Officer needed? (Only if notified as a Significant Data Fiduciary — unlikely at launch.)
5. Is there a minimum age for accounts? How is a parent or guardian's consent handled?

## 3. Catalogue and creative

| # | Item | Status | Priority |
|---|---|---|---|
| 12 | **Actual product catalogue** (names, SKUs, prices, sizes, stock, fabric/care, size charts) | Not supplied: the site runs on a sample catalogue | **Blocker** |
| 13 | **Product photographs** (4–5 per product + colour images) and campaign/editorial images | Not supplied: the site uses placeholder images | **Blocker** |
| 14 | Collaboration / "In Her Words" videos and creator consent | Not supplied: the section is **hidden** until real videos are published | Required |
| 15 | Licensed TT Chocolates font files (used for the whole site) | Not supplied: the interim Figtree font is used | Recommended |
| 16 | Model height and size worn, verified size charts | Not supplied | Required |
| 17 | Social media URLs, blog articles, Careers copy | Partly supplied | Recommended |

## 4. Payments, shipping and notifications

| # | Item | Status | Priority |
|---|---|---|---|
| 18 | **Razorpay live credentials** (key id + secret + webhook secret), KYC complete, settlement account verified | Not configured | **Blocker** |
| 19 | Razorpay **test** credentials for the staging run-through (success, failure, refund, duplicate webhook) | Not configured | **Blocker** |
| 20 | **Shiprocket credentials** (API user, pickup address, webhook token) | Not configured | **Blocker** |
| 21 | Transactional email provider (domain verified: SPF/DKIM/DMARC) | Not configured | **Blocker** |
| 22 | WhatsApp Business API templates (if used) | Not configured | Recommended |

## 5. Hosting, domain and access

| # | Item | Status | Priority | Notes |
|---|---|---|---|---|
| 23 | **Authorisation to deploy to production** | Not given | **Blocker** | AGENTS.md: production deployment, production data changes and DNS changes require explicit client authorisation. |
| 24 | **Domain status** | Connected to the preview | **Blocker** | **www.sassychic.co.in and sassychic.co.in already serve the Firebase App Hosting preview build** (sample catalogue, demo checkout, `noindex`). Any push to `main` changes what the public domain shows. Decide whether to keep this preview on the domain until launch or take it down. |
| 25 | Apex → www redirect | Not configured | Required | Both hostnames currently return 200. Choose one canonical host (www is assumed in the policies) and redirect the other with a 301. |
| 26 | Separate staging Firebase project | Missing | **Blocker** | `.firebaserc` points both `default` and `staging` at `sassy-de13e`. Live-provider tests need a staging project so production data is never touched. |
| 27 | App Check (reCAPTCHA Enterprise site key) | Not registered | **Blocker** | Required by the security rules for staging and production. |
| 28 | Firebase Functions deployment and production `PUBLIC_DATA_MODE=firebase`, `PUBLIC_NOINDEX=false`, `PUBLIC_SITE_URL=https://www.sassychic.co.in` | Not done | **Blocker** | The catalogue Function currently returns 404 (not deployed). |
| 29 | First Super Admin account(s) and staff roles | Not created | **Blocker** | |
| 30 | Google Search Console / Merchant Center access | Not given | Recommended | |

## 6. What is finished vs blocked

| Area | Built | Tested locally | Deployed |
|---|---|---|---|
| About Us, Terms & Conditions, Shipping & Returns pages | ✅ | ✅ unit + e2e + 6 viewports | ❌ |
| Legacy URL redirects, sitemap, canonical/SEO | ✅ | ✅ | ❌ |
| 7-day return/exchange rules, policy versioning, damaged-item review | ✅ | ✅ | ❌ (Functions not deployed) |
| Admin page editor: drafts, publishing, history | ✅ | ✅ unit | ❌ |
| Firestore migration `migrate:policies` | ✅ | ✅ unit (apply/rollback/skip) | ❌ not run on any project |
| Privacy Policy | Draft only | Rendered as a labelled draft in local preview | ❌ blocked on approval |
| Grievance Officer details | Settings fields ready | ✅ (no placeholders shown) | ❌ blocked on client details |
| Live payments, shipping, email | Integration code exists | ❌ no credentials | ❌ |
| Real catalogue and photography | Admin/CSV tools exist | — | ❌ blocked on content |
