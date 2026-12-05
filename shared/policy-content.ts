import type { AboutContent, ContentPage } from './types';

/**
 * Client-supplied brand and policy content (references/, last updated 1 December 2026), converted to the
 * site's safe markdown. Wording is preserved; only these values are filled from Settings so every page,
 * checkout and the support assistant state the same numbers:
 *   {supportEmail} (info@sassychic.co.in in the references), {returnDays}/{exchangeDays} (7),
 *   {processingTime} (1–3 business days), {metroDelivery} (4–6), {otherDelivery} (6–8).
 * `{{grievance-officer}}` and `{{support-contact}}` render configured details only (never placeholders).
 *
 * These are the defaults used until a page is saved in Admin → Pages (Firestore `pages/{slug}` wins).
 */

const T0 = Date.UTC(2026, 11, 1);
const EFFECTIVE = '2026-12-01';

const TERMS_BODY = `Welcome to Sassy Chic.

These Terms & Conditions govern your access to and use of [www.sassychic.co.in](https://www.sassychic.co.in) (the “Website”) and any purchases made through it. The Website offers women's fashion apparel and related products directly to customers.

In these Terms, “Sassy Chic,” “we,” “us” and “our” refer to the business operating this Website. “You,” “your” and “customer” refer to anyone accessing the Website or purchasing products through it.

By browsing our Website, creating an account or placing an order, you agree to these Terms & Conditions, our [Privacy Policy](/pages/privacy-policy), and our [Shipping & Returns Policy](/pages/shipping-and-returns-policy). Please read these terms carefully before making a purchase.

## About Sassy Chic

Sassy Chic is a direct-to-consumer (D2C) women's fashion brand committed to offering stylish apparel for modern women. Our collections are designed to help customers express their personal style through contemporary fashion.

We aim to provide an enjoyable and reliable online shopping experience through accurate product information, transparent pricing and customer support.

| Brand Name | Sassy Chic |
| Website | [https://www.sassychic.co.in](https://www.sassychic.co.in) |
| Business Name | Sassy Chic |
| Customer Support Email | [{supportEmail}](mailto:{supportEmail}) |

## Eligibility to Use the Website

You may use this Website if you are legally capable of entering into a binding contract under applicable Indian law.

Individuals below 18 years of age may use the Website only under the supervision of a parent or legal guardian, who is responsible for any purchases made on their behalf.

By placing an order, you confirm that the information provided by you is accurate, complete and up to date.

## Products and Descriptions

We make reasonable efforts to display our products, descriptions, sizes, colours, fabrics and other details as accurately as possible. However, please note that:

- Actual colours may vary slightly depending on your screen, device settings and lighting conditions.
- Product measurements and fit may vary slightly depending on the design, fabric and manufacturing process. Please refer to the size guide on the product page before ordering.
- Styling images and accessories are illustrative unless expressly included in the product description.
- Product availability may change without prior notice.
- Please follow the care instructions provided with each product. Damage caused by not following them may not be covered under our return policy.

We reserve the right to update product descriptions, images, specifications and availability where necessary. Such changes will not override rights you have already acquired under applicable law.

## Pricing and Taxes

All prices displayed on the Website are in Indian Rupees (INR), unless stated otherwise.

Applicable taxes and any additional delivery or other charges will be disclosed as required and displayed during checkout, where applicable.

We make reasonable efforts to ensure that prices and product information are accurate. If a material pricing or listing error is identified, we may contact you to explain the issue and discuss the available options before proceeding with the order.

We reserve the right to revise prices, promotional offers and product availability for future purchases. A price change will not automatically alter the price of an order that has already been confirmed, except where correction or cancellation is permitted under applicable law.

## Orders and Order Confirmation

When you place an order on Sassy Chic, you are submitting a purchase request for the selected products.

After receiving your order, we may send an acknowledgement by email, SMS or another available communication channel. An acknowledgement of receipt does not necessarily mean that the order has been finally accepted or dispatched.

Orders are subject to product availability, payment verification, accurate shipping information and applicable fraud-prevention checks.

We reserve the right to decline or cancel an order where there is a legitimate reason, including suspected fraudulent activity, an inventory error, a material pricing error or an inability to fulfil the order. Where payment has already been collected for an order cancelled by us, the amount paid will be returned to you in accordance with applicable law.

If an order is cancelled or requires clarification, we will make reasonable efforts to inform you using the contact details provided at checkout.

## Payments

Sassy Chic may offer payment methods displayed at checkout, which may include prepaid online payments, supported digital payment methods and cash on delivery, where available.

By completing a purchase, you confirm that you are authorised to use the selected payment method.

Online payments may be processed by third-party payment service providers. Their services may be subject to separate terms and privacy practices.

> **Stay safe:** We never ask customers to disclose their complete payment card details, PINs or one-time passwords (OTPs) to our customer support team. Please do not share such confidential information with anyone.

Cash-on-delivery availability, order limits and any applicable conditions will be communicated at checkout.

## Shipping and Delivery

We aim to process and dispatch orders within the estimated time communicated on the Website or in your order confirmation.

Delivery timelines are estimates and may be affected by courier operations, public holidays, weather conditions, remote delivery locations, logistical disruptions or other circumstances beyond our reasonable control.

Customers are responsible for providing a complete and accurate delivery address and a reachable phone number. Incorrect or incomplete details may delay delivery.

If a shipment is delayed, returned to us or marked as undeliverable, please contact our customer support team for assistance.

Shipping charges, delivery estimates, free-shipping thresholds and other delivery conditions are governed by our [Shipping & Returns Policy](/pages/shipping-and-returns-policy) and the information displayed at checkout.

## Returns and Exchanges

We want you to feel confident when shopping with Sassy Chic. Return, exchange and cancellation requests will be handled according to our [Shipping & Returns Policy](/pages/shipping-and-returns-policy).

Return and exchange requests must be made within **{returnDays} days** of delivery. Requests made after {returnDays} days will not be accepted. Sassy Chic does not offer refunds for change-of-mind returns; eligible returns are handled as exchanges, subject to availability.

The policy covers:

- The {returnDays}-day return and exchange period.
- Product condition and original packaging requirements.
- Treatment of sale items, promotional purchases and other specially identified products.
- Procedures for reporting defective, damaged, incorrect or missing items.

Please review the policy before placing an order.

Where a return or exchange is accepted, the product may need to be unused, unwashed and unworn, with its original tags and packaging intact, subject to the applicable policy and legal requirements.

If you receive an incorrect, damaged or defective product, please contact us promptly with your order details and supporting photographs, where available, so that we can assess and resolve the issue. Where a replacement is not possible, the matter will be resolved as required under applicable consumer law.

Nothing in these Terms is intended to exclude or restrict any mandatory consumer rights or remedies available to you under applicable law.

## Order Cancellation

Cancellation requests may be submitted through our customer support channels listed on this page.

Whether an order can be cancelled depends on its processing and dispatch status and the cancellation terms in our [Shipping & Returns Policy](/pages/shipping-and-returns-policy). Once an order has been dispatched, cancellation may no longer be possible through the ordinary cancellation process, and the applicable return procedure may apply.

If we cancel an order after receiving payment, the amount paid will be returned to you in accordance with applicable law.

## Promotions, Discounts and Offers

Sassy Chic may offer promotional codes, discounts, seasonal sales and other special offers from time to time. Unless otherwise stated in the relevant offer:

- Promotional offers are subject to their stated validity period and conditions.
- A discount code may be limited to eligible products, customers or orders.
- Certain offers may not be combined with other promotions.
- Offers may be subject to stock availability.
- Promotional benefits may not be transferable or redeemable for cash unless expressly stated.

The specific terms displayed alongside an offer will apply to that offer. We may withdraw or modify future promotional offers, subject to applicable law and any rights already accrued to customers.

## Customer Accounts and Information

If the Website allows you to create an account, you are responsible for maintaining the confidentiality of your login credentials and for activities carried out through your account, subject to applicable law.

You agree to provide accurate information when registering, placing orders or contacting us.

Please notify us promptly if you suspect unauthorised access to your account. We may restrict or suspend access where reasonably necessary to protect customers, the Website or our business from fraud, security risks or misuse.

Our collection, use, storage and processing of personal information are described in our [Privacy Policy](/pages/privacy-policy).

## Acceptable Use of the Website

You agree not to:

- Use the Website for unlawful, fraudulent or misleading purposes.
- Interfere with the operation, security or availability of the Website.
- Attempt to gain unauthorised access to accounts, systems or data.
- Upload malicious code or engage in activities that may harm the Website.
- Use automated tools to extract Website content or product information in an unauthorised manner.
- Reproduce or commercially exploit our content without permission.
- Submit false order details, payment information or customer service claims.

We may take reasonable steps to investigate suspected misuse and restrict access where justified, subject to applicable law.

## Intellectual Property

All Website content, including brand names, logos, product photographs, campaign images, graphics, text, designs, layouts and other original materials, is owned by or licensed to Sassy Chic, unless otherwise indicated.

You may access and use this content for personal, non-commercial shopping purposes.

You must not copy, reproduce, modify, distribute, publish, sell or commercially use our content without prior written permission from the relevant rights holder.

Unauthorised use of our intellectual property may result in appropriate legal action under applicable law.

## Third-Party Services and Links

Our Website may contain links to third-party websites or use third-party services, including payment gateways, logistics providers and analytics tools.

These services may operate under their own terms and privacy policies. Sassy Chic does not control independent third-party websites and is not responsible for their content or practices, except to the extent responsibility cannot lawfully be excluded.

The inclusion of a third-party link does not necessarily constitute an endorsement of that service.

## Website Availability and Security

We aim to maintain a secure, reliable and accessible Website. However, uninterrupted access cannot be guaranteed at all times.

Maintenance, technical issues, hosting problems, cyber incidents or other events may temporarily affect Website availability or functionality.

We may update, modify or discontinue particular Website features where reasonably necessary. We will endeavour to handle such changes responsibly and in accordance with applicable law.

## Force Majeure

Sassy Chic will not be liable for any delay or failure in performing its obligations where this is caused by events beyond our reasonable control. These may include natural disasters, severe weather, strikes, public health emergencies, government restrictions, courier or transport disruptions, power or internet outages, or cyber incidents.

Where such an event affects your order, we will make reasonable efforts to inform you and offer an appropriate solution, which may include a revised delivery timeline or a refund, in accordance with applicable law.

## Limitation of Liability

To the extent permitted by applicable law, Sassy Chic will not be responsible for indirect or consequential losses arising from the use of the Website where such exclusion is legally permissible.

Nothing in these Terms excludes or limits liability for fraud, wilful misconduct, or any liability or consumer remedy that cannot lawfully be excluded or limited.

Where a claim arises in connection with a purchase, the facts of the case, the applicable product policies and mandatory legal protections will be taken into account.

## Indemnification

To the extent permitted by law, you may be responsible for losses and reasonable costs directly arising from your unlawful use of the Website, your infringement of third-party rights, or your material breach of these Terms.

This provision does not impose liability for losses caused by Sassy Chic's own unlawful conduct and does not override any rights available to you under applicable law.

## Privacy and Data Protection

Your privacy matters to us.

Information collected during browsing, account registration, order placement and customer support interactions will be handled in accordance with our [Privacy Policy](/pages/privacy-policy) and applicable data protection laws.

Please review our Privacy Policy to understand what information we collect, why we collect it, how it may be used and the choices or rights available to you.

## Changes to These Terms

We may revise these Terms & Conditions from time to time to reflect changes in our products, business operations, Website features or applicable legal requirements.

The latest version will be published on this page with its updated revision date.

Changes will apply prospectively as permitted by law. Your continued use of the Website after updated terms are published indicates acceptance of the revised terms where such acceptance is legally effective. Any rights or obligations that have already accrued will remain subject to applicable law.

## Governing Law and Dispute Resolution

These Terms & Conditions are governed by the laws of India.

If you have a concern relating to an order, product or Website service, we encourage you to contact our customer support team first so that we can attempt to resolve the matter amicably.

Subject to applicable law, any dispute will be subject to the jurisdiction of the competent courts in India. Nothing in this clause limits any consumer's statutory right to approach an appropriate consumer dispute redressal commission or other competent authority.

## Grievance Officer

In accordance with the Information Technology Act, 2000 and the Consumer Protection (E-Commerce) Rules, 2020, you may contact our Grievance Officer for any complaint relating to your order, our products or the Website.

{{grievance-officer}}

We will acknowledge your complaint within 48 hours and aim to resolve it within one month of receiving it.

## Severability and Waiver

If any provision of these Terms is found to be invalid or unenforceable, the remaining provisions will continue to apply to the extent permitted by law.

Our failure to enforce a provision on one occasion does not necessarily mean that we waive our right to enforce it in the future.

## Contact Us

If you have questions, feedback or concerns about these Terms & Conditions, an order or a product, please contact us using the verified details below.

{{support-contact}}

We will make reasonable efforts to respond to customer enquiries and address concerns within an appropriate timeframe.`;

