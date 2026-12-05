/**
 * Domain types shared by the Astro storefront, the browser islands and Cloud Functions.
 * Money is always integer paise. Timestamps are epoch milliseconds (UTC).
 */

export type Paise = number;
export type EpochMs = number;

export type ProductStatus = 'draft' | 'published' | 'archived';
export type VariantStatus = 'active' | 'inactive';
export type Availability = 'in_stock' | 'low_stock' | 'out_of_stock';
export type ProductLabel = 'new' | 'bestseller' | 'sale';

export interface MediaItem {
  url: string;
  alt: string;
  /** front | back | side | detail | fabric | campaign */
  kind?: string;
  width?: number;
  height?: number;
  /** Optional colour this image belongs to (variant-specific photography). */
  colour?: string;
  /** Revision 3: the image shown when a shopper hovers a product card (defaults to the second image). */
  hover?: boolean;
}

/** Revision 3: one short product motion clip (uploaded to Cloud Storage; only the URL is stored). */
export interface ProductVideo {
  url: string;
  /** Poster image shown before playback (required so nothing loads until a shopper presses play). */
  posterUrl: string;
  alt: string;
  width?: number;
  height?: number;
}

export interface SizeGuide {
  id: string;
  name: string;
  unit: 'in' | 'cm';
  columns: string[];
  rows: { size: string; values: string[] }[];
  notes?: string;
}

/** Canonical product record (Firestore `products/{id}`), admin-only. */
export interface Product {
  id: string;
  name: string;
  slug: string;
  description: string;
  shortDescription: string;
  categoryId: string;
  collectionIds: string[];
  occasions: string[];
  brand: string;
  sellingPricePaise: Paise;
  mrpPaise: Paise;
  fabric: string;
  careInstructions: string;
  fit: string;
  modelInformation: string;
  sizeGuideId: string;
  specifications: { label: string; value: string }[];
  media: MediaItem[];
  labels: ProductLabel[];
  seoTitle: string;
  seoDescription: string;
  status: ProductStatus;
  featuredRank: number;
  /** Units sold in paid/accepted orders; maintained by Functions only. */
  salesCount: number;
  hsnCode?: string;
  /** Revision 3: optional motion clip shown in the product gallery. */
  video?: ProductVideo | null;
  /** Revision 3: administrator-selected "You may also like" products (shown first, in this order). */
  relatedProductIds?: string[];
  publishedAt: EpochMs | null;
  createdAt: EpochMs;
  updatedAt: EpochMs;
  /** Marks seeded development data. */
  devData?: boolean;
}

/** Canonical variant record (`productVariants/{id}`), admin-only. */
export interface ProductVariant {
  id: string;
  productId: string;
  sku: string;
  colour: string;
  colourHex: string;
  size: string;
  sellingPricePaise: Paise;
  mrpPaise: Paise;
  availableStock: number;
  reservedStock: number;
  lowStockThreshold: number;
  media: MediaItem[];
  weightGrams: number;
  dimensionsCm: { l: number; w: number; h: number };
  status: VariantStatus;
  createdAt: EpochMs;
  updatedAt: EpochMs;
}

/** Public variant projection. Exact stock counts are never published. */
export interface PublicVariant {
  id: string;
  sku: string;
  colour: string;
  colourHex: string;
  size: string;
  sellingPricePaise: Paise;
  mrpPaise: Paise;
  availability: Availability;
  media: MediaItem[];
}

/** Public product projection (`publicProducts/{id}`) served by the catalogue endpoint. */
export interface PublicProduct {
  id: string;
  name: string;
  slug: string;
  description: string;
  shortDescription: string;
  categoryId: string;
  collectionIds: string[];
  occasions: string[];
  brand: string;
  sellingPricePaise: Paise;
  mrpPaise: Paise;
  discountPercent: number;
  fabric: string;
  careInstructions: string;
  fit: string;
  modelInformation: string;
  sizeGuideId: string;
  specifications: { label: string; value: string }[];
  media: MediaItem[];
  labels: ProductLabel[];
  seoTitle: string;
  seoDescription: string;
  variants: PublicVariant[];
  colours: { name: string; hex: string }[];
  sizes: string[];
  inStock: boolean;
  featuredRank: number;
  salesRank: number;
  rating: { average: number; count: number } | null;
  video?: ProductVideo | null;
  relatedProductIds?: string[];
  searchTokens: string[];
  publishedAt: EpochMs;
  updatedAt: EpochMs;
  devData?: boolean;
}

