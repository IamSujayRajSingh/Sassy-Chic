# Integrations

All vendors are behind adapters and can be replaced. Without credentials each integration is **disabled** (or, for payments in the local emulator only, a labelled demo dialog) — nothing simulates real payments, shipments or messages in staging/production.

| Integration | Adapter | Credentials | Status without credentials |
| --- | --- | --- | --- |
| Razorpay payments | `functions/src/payments/razorpay.ts` | `RAZORPAY_KEY_ID` param, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Online payment unavailable; COD still works |
| Shiprocket shipping | `functions/src/shipping/shiprocket.ts` | `SHIPROCKET_CREDENTIALS`, `SHIPPING_WEBHOOK_SECRET` | Manual shipping (admin enters courier + AWB; zone-based estimates only if configured) |
| Email (Resend or SendGrid) | `functions/src/notifications/dispatch.ts` | `EMAIL_PROVIDER`, `EMAIL_FROM`, `EMAIL_PROVIDER_API_KEY` | Skipped (outbox marks as sent-skipped) |
| WhatsApp Cloud API | same | `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` | Skipped |
| Meta Conversions API | same | `META_PIXEL_ID`, `META_CAPI_ACCESS_TOKEN` | Skipped |
| GA4 / GTM / Meta Pixel | `src/lib/analytics/index.ts` | `PUBLIC_GA_MEASUREMENT_ID`, `PUBLIC_GTM_ID`, `PUBLIC_META_PIXEL_ID` | Not loaded |
| Merchant Center feed | `src/pages/merchant-feed.xml.ts` | none | Available at `/merchant-feed.xml` |

## Setting the provider secrets

`scripts/set-provider-secrets.ps1` checks the Razorpay key and the Shiprocket API user against each provider. It then saves the four secrets in Secret Manager and writes the Razorpay key id to `functions/.env.<project>`. Secrets are typed in hidden and never stored in the repository. After deploying Functions, run it again with `-WebhookSetup`: it shows the webhook settings and copies each token to the clipboard in turn.

```powershell
powershell -ExecutionPolicy Bypass -File scripts/set-provider-secrets.ps1 -Project sassy-de13e
```

## Razorpay

1. Razorpay dashboard (test mode first) → **API keys** → key id → `RAZORPAY_KEY_ID` (Functions param) and `PUBLIC_RAZORPAY_KEY_ID` (Cloudflare build var); key secret → `RAZORPAY_KEY_SECRET` secret.
2. **Webhooks** → URL `https://asia-south1-<project>.cloudfunctions.net/razorpayWebhook`, secret → `RAZORPAY_WEBHOOK_SECRET`, events: `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`, `refund.processed`, `refund.failed`.
3. Enable payment methods (UPI, cards, net banking, wallets) in the dashboard. COD is a separate store flow.
4. Ensure **automatic capture** is on (orders are created with `payment_capture: 1`).

Flow: `placeOrder` (reserve stock) → `startPayment` (server creates Razorpay order for the stored total) → Razorpay Checkout → `verifyPayment` (signature `HMAC_SHA256(order_id|payment_id)` + server fetch of the payment, amount must match) → `settlePaid` (idempotent). Webhooks and a 10-minute reconciliation job use the same idempotent path. Failed/cancelled payments keep the reservation so the customer can retry until it expires; refunds go through Admin → Order → Refund (Razorpay Refunds API) and are audited. Card details and UPI PINs never touch our systems.

Test: use Razorpay test cards/UPI ids in staging; verify success, failure, closing the window, retry, a duplicated webhook (Dashboard → resend) and a partial refund.

## Shiprocket

