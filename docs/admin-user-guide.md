# Store admin guide

Open **https://www.sassychic.co.in/admin** and sign in with your staff account (email must be verified). What you see depends on your role.

## Overview (dashboard)

Choose a date range (Asia/Kolkata business days). Figures come only from real orders:

- **Gross sales** — non-cancelled orders incl. GST and shipping. **Collected** — paid online + COD collected. **Refunds**, **Net sales** = gross − refunds.
- Order counts by status, average order value, payment-method split, bestsellers, low-stock variants, returns and RTO.

## Products

- **New product** → name (slug fills automatically), descriptions, fabric, care, fit, model information, specifications, category, occasions, curated collections, labels, size guide, prices (selling price includes GST; MRP ≥ price), SEO title/description. **Save** creates a draft.
- **Images** → upload (JPEG/PNG/WebP/AVIF, ≤10 MB). First image = primary, second = hover image. Use arrows to reorder; write alt text; tag an image with a colour to show it when that colour is selected.
- **Variants** → *Add variant* per colour × size: SKU (unique), colour name + swatch, size, prices, low-stock threshold, weight, optional variant photos, opening stock.
- **Publish / Unpublish / Archive / Duplicate** from the product header. A product needs one active variant and one image to publish.
- **CSV**: *Export CSV* for a full variant sheet; *Import CSV* with the same columns creates drafts and updates prices. Stock is not imported — use Inventory.

## Inventory

- Columns: **Available** (on hand, not yet shipped), **Reserved** (held for unpaid checkouts, released automatically), **Sellable** = available − reserved.
- **Adjust** → enter + or − units and a reason (received stock, count correction, damaged…). Every change is recorded in movement history and the audit log.
- Filter low/out of stock; **History** shows all movements including checkout reservations, commits and returns.

## Orders

- Filter by order, payment and fulfilment status; search by order number, name, email or phone. **Export CSV** (Order Managers and above).
- Typical prepaid flow: *Placed (paid)* → **Confirm order** → **Create shipment** (Shiprocket or manual courier + AWB) → statuses update from courier webhooks (or click *In transit / Out for delivery / Delivered*).
- COD flow: **Verify & confirm COD** (call the customer if needed) → ship → *Delivered* → **Mark COD collected** when remittance arrives.
- **Cancel** before shipment restocks items; for paid orders the payment becomes *Refund pending* — then use **Refund**.
- **Refund** (full or partial) goes back via Razorpay for online payments; COD refunds are paid manually and recorded here. Order totals themselves can’t be edited — refunds are the audited adjustment.
- **Invoice** opens a printable tax invoice (save as PDF). Confirm GST format with your accountant and enter the GSTIN in Settings.
- Internal **notes** are visible only to staff.

## Returns & exchanges

Customers request returns/exchanges from their account within the configured window. Move each request through *Approved → Pickup scheduled → Received* (restocks automatically) → *Refunded* (enter amount) or *Exchanged* → *Closed*, or *Reject* with a note.

## Customers

Built from orders: segments (first-time, repeat, loyal), lifetime sales, order history, returns, and internal notes. Contact details are personal data — don’t copy them outside the system.

## Coupons

Percentage or fixed; optional max discount, minimum order, product/collection/category scope, first order only, total uses, uses per customer, start/expiry. The server validates all rules at checkout. `SASSY10` is a provisional promotion from the prototype.

## Homepage & banners

- Show/hide, reorder (arrows) and edit sections; schedule campaigns with *Show from / Until*. Click **Publish homepage** to go live (≈1 minute).
- Hero and campaign panels: desktop image, optional mobile image or video, eyebrow, title, description, link label and destination, text alignment and colour.
- Marquee and announcement messages can say “only show when…” (free shipping set, returns/exchanges offered, COD on, or a coupon active) and use `{freeShippingThreshold}`, `{exchangeDays}`, `{returnDays}` so the numbers always match Settings.
- Campaign slides list the client-approved alternative headlines/sublines — click one to use it. **Show image only** hides a campaign's text (used for winterwear until final copy arrives).
- **Footer & newsletter copy**, announcement bar messages, product-page promotion text and the optional footer **QR code** (shown only with an image and an https link — don’t advertise an app that doesn’t exist).

## Collections & categories

- Categories: name, description, tile image, order, visibility.
- Collections: **Manual** (add products and drag order with arrows) or **Rule-based** (e.g. label = new, discount ≥ 20%). Group *Occasion* collections appear under “Shop by occasion”. Add a banner and **editorial tiles** that appear inside the product grid after a given product position.

## Videos & Collaborations

Add vertical (9:16) creator or customer videos for the homepage “community” section: upload an MP4/WebM (compressed, under 40 MB) or paste a YouTube/Instagram link, add a thumbnail and optional captions (.vtt), link a product or collection, then **Publish**. Use the arrows to reorder. **Archive** hides a video but keeps it; **Delete** (from the archived list) removes the record. Only publish videos you have the creator’s permission to use. YouTube videos play on the site only for visitors who accept marketing cookies; others get a “Watch on YouTube” link.

## Blog

Write articles for `/blogs`: title, URL slug, excerpt, category, author, body (same simple formatting as pages, with live preview), cover image, SEO fields, related collections and up to four “Shop the story” products. Save as draft, then **Publish**. Manage the category list at the bottom of the page.

## Pages, size guides, footer

Edit About, Contact & FAQs, policies, lookbook copy, size guides (table editor) and footer links. Formatting: `## Heading`, `- bullet`, `**bold**`, `[link text](/path)`. HTML is not allowed (for security).

## Reviews

Only approve genuine reviews from customers. Approved reviews appear on product pages and in search results’ star ratings.

## Settings (Super Admin)

Shipping fee and free-shipping threshold, COD on/off, limit and fee, reservation time, delivery texts, exchange/return/cancellation windows, refund timeline, GST slabs and GSTIN, contact details, social links, manual delivery zones, COD purchase-event milestone, and **Policies approved** (tick once the business confirms them).

## Team & audit log (Super Admin)

Grant, change or remove roles by account email (the person must have signed up and verified their email). The audit log lists every admin change with who, what and when.