const SHIPPING_BODY = `This Shipping & Returns Policy explains how orders placed on [www.sassychic.co.in](https://www.sassychic.co.in) are processed, delivered, returned and exchanged. By placing an order on our Website, you agree to the terms outlined below, subject to your rights under applicable law.

## Shipping Policy

### Order Processing

Once you place an order, you will receive an order confirmation through the contact details provided at checkout.

Orders are generally processed within **{processingTime}**, excluding Sundays and public holidays. During sale periods, promotional events or periods of high order volume, processing may take longer.

Once your order has been dispatched, you may receive a shipping confirmation and tracking details, where available.

Please ensure that your shipping address, PIN code, email address and phone number are accurate when placing your order.

### Delivery Timelines

We aim to deliver your order within the estimated delivery period communicated at checkout or in your order confirmation. Estimated delivery timelines are:

| Location | Estimated Delivery |
| --- | --- |
| Metro cities | {metroDelivery} |
| Other serviceable locations | {otherDelivery} |
| Remote locations | Additional time may be required |

Delivery times are estimates and may vary because of courier delays, weather conditions, public holidays, logistical disruptions or circumstances beyond our reasonable control.

### Incorrect Address or Failed Delivery

Customers are responsible for providing accurate delivery information.

If a shipment cannot be delivered because of an incorrect address, an unavailable recipient, repeated failed delivery attempts or refusal to accept the shipment, the courier may return the package to us.

If this happens, please contact our support team. Any additional shipping charges or redelivery arrangements will be communicated transparently and handled in accordance with applicable law and our policies.

### Delayed, Lost or Undelivered Orders

If your order has not arrived within the estimated delivery period, please contact us so we can investigate the shipment with our logistics partner.

We will make reasonable efforts to help resolve delayed, lost or incorrectly delivered shipments. Any resolution will be handled according to the circumstances, our applicable policies and your rights under applicable law.

## Returns Policy

We want you to feel confident about your purchase. If an item does not meet your expectations, you may request a return in accordance with the eligibility requirements below.

### Return Window

Return requests must be submitted within **{returnDays} days** from the date of delivery. **Requests made after {returnDays} days of delivery will not be accepted.**

> **Please note:** Sassy Chic does not offer refunds for change-of-mind returns. Approved returns are handled as exchanges, as explained in the Exchanges section below.

### Return Eligibility

To qualify for a return, the product should meet the following conditions:

- It must be unused, unworn and unwashed.
- Original tags, labels and packaging must be intact, where applicable.
- The product must not have stains, damage, alterations, strong odours or signs of use.
- The return request must be submitted within {returnDays} days of delivery.
- Proof of purchase, such as the order number or order confirmation, must be provided.

Products that do not meet the eligibility conditions may be subject to further assessment. Any rejection of a return will be handled in accordance with applicable consumer law.

### Items That May Not Be Eligible for Return

Certain products may be excluded from change-of-mind returns where this is clearly disclosed before purchase and permitted by applicable law. Examples may include:

- Items that have been customised or personalised.
- Products damaged through customer misuse or unauthorised alterations.
- Items returned without required tags or in a condition inconsistent with this policy.

These exclusions do not remove any applicable rights relating to defective, damaged, incorrect or misrepresented products.

### How to Request a Return

1. Contact us at [{supportEmail}](mailto:{supportEmail}) or through our designated customer support channel within {returnDays} days of delivery.
2. Provide your order number, the product name and the reason for the return.
3. If the product is damaged, defective or incorrect, include clear photographs where possible.
4. Wait for our return instructions and confirmation before sending the item back.
5. Pack the product securely and follow the return instructions provided by our team.

> Please do not send a return to an address that has not been confirmed by our support team.

## Exchanges

If you wish to exchange an eligible item for another size or product, please contact us within **{exchangeDays} days** of delivery.

Exchanges are subject to:

- The item meeting the return eligibility conditions above.
- Availability of the requested size, colour or replacement product.
- Submission of the request within the {exchangeDays}-day window.
- Compliance with the instructions provided by our support team.

If the requested item is unavailable, please contact our support team and we will explain the options available to you.

## Damaged, Defective or Incorrect Products

We take product quality and order accuracy seriously.

If you receive a damaged, defective, incorrect or materially different product, please notify us as soon as reasonably possible after delivery, preferably within **48 hours**, so we can investigate promptly.

Please provide:

- Your order number.
- A description of the issue.
- Clear photographs or a short video, where available.
- Photographs of the outer packaging, if relevant.

Our team will review the information and explain the next steps. Depending on the circumstances and product availability, the resolution will be a replacement or exchange. Where a replacement is not possible, we will resolve the matter as required under applicable consumer law, which may include a refund to the original payment method.

> The suggested reporting period is intended to help us investigate quickly. It does not extinguish any consumer rights or remedies available to you under applicable law.

> **Stay safe:** Never share your payment PIN, password or one-time password (OTP) with anyone claiming to process a payment or refund on our behalf.

## Order Cancellation

If you wish to cancel an order, please contact us as soon as possible after placing it.

Cancellation requests are subject to the order's processing and dispatch status. If an order has already been dispatched, it cannot be cancelled through the ordinary cancellation process. In that situation, our return procedure above may apply.

If Sassy Chic cancels a paid order (for example, due to stock unavailability or a pricing error), the amount paid will be returned to you in accordance with applicable law.

Nothing in this section limits any cancellation rights that may be available under applicable law.

## Promotions and Sale Purchases

Products purchased during sales, promotional campaigns or with discount codes remain subject to the terms disclosed for the relevant offer.

If particular items are excluded from returns or exchanges, this will be clearly stated before purchase and will comply with applicable law.

Any promotional conditions affecting a return or exchange will be explained transparently and applied consistently with the disclosed offer terms and your consumer rights.

## Customer Support

If you have any questions about shipping, tracking, returns, exchanges or cancellations, our team is here to help.

{{support-contact}}

Please include your order number when contacting us so that we can assist you more efficiently.

## Policy Updates

Sassy Chic may update this policy from time to time to reflect changes in our services, shipping arrangements, fulfilment procedures or applicable legal requirements.

The latest version will be published on this page with its revision date. Updates will be applied in accordance with applicable law and will not remove rights or remedies that customers are legally entitled to retain.`;

