import { z } from 'zod';
import { ADJUSTMENT_REASONS } from './inventory';
import { MAX_CART_LINES, MAX_LINE_QUANTITY } from './pricing';

/** Validation schemas shared by browser forms and Cloud Functions (the server is authoritative). */

export const INDIAN_STATES = [
  'Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir',
  'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya',
  'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
] as const;

const text = (max: number) => z.string().trim().max(max);
export const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/, 'Invalid id');
export const pin = z.string().trim().regex(/^[1-9][0-9]{5}$/, 'Enter a valid 6-digit PIN code');
export const phone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, '').replace(/^\+?91/, ''))
  .pipe(z.string().regex(/^[6-9][0-9]{9}$/, 'Enter a valid 10-digit Indian mobile number'));
export const email = z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address'));
export const couponCode = z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,24}$/, 'Invalid code');

export const address = z.object({
  name: text(80).min(2, 'Enter the full name'),
  phone,
  line1: text(120).min(3, 'Enter the address'),
  line2: text(120).optional().default(''),
  landmark: text(80).optional().default(''),
  city: text(60).min(2, 'Enter the city'),
  state: z.enum(INDIAN_STATES, { message: 'Choose a state' }),
  pin,
  country: z.literal('IN').default('IN'),
});
export type AddressInput = z.input<typeof address>;

export const cartLine = z.object({
  productId: id,
  variantId: id,
  quantity: z.number().int().min(1).max(MAX_LINE_QUANTITY),
});
export const cartLines = z.array(cartLine).min(1).max(MAX_CART_LINES);

export const quoteRequest = z.object({
  lines: cartLines,
  couponCode: couponCode.optional().nullable(),
  pin: pin.optional().nullable(),
  paymentMethod: z.enum(['razorpay', 'cod']).optional().nullable(),
  email: email.optional().nullable(),
});

export const attribution = z
  .record(z.string().regex(/^(utm_(source|medium|campaign|term|content)|gclid|fbclid|fbc|fbp)$/), z.string().max(200))
  .default({});

export const placeOrderRequest = z.object({
  idempotencyKey: z.uuid(),
  lines: cartLines,
  couponCode: couponCode.optional().nullable(),
  paymentMethod: z.enum(['razorpay', 'cod']),
  customer: z.object({ name: text(80).min(2), email, phone }),
  shippingAddress: address,
  billingSameAsShipping: z.boolean(),
  billingAddress: address.optional(),
  /** Total the customer saw. The order is rejected if the server total differs. */
  expectedTotalPaise: z.number().int().nonnegative(),
  // analytics/marketing mirror the visitor's cookie choices (they gate server-side tracking); emailOffers is the newsletter opt-in.
  consent: z.object({ analytics: z.boolean(), marketing: z.boolean(), whatsapp: z.boolean(), emailOffers: z.boolean().default(false) }),
  attribution,
  eventId: z.string().max(64).optional(),
});
export type PlaceOrderInput = z.input<typeof placeOrderRequest>;

export const razorpayVerification = z.object({
  orderId: id,
  guestToken: z.string().max(128).optional(),
  razorpay_order_id: z.string().regex(/^order_[A-Za-z0-9]{6,40}$/),
  razorpay_payment_id: z.string().regex(/^pay_[A-Za-z0-9]{6,40}$/),
  razorpay_signature: z.string().regex(/^[a-f0-9]{64}$/),
});

export const trackRequest = z.object({
  orderNumber: z.string().trim().toUpperCase().regex(/^SC-[0-9A-Z]{6,16}$/, 'Enter your order number, e.g. SC-2611K7Q2XD'),
  contact: z.string().trim().max(254),
});

export const newsletterRequest = z.object({ email, consent: z.literal(true, { message: 'Please tick the box to agree to marketing emails.' }), source: z.enum(['footer', 'homepage', 'account']).default('footer') });

/**
 * Revision 3: product question / support message. `website` is a honeypot (must stay empty) and
 * `elapsedMs` is how long the form was open — both are used to drop automated spam quietly.
 */