export interface Category {
  id: string;
  name: string;
  description: string;
  image: MediaItem | null;
  sortOrder: number;
  visible: boolean;
}

export type CollectionKind = 'manual' | 'rule';
export interface CollectionRule {
  field: 'label' | 'category' | 'occasion' | 'maxPrice' | 'minDiscount' | 'publishedWithinDays';
  value: string;
}
export interface Collection {
  id: string;
  name: string;
  description: string;
  kind: CollectionKind;
  /** 'occasion' collections appear in occasion navigation; 'edit' are merchandising edits. */
  group: 'occasion' | 'edit';
  /** Optional alternative short display name (e.g. "Dusk"). */
  shortName?: string;
  /** For rule collections: all rules must match. */
  rules: CollectionRule[];
  /** For recommendation-ready collections (e.g. "Selected for You"). Only 'curated' exists today. */
  strategy: 'curated';
  banner: { desktop: MediaItem | null; mobile: MediaItem | null } | null;
  /** Editorial tiles inserted into the product grid at a position (0-based card index). */
  gridBanners: GridBanner[];
  /**
   * Revision 3: 'editorial' alternates two-column campaign tiles (right, then left) between rows of
   * product cards; 'regular' (default for existing collections) places tiles after a product position.
   */
  gridLayout?: 'regular' | 'editorial';
  sortOrder: number;
  visible: boolean;
  seoTitle?: string;
  seoDescription?: string;
}

export interface GridBanner {
  id: string;
  /** Regular layout: inserted after this many products. Editorial layout: earliest product position for the tile. */
  position: number;
  image: MediaItem;
  title: string;
  linkLabel: string;
  href: string;
  /** Revision 3 (editorial layout): optional campaign description under the headline. */
  description?: string;
  /** Revision 3 (editorial layout): force the tile to the left or right; alternates when not set. */
  side?: 'left' | 'right';
}

/** `collectionProducts/{collectionId}_{productId}` — manual collection membership with ordering. */
export interface CollectionProduct {
  collectionId: string;
  productId: string;
  position: number;
}

/* ---------- Content & settings ---------- */

export interface CtaLink {
  label: string;
  href: string;
}

export interface CampaignSlide {
  id: string;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  cta: CtaLink;
  desktop: MediaItem;
  mobile: MediaItem | null;
  /** Optional video (mp4/webm) for desktop. Poster = desktop image. */
  videoUrl?: string;
  align: 'center' | 'left' | 'right';
  tone: 'light' | 'dark';
  startsAt?: EpochMs | null;
  endsAt?: EpochMs | null;
  /** Show the image only (copy is kept but hidden), e.g. while final campaign messaging is pending. */
  hideText?: boolean;
  /** Client-approved alternative copy, selectable in the admin editor. */
  copyOptions?: { titles?: string[]; subtitles?: string[]; ctaLabels?: string[] };
}

/**
 * A short message (announcement bar, marquee, trust pillar) that may depend on a business setting.
 * Tokens: {freeShippingThreshold} {exchangeDays} {returnDays}. A message whose requirement is not met is hidden.
 */
export type MessageRequirement = 'freeShipping' | 'returns' | 'exchanges' | 'cod' | `coupon:${string}`;
export interface SiteMessage {
  id: string;
  text: string;
  /** Optional supporting line (trust pillars). */
  detail?: string;
  /** Optional icon key (trust pillars): design | support | exchange | secure | delivery */
  icon?: string;
  href?: string;
  enabled: boolean;
  requires?: MessageRequirement[];
}

export type HomepageSectionType =
  | 'hero'
  | 'newSeason'
  | 'categories'
  | 'statement'
  | 'splitCampaign'
  | 'productRail'
  | 'occasions'
  | 'editorialGrid'
  | 'seasonal'
  | 'reviews'
  | 'newsletter'
  | 'trust'
  | 'videos';