export const ABOUT_CONTENT: AboutContent = {
  hero: {
    eyebrow: 'About Sassy Chic',
    title: 'Western wear that feels like you.',
    lead: 'Style should never be complicated. We create western wear for women who love easy, confident fashion: pieces that blend global trends with everyday comfort, so you can dress the way you feel.',
  },
  story: {
    eyebrow: 'Our Story',
    title: 'Why we exist',
    paragraphs: [
      'We saw a gap in the Indian market. Good western wear was often priced out of reach, while affordable options rarely felt worth wearing.',
      'Sassy Chic was created to change that, bringing stylish, well-made western wear within reach of modern Indian women, wherever they are.',
      'Our designs are inspired by contemporary global trends, street style and modern minimalism. Think clean silhouettes, easy layers and a little bit of attitude, made for real life.',
    ],
  },
  values: {
    title: 'What we stand for',
    subtitle: 'The ideas behind every piece we design.',
    items: [
      { title: 'Trend-Led', text: 'Fresh silhouettes inspired by global trends and street style.' },
      { title: 'Comfort First', text: 'Clothes you can actually live in, from morning to night.' },
      { title: 'Fair Value', text: 'Stylish, well-made fashion priced to feel fair.' },
      { title: 'Made for India', text: 'Designed for Indian women, delivered across India.' },
    ],
  },
  everyday: {
    title: 'Made for your everyday',
    subtitle: 'Whether you are heading to college, the office or a weekend plan, we have you covered.',
    // Links point at existing category routes; a label without a matching category is shown as plain text.
    categories: [
      { label: 'Tops', href: '/collections/tops-shirts' },
      { label: 'Casual Shirts', href: '/collections/tops-shirts' },
      { label: 'Dresses', href: '/collections/dresses-jumpsuits' },
      { label: 'Co-ord Sets', href: '/collections/co-ord-sets' },
      { label: 'Skirts', href: '/collections/bottomwear' },
      { label: 'Tailored Trousers', href: '/collections/bottomwear' },
    ],
    audiences: [
      { title: 'College Students', text: 'Easy, versatile outfits for campus days and weekend plans.' },
      { title: 'Working Professionals', text: 'Polished essentials that move from desk to dinner.' },
      { title: 'Trend-Conscious Women', text: 'Fresh looks for women who love effortless style.' },
    ],
  },
  quality: {
    title: 'Made with care',
    subtitle: 'Great style starts with the details, so each piece looks good and lasts through your everyday life.',
    items: [
      { title: 'Fabric selection', text: 'Chosen for feel, comfort and wear.' },
      { title: 'Stitching', text: 'Careful attention to construction.' },
      { title: 'Fit', text: 'Thoughtful, comfortable silhouettes.' },
      { title: 'Finishing & durability', text: 'Details that hold up over time.' },
    ],
  },
  next: {
    eyebrow: "What's next",
    title: 'We are just getting started',
    text: 'We are growing our seasonal collections, reaching more women across India, and making your online shopping experience simpler with every order.',
    tagline: 'Welcome to Sassy Chic. Find your style, your way.',
    ctaLabel: 'Shop the Collection',
    ctaHref: '/collections/all',
  },
  contactTitle: "Questions? We're here.",
};