export const questionRequest = z.object({
  name: text(80).min(2, 'Enter your name'),
  email,
  phone: phone.optional().or(z.literal('')).default(''),
  question: text(1000).min(10, 'Please write a little more about your question (at least 10 characters).')
    .refine((q) => (q.match(/https?:\/\//gi) ?? []).length <= 2, 'Please remove the extra links from your question.'),
  productId: z.union([id, z.literal('')]).default(''),
  variantId: z.union([id, z.literal('')]).default(''),
  source: z.enum(['product_page', 'assistant']).default('product_page'),
  website: z.string().max(200).optional().default(''),
  elapsedMs: z.number().int().min(0).max(86_400_000).optional(),
});

export const profileUpdate = z.object({
  name: text(80).min(2),
  phone: phone.optional().or(z.literal('')),
  preferences: z.object({ emailOffers: z.boolean(), whatsappUpdates: z.boolean(), smsUpdates: z.boolean() }),
});

export const returnRequest = z.object({
  orderId: id,
  type: z.enum(['return', 'exchange', 'issue']),
  lines: z
    .array(z.object({ variantId: id, quantity: z.number().int().min(1).max(MAX_LINE_QUANTITY), reason: text(300).min(3), exchangeVariantId: id.optional() }))
    .min(1)
    .max(MAX_CART_LINES),
  note: text(500).optional().default(''),
});

export const stockAdjustment = z.object({
  variantId: id,
  delta: z.number().int().min(-10_000).max(10_000).refine((v) => v !== 0, 'Change must not be zero'),
  reason: z.enum(ADJUSTMENT_REASONS),
  note: text(300).optional().default(''),
});

export const mediaItem = z.object({
  // data:image URLs exist only in the in-browser demo preview (production uploads go to Cloud Storage → https URLs).
  url: z.string().max(1_600_000).refine((u) => (u.length <= 1000 && (u.startsWith('/') || u.startsWith('https://') || u.startsWith('http://127.0.0.1') || u.startsWith('http://localhost'))) || /^data:image\/(png|jpeg|webp|avif);base64,/.test(u), 'Use an https or site-relative URL'),
  alt: text(200),
  kind: text(20).optional(),
  width: z.number().int().positive().max(10000).optional(),
  height: z.number().int().positive().max(10000).optional(),
  colour: text(40).optional(),
  hover: z.boolean().optional(),
});

/** Revision 3: product motion clip — an uploaded MP4/WebM (Cloud Storage URL) with a poster image. */
export const productVideo = z.object({
  url: z.string().max(1000).refine((u) => u.startsWith('https://') || u.startsWith('/') || u.startsWith('http://127.0.0.1') || u.startsWith('http://localhost'), 'Use an uploaded video (https URL)')
    .refine((u) => /\.(mp4|webm)(\?|$)/i.test(u) || u.includes('firebasestorage') || u.includes('storage.googleapis.com'), 'Product videos must be MP4 or WebM'),
  // A clip without a poster is kept but not shown on the storefront until the poster is added.
  posterUrl: z.union([z.literal(''), mediaItem.shape.url]),
  alt: text(200),
  width: z.number().int().positive().max(10000).optional(),
  height: z.number().int().positive().max(10000).optional(),
});

export const productInput = z.object({
  id: id.optional(),
  name: text(120).min(2),
  slug: z.string().regex(/^[a-z0-9][a-z0-9-]{1,79}$/),
  description: text(4000),
  shortDescription: text(300),
  categoryId: id,
  collectionIds: z.array(id).max(30),
  occasions: z.array(id).max(10),
  brand: text(60).default('Sassy Chic'),
  sellingPricePaise: z.number().int().positive().max(100_000_000),
  mrpPaise: z.number().int().positive().max(100_000_000),
  fabric: text(500),
  careInstructions: text(1000),
  fit: text(500),
  modelInformation: text(300),
  sizeGuideId: text(64),
  specifications: z.array(z.object({ label: text(60), value: text(200) })).max(30),
  media: z.array(mediaItem).max(20).refine((m) => m.filter((x) => x.hover).length <= 1, 'Choose only one hover image'),
  video: productVideo.nullable().optional(),
  relatedProductIds: z.array(id).max(12).optional(),
  labels: z.array(z.enum(['new', 'bestseller', 'sale'])).max(3),
  seoTitle: text(70),
  seoDescription: text(170),
  status: z.enum(['draft', 'published', 'archived']),
  featuredRank: z.number().int().min(0).max(100000).default(1000),
  hsnCode: text(10).optional(),
}).refine((p) => p.mrpPaise >= p.sellingPricePaise, { message: 'MRP must be at least the selling price', path: ['mrpPaise'] });

export const variantInput = z.object({
  id: id.optional(),
  productId: id,
  sku: z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9-]{2,39}$/, 'SKU: letters, digits and hyphens'),
  colour: text(40).min(1),
  colourHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  size: text(10).min(1),
  sellingPricePaise: z.number().int().positive().max(100_000_000),
  mrpPaise: z.number().int().positive().max(100_000_000),
  lowStockThreshold: z.number().int().min(0).max(1000).default(3),
  media: z.array(mediaItem).max(10).default([]),
  weightGrams: z.number().int().min(1).max(50_000).default(400),
  dimensionsCm: z.object({ l: z.number().min(0).max(200), w: z.number().min(0).max(200), h: z.number().min(0).max(200) }).default({ l: 30, w: 25, h: 3 }),
  status: z.enum(['active', 'inactive']),
  /** Only used when creating a variant. Existing stock changes go through stock adjustments. */
  initialStock: z.number().int().min(0).max(100_000).optional(),
}).refine((v) => v.mrpPaise >= v.sellingPricePaise, { message: 'MRP must be at least the selling price', path: ['mrpPaise'] });

export const couponInput = z.object({
  code: couponCode,
  description: text(140),
  type: z.enum(['percent', 'fixed']),
  value: z.number().int().positive(),
  maxDiscountPaise: z.number().int().positive().nullable(),
  minOrderPaise: z.number().int().min(0),
  productIds: z.array(id).max(100),
  collectionIds: z.array(id).max(30),
  categoryIds: z.array(id).max(30),
  firstOrderOnly: z.boolean(),
  usageLimit: z.number().int().positive().nullable(),
  perCustomerLimit: z.number().int().positive().nullable(),
  startsAt: z.number().int().nullable(),
  endsAt: z.number().int().nullable(),
  active: z.boolean(),
}).refine((c) => c.type !== 'percent' || c.value <= 90, { message: 'Percentage must be 90 or less', path: ['value'] })
  .refine((c) => !c.startsAt || !c.endsAt || c.endsAt > c.startsAt, { message: 'End must be after start', path: ['endsAt'] });

export function firstError(error: z.ZodError): string {
  const issue = error.issues[0];
  return issue ? issue.message : 'Invalid input';
}

export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.');
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