export interface HomepageSection {
  id: string;
  type: HomepageSectionType;
  enabled: boolean;
  sortOrder: number;
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  /** Section-level link label, e.g. "Shop the Edit". */
  ctaLabel?: string;
  ctaHref?: string;
  /** productRail / editorialGrid source collection */
  collectionId?: string;
  slides?: CampaignSlide[];
  panels?: CampaignSlide[];
  /** Legacy marquee text separated by "·" (used when `messages` is absent). */
  text?: string;
  /** Marquee messages or trust pillars. */
  messages?: SiteMessage[];
  startsAt?: EpochMs | null;
  endsAt?: EpochMs | null;
}

export interface Announcement {
  id: string;
  text: string;
  href?: string;
  enabled: boolean;
  requires?: MessageRequirement[];
}

export interface SocialLinks {
  instagram?: string;
  facebook?: string;
  youtube?: string;
  pinterest?: string;
  whatsapp?: string;
  linkedin?: string;
  x?: string;
}

/** Customer-facing site copy that is not tied to a homepage section (`settings/siteCopy`). */
export interface SiteCopy {
  footerDescription: string[];
  newsletter: { eyebrow: string; title: string; subtitle: string; ctaLabel: string; ctaOptions: string[] };
}

/** A creator video or collaboration card (`videoCollaborations/{id}`). */
export interface VideoCollaboration {
  id: string;
  title: string;
  creatorName: string;
  description: string;
  /** upload = file in Cloud Storage; youtube / instagram = external link. */
  videoType: 'upload' | 'youtube' | 'instagram';
  videoUrl: string;
  externalVideoUrl: string;
  thumbnailUrl: string;
  captionsUrl: string;
  productId: string;
  collectionId: string;
  ctaLabel: string;
  ctaUrl: string;
  displayOrder: number;
  isPublished: boolean;
  archived: boolean;
  createdAt: EpochMs;
  updatedAt: EpochMs;
  /** Development placeholder (never published in production). */
  placeholder?: boolean;
}

export interface BlogPost {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  /** Safe markdown (see shared/markdown.ts). */
  body: string;
  coverImage: MediaItem | null;
  category: string;
  authorName: string;
  status: 'draft' | 'published' | 'archived';
  publishedAt: EpochMs | null;
  productIds: string[];
  collectionIds: string[];
  seoTitle: string;
  seoDescription: string;
  createdAt: EpochMs;
  updatedAt: EpochMs;
}

export interface ShippingZone {
  id: string;
  name: string;
  /** PIN prefixes (1–6 digits). */
  pinPrefixes: string[];
  minDays: number;
  maxDays: number;
  codAvailable: boolean;
}

export interface TaxSlab {
  /** Applies when unit selling price (tax-inclusive) is at or below this; null = no ceiling. */
  maxUnitPricePaise: Paise | null;
  ratePercent: number;
}

export interface StoreSettings {
  currency: 'INR';
  freeShippingThresholdPaise: Paise;
  standardShippingPaise: Paise;
  codEnabled: boolean;
  codLimitPaise: Paise;
  codFeePaise: Paise;
  exchangeDays: number;
  returnDays: number;
  cancellationWindowHours: number;
  refundProcessingDays: string;
  metroDeliveryText: string;
  otherDeliveryText: string;
  /** Manual shipping fallback used when no logistics provider is configured. */
  manualZones: ShippingZone[];
  taxInclusive: true;
  taxSlabs: TaxSlab[];
  gstin: string;
  reservationMinutes: number;
  lowStockDefault: number;
  contact: { email: string; phone: string; whatsapp: string; address: string; hours: string };
  social: SocialLinks;
  promoMessage: string;
  qr: QrSettings;
  /** Order processing time shown in policies and the support assistant, e.g. "1–3 business days". */
  processingTimeText: string;
  /**
   * Version (effective date, YYYY-MM-DD) of the return/exchange rules below. Each new order stores a snapshot
   * (`Order.returnPolicy`) so later policy changes never reduce the rights of customers who already bought.
   */
  returnPolicyVersion: string;
  /** false = change-of-mind returns are handled as exchanges (no change-of-mind refunds). */
  changeOfMindRefunds: boolean;
  /**
   * Grievance Officer (Consumer Protection (E-Commerce) Rules, 2020 and IT Act, 2000). Rows without a value are
   * not shown; the admin dashboard flags missing details as a launch blocker. Never fill with placeholders.
   */
  grievanceOfficer: { name: string; designation: string; email: string; phone: string; address: string };
  /** Business rules confirmed by the client. Until true the storefront shows nothing different, but admin warns. */
  policiesApproved: boolean;
  /** Purchase event milestone for COD orders. */
  codPurchaseMilestone: 'order_confirmed' | 'delivered';
}