/**
 * DRAFT Privacy Policy — NOT approved. Written from the site's actual data flows (see
 * docs/privacy-policy-draft.md for the source of each statement and the open legal questions). It is seeded
 * only as an unpublished draft (`pageDrafts/privacy-policy`) and must be reviewed by the client's legal
 * adviser and published from Admin → Pages before launch. Retention periods are deliberately not stated.
 */
const PRIVACY_DRAFT_BODY = `This Privacy Policy explains how Sassy Chic collects, uses, shares and protects personal information when you visit [www.sassychic.co.in](https://www.sassychic.co.in), create an account, place an order or contact us.

## Information We Collect

### Information you provide

- Name, email address, phone number and delivery and billing addresses when you place an order or save them to your account.
- Account sign-in details (email and password, Google sign-in or phone number verification). Passwords are handled by our authentication provider and are not visible to us.
- Messages you send us through the support assistant, product questions, the contact page or email.
- Your email address and consent record if you join our newsletter.
- Return and exchange requests, including the reason and any photographs you send us.

### Information collected automatically

- Your bag, wishlist, recently viewed items, recent searches and cookie choices, which are stored in your browser.
- With your consent only: analytics and advertising cookies and identifiers (see Cookies, Analytics and Advertising below).
- Campaign information from the link that brought you to the Website (such as UTM parameters), stored with your order for reporting.
- Technical information needed to keep the Website secure, such as security checks that help protect our forms from abuse.

### Payment information

Online payments are processed by our payment partner. We receive confirmation of the payment and its reference, but we do not receive or store your full card number, CVV, UPI PIN or banking password.

## How We Use Your Information

- To process, confirm, ship and deliver your order and to send order updates.
- To handle cancellations, returns, exchanges, refunds and complaints.
- To create and manage your account.
- To answer your questions and provide customer support.
- To send marketing emails, only if you have opted in. You can unsubscribe at any time.
- To measure and improve the Website and our advertising, only if you have accepted analytics or marketing cookies.
- To prevent fraud and misuse, keep the Website secure, and meet our legal, tax and accounting obligations.

## Sharing Your Information

We share personal information only as needed for the purposes above, with service providers who act on our behalf:

- Hosting, database, authentication and file storage (Google Firebase / Google Cloud).
- Payment processing (Razorpay).
- Shipping and delivery partners (Shiprocket and its courier partners), who receive your name, phone number and delivery address.
- Transactional email and WhatsApp order updates (our email delivery provider and WhatsApp Business messaging by Meta), where you have chosen to receive them.
- Analytics and advertising (Google Analytics and Meta), only with your consent. Information sent to Meta from our servers is limited to order events and hashed contact details.

We may also disclose information where required by law, to respond to lawful requests from authorities, or to protect our rights, customers or the Website. We do not sell your personal information.

## Cookies, Analytics and Advertising

Essential cookies and browser storage keep your bag, wishlist and account working. Analytics and marketing cookies load only after you accept them in the cookie banner. You can change your choice at any time using **Cookie Preferences** in the footer.

## Data Security

We use access controls, encrypted connections (HTTPS), role-based staff access and security rules that restrict who can read customer records. No method of transmission or storage is completely secure, but we work to protect your information and to address any incident promptly.

## Data Retention

We keep personal information only for as long as needed for the purposes described in this policy, including legal, tax and accounting requirements.

## Your Choices and Rights

- You can view and update your profile and saved addresses in your account.
- You can unsubscribe from marketing emails using the link in any marketing email.
- You can change your cookie choices at any time.
- You can request deletion of your account from your account settings, or contact us to access, correct or erase your personal information, subject to legal requirements to keep certain records.

## Contact and Grievance Officer

For privacy questions or complaints, please contact us. You may also contact our Grievance Officer.

{{grievance-officer}}

{{support-contact}}

## Changes to This Policy

We may update this Privacy Policy from time to time. The latest version will be published on this page with its revision date.`;