1. Create an API user in Shiprocket (Settings → API). Secret `SHIPROCKET_CREDENTIALS` = `{"email":"api-user@…","password":"…","pickupLocation":"<pickup nickname>","pickupPin":"<pickup PIN>"}`.
2. Webhook (Settings → Webhooks): URL `https://asia-south1-<project>.cloudfunctions.net/shippingWebhook`, token → `SHIPPING_WEBHOOK_SECRET` (sent as `x-api-key`).
3. Serviceability and estimated delivery come from Shiprocket responses. If Shiprocket is unreachable the store falls back to admin-managed zones; with no zones it confirms delivery without promising a date.
4. Admin → Order → **Create shipment** → *Logistics provider* creates the Shiprocket order, assigns an AWB and fetches the label URL. Status webhooks map to in transit / out for delivery / delivered / NDR / RTO (RTO delivered restocks automatically).
5. Reverse pickups for returns: create them in Shiprocket and record status in Admin → Returns (API automation is a follow-up).

## Email & WhatsApp

- Email: choose `EMAIL_PROVIDER=resend` (simple) or `sendgrid`; verify the sending domain (SPF/DKIM) — DNS change requires approval.
- WhatsApp Cloud API: approve templates named `sassy_order_confirmation`, `sassy_order_shipped`, `sassy_order_delivered`, `sassy_order_cancelled`, `sassy_refund_initiated`, `sassy_return_update` with two body parameters (first name, order number). Messages are sent only to customers who opted in at checkout.
- Messages are queued in `notifications` inside the same transaction as the order change and delivered every 2 minutes with exponential backoff (6 attempts).

## Newsletter

Sign-ups are stored in `newsletterSubscribers` with the exact consent sentence, its version and timestamp; repeat sign-ups are de-duplicated. Each subscriber has an unsubscribe token: include `https://www.sassychic.co.in/unsubscribe?id=<docId>&token=<unsubscribeToken>` in marketing emails (or sync subscribers to your email marketing tool and use its unsubscribe, keeping both in step).

## Analytics & advertising

Consent banner (essential / analytics / marketing). Tags load only after consent.

| Store event | GA4 (dataLayer) | Meta Pixel | When |
| --- | --- | --- | --- |
| PageView | automatic | `PageView` | Every page (after consent) |
| ViewContent | `view_item` | `ViewContent` | Product page |
| Search | `search` | `Search` | Search submitted |
| AddToWishlist | `add_to_wishlist` | `AddToWishlist` | Heart tapped |
| AddToCart | `add_to_cart` | `AddToCart` | Bag add / quick add |
| InitiateCheckout | `begin_checkout` | `InitiateCheckout` | Bag → checkout |
| AddPaymentInfo | `add_payment_info` | `AddPaymentInfo` | Payment window opened / COD chosen |
| Purchase | `purchase` | `Purchase` | See below |

The order's `consent.analytics` / `consent.marketing` come from the visitor's **cookie choices** (not the checkout email opt-in, which is stored separately as `consent.emailOffers`), so Conversions API events follow the same consent as the browser Pixel. Withdrawing consent later updates Google Consent Mode and revokes Meta Pixel consent in the open page.

All events carry `currency: INR`, product ids, quantities and values only — no names, emails, phone numbers or payment data.

### Purchase events

- **Prepaid:** fired on the confirmation page only after the server shows `paymentStatus = paid`. `event_id` = internal order id, stored in `localStorage` so refreshes never re-fire. The server sends the same `event_id` via Conversions API (hashed email/phone only, with consent) for de-duplication.
- **COD:** the browser does **not** fire Purchase at placement. The server sends Purchase via CAPI when the order reaches the configured milestone (`codPurchaseMilestone`, default *order verified & confirmed* by the team; can be set to *delivered*). GA4 COD purchases can be imported from the order export if required.

Attribution: UTM parameters, `gclid`, `fbclid` (session) and `_fbp`/`_fbc` (only with marketing consent) are stored on the order for reporting.

## Google Merchant Center

Feed URL: `https://www.sassychic.co.in/merchant-feed.xml` (RSS 2.0, one item per SKU with `item_group_id`, live price/sale price and availability; published products only). Add it as a scheduled fetch (daily). Provide GTINs later if available (`identifier_exists` is currently `no`).