/**
 * Homepage QR widget (revision 3: fixed lower-left on the homepage only). Shown only when enabled with a
 * valid https destination; "auto" generates the code from the destination, "image" uses an uploaded code.
 */
export interface QrSettings {
  enabled: boolean;
  imageUrl: string;
  destinationUrl: string;
  caption: string;
  mode?: 'auto' | 'image';
  /** Also show on phones (off by default — scanning your own screen is rarely useful). */
  showOnMobile?: boolean;
}

/** Revision 3: "Sassy Chic Concierge" support assistant settings (`settings/support`). */
export interface SupportFaq {
  id: string;
  question: string;
  answer: string;
  /** Extra words shoppers might use ("delivery", "courier"…). */
  keywords: string[];
  href?: string;
  enabled: boolean;
}
export type SupportActionId = 'track' | 'returns' | 'fit' | 'shipping' | 'productQuestions' | 'contact';
export interface SupportSettings {
  enabled: boolean;
  name: string;
  /** Launcher / header logo. Empty = the Sassy Chic monogram. */
  logoUrl: string;
  welcomeMessage: string;
  quickActions: { id: SupportActionId; label: string; enabled: boolean }[];
  faqs: SupportFaq[];
  /** Overrides for the store contact details (blank = use Settings → Contact). */
  email: string;
  phone: string;
  whatsapp: string;
  hours: string;
  /** Optional human-support page or form (https:// or /path). */
  escalationUrl: string;
}

/** Revision 3: a shopper's product question or support message (`productQuestions/{id}`, staff-only). */
export interface ProductQuestion {
  id: string;
  name: string;
  email: string;
  phone: string;
  question: string;
  productId: string;
  productName: string;
  productSlug: string;
  variantId: string;
  variantLabel: string;
  source: 'product_page' | 'assistant';
  status: 'open' | 'resolved';
  note: string;
  uid: string | null;
  createdAt: EpochMs;
  updatedAt: EpochMs;
  resolvedAt: EpochMs | null;
  resolvedBy: string | null;
}

export interface ContentPage {
  slug: string;
  title: string;
  /**
   * Sanitised minimal markdown (headings, paragraphs, lists, numbered lists, tables, `> ` notices, links, bold).
   * Policy pages: every `## ` heading is a numbered section listed in the table of contents. Settings tokens
   * ({supportEmail}, {returnDays}, {exchangeDays}, {processingTime}, {metroDelivery}, {otherDelivery}) and the
   * blocks `{{grievance-officer}}` / `{{support-contact}}` are filled from Settings when the page is rendered.
   */
  body: string;
  seoDescription?: string;
  updatedAt: EpochMs;
  /** Page template. Absent = simple content page. */
  layout?: 'policy' | 'about';
  /** Short introduction shown under the title (policy pages). */
  intro?: string;
  /** Date the published wording took effect, YYYY-MM-DD (shown as “Last updated”). */
  effectiveDate?: string;
  /** "At a glance" facts shown above the policy (values may use settings tokens). */
  glance?: { label: string; value: string }[];
  /** Closing band (e.g. "Our Commitment to You"). */
  closing?: { eyebrow?: string; title?: string; text: string; signoff?: string };
  /** Structured About Us content (layout "about"). */
  about?: AboutContent;
}

/** About Us page (client reference about-us (3).html). Every field is editable in Admin → Pages. */
export interface AboutContent {
  hero: { eyebrow: string; title: string; lead: string };
  story: { eyebrow: string; title: string; paragraphs: string[] };
  values: { title: string; subtitle: string; items: { title: string; text: string }[] };
  everyday: { title: string; subtitle: string; categories: { label: string; href: string }[]; audiences: { title: string; text: string }[] };
  quality: { title: string; subtitle: string; items: { title: string; text: string }[] };
  next: { eyebrow: string; title: string; text: string; tagline: string; ctaLabel: string; ctaHref: string };
  contactTitle: string;
}