export const POLICY_PAGES: ContentPage[] = [
  {
    slug: 'about-us', title: 'About Us', layout: 'about', updatedAt: T0, body: '', about: ABOUT_CONTENT,
    seoDescription: "Sassy Chic is a women's western wear brand creating stylish, well-made everyday fashion for modern Indian women. Shop across India.",
  },
  {
    slug: 'terms-and-conditions', title: 'Terms & Conditions', layout: 'policy', updatedAt: T0, effectiveDate: EFFECTIVE, body: TERMS_BODY,
    intro: 'Please read these terms carefully before browsing or making a purchase. They explain your rights and ours when you use our Website.',
    seoDescription: 'Terms & Conditions for using www.sassychic.co.in and purchasing from Sassy Chic.',
    closing: { text: 'Thank you for shopping with Sassy Chic. We appreciate your trust in our brand and look forward to being a part of your style journey.' },
  },
  {
    slug: 'shipping-and-returns-policy', title: 'Shipping & Returns Policy', layout: 'policy', updatedAt: T0, effectiveDate: EFFECTIVE, body: SHIPPING_BODY,
    intro: 'From placing your order to receiving your favourite pieces, we aim to make every step simple, transparent and convenient.',
    seoDescription: 'Read how Sassy Chic orders are processed, shipped, returned and exchanged.',
    glance: [
      { label: 'Processing', value: '{processingTime}' },
      { label: 'Delivery', value: '4–8 business days' },
      { label: 'Returns', value: 'Within {returnDays} days' },
      { label: 'Exchanges', value: 'Within {exchangeDays} days' },
    ],
    closing: {
      eyebrow: 'Our Commitment to You', title: 'Simple, fair and transparent',
      text: 'We believe great fashion should come with a reliable and transparent shopping experience. We aim to make shipping and returns as straightforward as possible while treating every customer fairly.',
      signoff: 'Thank you for choosing Sassy Chic.',
    },
  },
];

/** Unpublished draft — never served as a published page until approved and published in Admin → Pages. */
export const PRIVACY_POLICY_DRAFT: ContentPage = {
  slug: 'privacy-policy', title: 'Privacy Policy', layout: 'policy', updatedAt: T0, effectiveDate: '', body: PRIVACY_DRAFT_BODY,
  intro: 'How Sassy Chic collects, uses and protects your personal information.',
  seoDescription: 'How Sassy Chic collects, uses and protects your personal information.',
};