/** Unpublished edit of a page (`pageDrafts/{slug}`), published from Admin → Pages. */
export type PageDraft = ContentPage & { savedBy: string };

/** Immutable copy of every published version of a page (`pageRevisions/{autoId}`) — the legal audit trail. */
export interface PageRevision {
  id: string;
  slug: string;
  page: ContentPage;
  publishedAt: EpochMs;
  publishedBy: string;
}

export interface Review {
  id: string;
  productId: string;
  rating: number;
  title: string;
  body: string;
  authorName: string;
  verifiedPurchase: boolean;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: EpochMs;
}

export interface FooterLinkGroup {
  title: string;
  links: CtaLink[];
}

/** Public site content bundle used to render layout and homepage. */
export interface SiteContent {
  /** Announcements with requirements already applied and tokens resolved. */
  announcements: Announcement[];
  copy: SiteCopy;
  categories: Category[];
  collections: Collection[];
  homepage: HomepageSection[];
  settings: PublicSettings;
  footer: FooterLinkGroup[];
  /** Revision 3: public support assistant configuration (null when switched off). */
  support: SupportSettings | null;
  devData: boolean;
}

export type PublicSettings = Pick<
  StoreSettings,
  | 'currency'
  | 'freeShippingThresholdPaise'
  | 'standardShippingPaise'
  | 'codEnabled'
  | 'codLimitPaise'
  | 'exchangeDays'
  | 'returnDays'
  | 'refundProcessingDays'
  | 'metroDeliveryText'
  | 'otherDeliveryText'
  | 'contact'
  | 'social'
  | 'promoMessage'
  | 'qr'
  | 'processingTimeText'
  | 'changeOfMindRefunds'
  | 'grievanceOfficer'
>;

/** Return/exchange rules an order was sold under (snapshot taken at checkout). */
export interface ReturnPolicySnapshot {
  version: string;
  returnDays: number;
  exchangeDays: number;
  changeOfMindRefunds: boolean;
}

/* ---------- Commerce ---------- */

export interface CartLine {
  productId: string;
  variantId: string;
  quantity: number;
}

export type PaymentMethod = 'razorpay' | 'cod';

export interface Address {
  name: string;
  phone: string;
  line1: string;
  line2?: string;
  landmark?: string;
  city: string;
  state: string;
  pin: string;
  country: 'IN';
}

export interface SavedAddress extends Address {
  id: string;
  label: string;
  isDefault: boolean;
}

export interface QuoteLine {
  productId: string;
  variantId: string;
  sku: string;
  name: string;
  colour: string;
  size: string;
  image: string;
  quantity: number;
  unitPricePaise: Paise;
  unitMrpPaise: Paise;
  lineTotalPaise: Paise;
  discountPaise: Paise;
  taxRatePercent: number;
  taxPaise: Paise;
  availability: Availability;
  maxQuantity: number;
  problem?: 'unavailable' | 'insufficient_stock' | 'price_changed';
}

export interface Quote {
  lines: QuoteLine[];
  subtotalPaise: Paise;
  mrpTotalPaise: Paise;
  couponCode: string | null;
  couponDiscountPaise: Paise;
  couponMessage: string | null;
  shippingPaise: Paise;
  codFeePaise: Paise;
  /** GST included in the total (prices are tax-inclusive). */
  taxPaise: Paise;
  totalPaise: Paise;
  freeShippingRemainingPaise: Paise;
  codAllowed: boolean;
  codReason: string | null;
  currency: 'INR';
}

export type OrderStatus =
  | 'pending_payment'
  | 'placed'
  | 'confirmed'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'expired'
  | 'returned';

export type PaymentStatus =
  | 'pending'
  | 'authorized'
  | 'paid'
  | 'failed'
  | 'cod_pending'
  | 'cod_collected'
  | 'refund_pending'
  | 'partially_refunded'
  | 'refunded'
  | 'not_required';

export type FulfilmentStatus =
  | 'unfulfilled'
  | 'packed'
  | 'shipment_created'
  | 'in_transit'
  | 'out_for_delivery'
  | 'delivered'
  | 'ndr'
  | 'rto_initiated'
  | 'rto_delivered'
  | 'cancelled';

export interface OrderLineSnapshot {
  productId: string;
  variantId: string;
  sku: string;
  name: string;
  colour: string;
  size: string;
  image: string;
  hsnCode: string;
  quantity: number;
  unitPricePaise: Paise;
  unitMrpPaise: Paise;
  lineTotalPaise: Paise;
  discountPaise: Paise;
  taxRatePercent: number;
  taxPaise: Paise;
}

export interface StatusEvent {
  at: EpochMs;
  type: 'order' | 'payment' | 'fulfilment' | 'return' | 'note';
  status: string;
  note?: string;
  actor: string;
}

export interface Order {
  id: string;
  number: string;
  uid: string | null;
  /** SHA-256 of a random guest token, allowing guest lookups. */
  guestTokenHash: string | null;
  customer: { name: string; email: string; phone: string };
  shippingAddress: Address;
  billingAddress: Address;
  lines: OrderLineSnapshot[];
  coupon: { code: string; discountPaise: Paise } | null;
  subtotalPaise: Paise;
  mrpTotalPaise: Paise;
  shippingPaise: Paise;
  codFeePaise: Paise;
  taxPaise: Paise;
  totalPaise: Paise;
  refundedPaise: Paise;
  paymentMethod: PaymentMethod;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  fulfilmentStatus: FulfilmentStatus;
  shipment: {
    provider: string;
    awb: string;
    courier: string;
    trackingUrl: string;
    labelUrl: string;
    estimatedDelivery: string;
  } | null;
  razorpayOrderId: string | null;
  attribution: Record<string, string>;
  /** analytics/marketing = cookie consent (also gates server-side tracking); emailOffers = newsletter opt-in. */
  consent: { analytics: boolean; marketing: boolean; whatsapp: boolean; emailOffers?: boolean };
  history: StatusEvent[];
  reservationExpiresAt: EpochMs | null;
  purchaseEventSent: boolean;
  idempotencyKey: string;
  /** Return/exchange rules applicable to this order (absent on orders placed before policy versioning). */
  returnPolicy?: ReturnPolicySnapshot;
  createdAt: EpochMs;
  updatedAt: EpochMs;
  devData?: boolean;
}

/** Customer-safe view of an order. */
export type CustomerOrder = Omit<
  Order,
  'guestTokenHash' | 'idempotencyKey' | 'attribution' | 'purchaseEventSent' | 'razorpayOrderId'
>;

export interface Coupon {
  code: string;
  description: string;
  type: 'percent' | 'fixed';
  /** Percent (1–90) or paise. */
  value: number;
  maxDiscountPaise: Paise | null;
  minOrderPaise: Paise;
  productIds: string[];
  collectionIds: string[];
  categoryIds: string[];
  firstOrderOnly: boolean;
  usageLimit: number | null;
  perCustomerLimit: number | null;
  usedCount: number;
  startsAt: EpochMs | null;
  endsAt: EpochMs | null;
  active: boolean;
}

export type ReturnStatus = 'requested' | 'approved' | 'rejected' | 'pickup_scheduled' | 'received' | 'refunded' | 'exchanged' | 'closed';

export interface ReturnRequest {
  id: string;
  orderId: string;
  orderNumber: string;
  uid: string | null;
  /** issue = damaged, defective, incorrect or materially different item (reviewed by staff, not time-barred). */
  type: 'return' | 'exchange' | 'issue';
  lines: { variantId: string; quantity: number; reason: string; exchangeVariantId?: string }[];
  status: ReturnStatus;
  note: string;
  refundPaise: Paise;
  createdAt: EpochMs;
  updatedAt: EpochMs;
}

export interface Serviceability {
  serviceable: boolean;
  codAvailable: boolean;
  /** Only present when a provider or an admin-configured zone supplies it. */
  estimate: { minDays: number; maxDays: number; source: 'provider' | 'manual_zone' } | null;
  message: string;
}

export type AdminRole =
  | 'super_admin'
  | 'store_manager'
  | 'inventory_manager'
  | 'order_manager'
  | 'content_manager'
  | 'customer_support';
