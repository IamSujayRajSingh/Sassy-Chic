/**
 * DEVELOPMENT DATA ONLY.
 * The 16 styles, prices, colourways and labels come from the client prototype (Sassy_Chic_final.html).
 * Photography is generated placeholder art — not real garments. Stock levels are invented for testing.
 * Used by the local preview catalogue and `scripts/seed-database.ts` (demo Firebase project only).
 */
import { searchTokens, slugify, availabilityFor, sizeRank } from './catalogue';
import { discountPercent } from './money';
import { DEFAULT_SETTINGS, publicSettings } from './settings';
import { activeCouponCodes, resolveAnnouncements, resolveSections } from './content-rules';
import { DEFAULT_SUPPORT, faqsFromPage } from './support';
import type {
  Category, Collection, ContentPage, Coupon, FooterLinkGroup, HomepageSection, MediaItem, Product, ProductLabel,
  ProductVariant, PublicProduct, SiteContent, SizeGuide, Announcement, SiteCopy, VideoCollaboration,
} from './types';

const T0 = Date.UTC(2026, 9, 1); // 1 Oct 2026

export const COLOURS = [
  ['Navy', '#1B2A55'], ['Ivory', '#D8CDB8'], ['Blush', '#D9A5A0'], ['Mustard', '#E8A33D'],
  ['Wine', '#6B2335'], ['Sage', '#8FA58B'], ['Black', '#22222A'], ['Denim', '#5C79A8'],
] as const;

export const CATEGORIES: Category[] = [
  { id: 'tops-shirts', name: 'Tops & Shirts', description: 'Satin, poplin and rib — tops that set the tone.', image: img('/images/dev/category-tops-shirts.webp', 'Tops and shirts edit'), sortOrder: 1, visible: true },
  { id: 'dresses-jumpsuits', name: 'Dresses & Jumpsuits', description: 'One piece, whole look. From slip dresses to sharp jumpsuits.', image: img('/images/dev/category-dresses-jumpsuits.webp', 'Dresses and jumpsuits edit'), sortOrder: 2, visible: true },
  { id: 'co-ord-sets', name: 'Co-ord Sets', description: 'Matched sets that do the styling for you.', image: img('/images/dev/category-co-ord-sets.webp', 'Co-ord sets edit'), sortOrder: 3, visible: true },
  { id: 'bottomwear', name: 'Bottomwear', description: 'High-rise denim, wide-leg trousers and bias-cut skirts.', image: img('/images/dev/category-bottomwear.webp', 'Bottomwear edit'), sortOrder: 4, visible: true },
  { id: 'winterwear', name: 'Winterwear', description: 'Longline coats, faux leather and cosy knits.', image: img('/images/dev/category-winterwear.webp', 'Winterwear edit'), sortOrder: 5, visible: true },
];

export const COLLECTIONS: Collection[] = [
  edit('the-new', 'The New', 'Fresh in this season.', [{ field: 'label', value: 'new' }], 1),
  edit('bestsellers', 'Bestsellers', 'The pieces everyone keeps coming back for.', [{ field: 'label', value: 'bestseller' }], 2),
  {
    ...edit('selected-for-you', 'Selected for You', 'Hand-picked by the Sassy Chic studio.', [], 3), kind: 'manual',
    // Revision 3: editorial grid — campaign tiles alternate right/left between rows of products.
    gridLayout: 'editorial',
    gridBanners: [
      { id: 'sfy-1', position: 4, image: { url: '/images/dev/hero-desktop.webp', alt: 'Two models in black and burgundy tailoring', width: 1920, height: 1080 }, title: 'Classic silhouettes, reimagined.', description: 'Tailoring with a softer edge.', linkLabel: 'Shop tailoring', href: '/collections/work-wear' },
      { id: 'sfy-2', position: 6, image: { url: '/images/dev/editorial-1.webp', alt: 'Black satin slip dress on a model', width: 900, height: 1200 }, title: 'Made for the late plans.', linkLabel: 'Shop the Evening Edit', href: '/collections/party-wear' },
    ],
  },
  edit('sale', 'Sale', 'Best-loved pieces at their best prices.', [{ field: 'label', value: 'sale' }], 4),
  // Client revision 2: editorial display names; ids/URLs unchanged. shortName = client's alternative.
  { ...occasion('work-wear', 'The Office Edit', 'Boardroom-ready tailoring and polished separates.', 1), shortName: 'Desk' },
  { ...occasion('party-wear', 'The Evening Edit', 'Satin, slip and statement — made for the late plans.', 2), shortName: 'Dusk' },
  { ...occasion('casual-outings', 'The Everyday Edit', 'Weekend denim, easy tees and brunch-ready layers.', 3), shortName: 'Weekend' },
  { ...occasion('vacation-edit', 'The Resort Edit', 'Linen, ruffles and resort prints for the getaway.', 4), shortName: 'Getaway' },
];

/** Manual membership for "Selected for You" (curated, not personalised). */
export const SELECTED_FOR_YOU = ['corset-detail-top', 'tailored-blazer-jumpsuit', 'ivory-tweed-co-ord-set', 'satin-bias-skirt', 'cropped-faux-leather-jacket', 'linen-wrap-midi-dress', 'pleated-wide-leg-trousers', 'midnight-slip-dress'];

const OCC: Record<string, string> = { work: 'work-wear', party: 'party-wear', casual: 'casual-outings', vacation: 'vacation-edit' };
const CAT: Record<string, string> = { tops: 'tops-shirts', dresses: 'dresses-jumpsuits', coords: 'co-ord-sets', bottoms: 'bottomwear', winter: 'winterwear' };
const CAT_CODE: Record<string, string> = { tops: 'TOP', dresses: 'DRS', coords: 'CRD', bottoms: 'BTM', winter: 'WNT' };
const LABEL: Record<string, ProductLabel> = { new: 'new', best: 'bestseller', sale: 'sale' };

interface Raw {
  name: string; cat: string; occ: string; price: number; mrp: number; label: string; colours: number[];
  desc: string; short: string; fabric: string; care: string; fit: string; specs: [string, string][];
}

const RAW: Raw[] = [
  { name: 'Satin Cowl Neck Top', cat: 'tops', occ: 'party', price: 1799, mrp: 2499, label: 'new', colours: [2, 0, 6], short: 'A liquid satin top with a soft cowl neckline.', desc: 'Cut on the bias for a fluid drape, this cowl neck top catches the light at every turn. Thin adjustable straps and a hip-skimming length make it as easy with tailored trousers as it is with denim.', fabric: 'Satin-finish polyester with a fluid drape.', care: 'Hand wash cold, inside out. Do not wring. Cool iron on the reverse.', fit: 'Relaxed fit. Bias cut — size down for a closer drape.', specs: [['Neckline', 'Cowl'], ['Sleeves', 'Sleeveless, adjustable straps'], ['Length', 'Hip length']] },
  { name: 'Poplin Oversized Shirt', cat: 'tops', occ: 'work', price: 1599, mrp: 1999, label: '', colours: [1, 7, 0], short: 'Crisp cotton poplin in an easy oversized cut.', desc: 'A dropped shoulder, deep cuffs and a curved hem give this crisp poplin shirt its relaxed attitude. Wear it buttoned and tucked for the office or open over a tank at the weekend.', fabric: '100% cotton poplin, mid-weight and crisp.', care: 'Machine wash warm with similar colours. Iron while slightly damp.', fit: 'Oversized fit with dropped shoulders. Take your usual size.', specs: [['Collar', 'Classic point collar'], ['Sleeves', 'Long, buttoned cuffs'], ['Closure', 'Front buttons']] },
  { name: 'Ribbed Square Neck Tee', cat: 'tops', occ: 'casual', price: 999, mrp: 1299, label: 'new', colours: [1, 6, 3], short: 'A fitted rib tee with a clean square neckline.', desc: 'The everyday tee, refined. Fine rib knit and a squared neckline sharpen the silhouette, while the stretch keeps it comfortable from morning coffee to late dinner.', fabric: 'Cotton-modal rib knit with stretch.', care: 'Machine wash cold on a gentle cycle. Dry flat to keep the shape.', fit: 'Slim fit with stretch. True to size.', specs: [['Neckline', 'Square'], ['Sleeves', 'Short'], ['Knit', 'Fine rib']] },
  { name: 'Corset Detail Top', cat: 'tops', occ: 'party', price: 1699, mrp: 2299, label: 'best', colours: [6, 4, 2], short: 'Corset-inspired seams for structure after dark.', desc: 'Panelled seams and light boning shape this corset-inspired top without the stiffness. A concealed side zip and a cropped length pair perfectly with high-rise trousers.', fabric: 'Stretch twill with light internal boning, fully lined.', care: 'Dry clean recommended. Spot clean if needed.', fit: 'Structured, close fit. If between sizes, size up.', specs: [['Neckline', 'Square'], ['Closure', 'Concealed side zip'], ['Length', 'Cropped']] },
  { name: 'Midnight Slip Dress', cat: 'dresses', occ: 'party', price: 3299, mrp: 4299, label: 'best', colours: [0, 4, 6], short: 'A fluid slip silhouette with a skimming midi length.', desc: 'Our signature slip: fine straps, a softly draped neckline and a bias-cut skirt that moves with you. Effortless on its own, sharper under a blazer.', fabric: 'Heavy satin with a soft sheen.', care: 'Hand wash cold or dry clean. Hang to dry. Steam to release creases.', fit: 'Skims the body. Bias cut — take your usual size.', specs: [['Length', 'Midi'], ['Straps', 'Adjustable'], ['Lining', 'Unlined']] },
  { name: 'Linen Wrap Midi Dress', cat: 'dresses', occ: 'vacation', price: 2799, mrp: 3499, label: 'new', colours: [5, 1, 3], short: 'An easy linen-blend wrap with an adjustable waist.', desc: 'Breezy, crease-friendly linen blend in a true wrap shape. Puff sleeves and a tie waist mean you can adjust the fit throughout the day — beach lunch to sunset.', fabric: 'Linen-viscose blend, breathable and lightweight.', care: 'Machine wash cold on a delicate cycle. Line dry. Warm iron.', fit: 'Adjustable wrap fit. True to size.', specs: [['Closure', 'Wrap with tie'], ['Sleeves', 'Puff, elbow length'], ['Length', 'Midi']] },
  { name: 'Tailored Blazer Jumpsuit', cat: 'dresses', occ: 'work', price: 3999, mrp: 5499, label: '', colours: [6, 0, 1], short: 'Blazer tailoring, reimagined as one sharp piece.', desc: 'Notched lapels, padded shoulders and a wide trouser leg come together in a single tailored piece. Belt it to define the waist; wear it with heels or loafers.', fabric: 'Suiting-weight polyester-viscose with stretch.', care: 'Dry clean only.', fit: 'Tailored through the body, wide leg. True to size.', specs: [['Lapel', 'Notched'], ['Closure', 'Button front'], ['Leg', 'Wide, full length']] },
  { name: 'Off-Shoulder Ruffle Dress', cat: 'dresses', occ: 'vacation', price: 2599, mrp: 3799, label: 'sale', colours: [2, 3, 5], short: 'A soft ruffle neckline with an off-shoulder line.', desc: 'Light, swishy and made for golden hour. A ruffled off-shoulder neckline sits on elasticated edges, and the tiered skirt flares into an easy knee length.', fabric: 'Cotton voile, lightweight and airy, with cotton lining.', care: 'Hand wash cold. Dry in shade. Low iron.', fit: 'Relaxed fit with elasticated neckline. True to size.', specs: [['Neckline', 'Off-shoulder ruffle'], ['Length', 'Knee'], ['Lining', 'Fully lined']] },
  { name: 'Ivory Tweed Co-ord Set', cat: 'coords', occ: 'work', price: 4499, mrp: 5999, label: 'best', colours: [1, 2, 0], short: 'Textured tweed jacket and skirt, sold as a set.', desc: 'A cropped boxy jacket with gilt-tone buttons, matched with an A-line mini skirt. Wear the set together for impact, or break it up across your week.', fabric: 'Boucle tweed with fringed edges, fully lined.', care: 'Dry clean only. Store folded.', fit: 'Boxy cropped jacket, high-waist skirt. True to size.', specs: [['Pieces', 'Jacket + skirt'], ['Closure', 'Button jacket, zip skirt'], ['Lining', 'Fully lined']] },
  { name: 'Resort Print Co-ord', cat: 'coords', occ: 'vacation', price: 3299, mrp: 4499, label: 'new', colours: [5, 3, 7], short: 'A relaxed camp shirt and wide shorts in a resort print.', desc: 'Holiday dressing, solved. A camp-collar shirt and matching drawstring shorts in a painterly resort print — wear together or split them up.', fabric: 'Printed viscose crepe, soft and fluid.', care: 'Hand wash cold. Do not tumble dry. Cool iron.', fit: 'Relaxed fit throughout. True to size.', specs: [['Pieces', 'Shirt + shorts'], ['Collar', 'Camp collar'], ['Waist', 'Elastic with drawstring']] },
  { name: 'High-Rise Straight Jeans', cat: 'bottoms', occ: 'casual', price: 2199, mrp: 2799, label: 'best', colours: [7, 0, 6], short: 'High-rise denim with a straight cut through the leg.', desc: 'Rigid-look denim with a touch of comfort stretch, a true high rise and a straight leg that falls cleanly to the ankle. No gaping at the back waist.', fabric: 'Cotton denim with 2% elastane.', care: 'Wash inside out, cold, with similar colours. Line dry.', fit: 'High rise, straight leg. True to waist size.', specs: [['Rise', 'High'], ['Leg', 'Straight'], ['Closure', 'Zip fly with button']] },
  { name: 'Pleated Wide-Leg Trousers', cat: 'bottoms', occ: 'work', price: 2299, mrp: 2999, label: '', colours: [6, 1, 0], short: 'Front-pleated trousers with a fluid wide leg.', desc: 'Double front pleats, a high waist and a pressed crease give these trousers their sharp line. The fluid fabric keeps them easy to wear all day.', fabric: 'Crepe suiting with a soft drape.', care: 'Machine wash cold, gentle. Hang to dry. Press the crease warm.', fit: 'High waist, wide leg. Long length — suits heels.', specs: [['Rise', 'High'], ['Leg', 'Wide'], ['Pockets', 'Side and back welt']] },
  { name: 'Satin Bias Skirt', cat: 'bottoms', occ: 'party', price: 1899, mrp: 2599, label: 'sale', colours: [4, 2, 6], short: 'A midi skirt cut on the bias for a liquid fall.', desc: 'The skirt that goes everywhere: a bias-cut satin midi on a slim elastic waist. Pair with a knit for day, a cami for night.', fabric: 'Satin-back crepe with high sheen.', care: 'Hand wash cold. Hang to dry. Cool iron on reverse.', fit: 'Skims the hips. Elastic waist. True to size.', specs: [['Length', 'Midi'], ['Waist', 'Elasticated'], ['Cut', 'Bias']] },
  { name: 'Wool-Blend Longline Coat', cat: 'winter', occ: 'work', price: 6499, mrp: 8999, label: 'new', colours: [1, 6, 0], short: 'A double-breasted longline coat in a warm wool blend.', desc: 'Investment outerwear: a double-breasted coat with strong shoulders and a calf-skimming length. Roomy enough for knits underneath.', fabric: 'Wool-polyester blend with satin lining.', care: 'Dry clean only. Brush to refresh.', fit: 'Relaxed fit designed for layering. True to size.', specs: [['Closure', 'Double-breasted'], ['Length', 'Calf'], ['Lining', 'Fully lined']] },
  { name: 'Cropped Faux Leather Jacket', cat: 'winter', occ: 'party', price: 4999, mrp: 6999, label: 'sale', colours: [6, 4, 0], short: 'A cropped biker in supple faux leather.', desc: 'Moto attitude without the bulk. A cropped length, angled zips and supple vegan leather that softens with wear.', fabric: 'Polyurethane faux leather with polyester lining.', care: 'Wipe clean with a damp cloth. Do not wash or iron.', fit: 'Cropped, close fit. If layering, size up.', specs: [['Closure', 'Asymmetric zip'], ['Length', 'Cropped'], ['Material', 'Vegan faux leather']] },
  { name: 'Cable Knit Cardigan', cat: 'winter', occ: 'casual', price: 2999, mrp: 3999, label: '', colours: [1, 2, 5], short: 'A chunky cable cardigan for slow, cosy mornings.', desc: 'Heritage cables, horn-effect buttons and a slouchy shape. Throw it over a slip dress or wear it buttoned on its own.', fabric: 'Acrylic-wool blend chunky knit.', care: 'Hand wash cold. Dry flat. Do not hang.', fit: 'Relaxed, slightly oversized fit. True to size.', specs: [['Knit', 'Chunky cable'], ['Closure', 'Buttons'], ['Sleeves', 'Long, ribbed cuffs']] },
];

const SIZES = ['XS', 'S', 'M', 'L', 'XL'];

function img(url: string, alt: string, extra: Partial<MediaItem> = {}): MediaItem {
  return { url, alt, width: 900, height: 1200, ...extra };
}
function edit(id: string, name: string, description: string, rules: Collection['rules'], sortOrder: number): Collection {
  return { id, name, description, kind: 'rule', group: 'edit', rules, strategy: 'curated', banner: null, gridBanners: [], sortOrder, visible: true };
}
function occasion(id: string, name: string, description: string, sortOrder: number): Collection {
  return {
    id, name, description, kind: 'rule', group: 'occasion', rules: [{ field: 'occasion', value: id }], strategy: 'curated', sortOrder, visible: true,
    banner: { desktop: { url: `/images/dev/occasion-${id}.webp`, alt: `${name} edit`, width: 900, height: 1200 }, mobile: null }, gridBanners: [],
  };
}

export const SAMPLE_PRODUCTS: Product[] = [];
export const SAMPLE_VARIANTS: ProductVariant[] = [];

RAW.forEach((r, index) => {
  const n = index + 1;
  const slug = slugify(r.name);
  const id = slug;
  const created = T0 + n * 86_400_000;
  const media: MediaItem[] = [
    img(`/images/dev/p/${slug}-1.webp`, `${r.name} — front view (development placeholder)`, { kind: 'front' }),
    img(`/images/dev/p/${slug}-2.webp`, `${r.name} — detail view (development placeholder)`, { kind: 'detail' }),
    img(`/images/dev/p/${slug}-3.webp`, `${r.name} — fabric close-up (development placeholder)`, { kind: 'fabric' }),
  ];
  SAMPLE_PRODUCTS.push({
    id, name: r.name, slug, description: r.desc, shortDescription: r.short, categoryId: CAT[r.cat] ?? 'tops-shirts',
    collectionIds: SELECTED_FOR_YOU.includes(slug) ? ['selected-for-you'] : [], occasions: [OCC[r.occ] ?? 'casual-outings'],
    brand: 'Sassy Chic', sellingPricePaise: r.price * 100, mrpPaise: r.mrp * 100, fabric: r.fabric, careInstructions: r.care, fit: r.fit,
    modelInformation: 'Model is 5\'8" (173 cm) and wears size S. (Placeholder — replace with actual model details.)', sizeGuideId: r.cat === 'bottoms' ? 'bottoms' : 'apparel',
    specifications: r.specs.map(([label, value]) => ({ label, value })), media, labels: r.label ? [LABEL[r.label] as ProductLabel] : [],
    seoTitle: `${r.name} | Sassy Chic`, seoDescription: r.short, status: 'published', featuredRank: n * 10,
    // No real sales yet: Bestselling sort falls back to the curated bestseller label.
    salesCount: 0, hsnCode: '6204', publishedAt: created, createdAt: created, updatedAt: created, devData: true,
  });
  r.colours.forEach((ci, cIndex) => {
    const [colour, hex] = COLOURS[ci] ?? COLOURS[0];
    SIZES.forEach((size, sIndex) => {
      if ((n + sIndex) % 7 === 3) return; // prototype rule: one size per style is not offered
      const sku = `SC-${CAT_CODE[r.cat]}-${String(n).padStart(2, '0')}-${colour.slice(0, 3).toUpperCase()}-${size}`;
      const stock = (n * 7 + sIndex * 3 + cIndex * 5) % 11; // includes zeros to exercise out-of-stock states
      SAMPLE_VARIANTS.push({
        id: sku.toLowerCase(), productId: id, sku, colour, colourHex: hex, size, sellingPricePaise: r.price * 100, mrpPaise: r.mrp * 100,
        availableStock: stock, reservedStock: 0, lowStockThreshold: 3, media: cIndex === 0 ? [] : [], weightGrams: r.cat === 'winter' ? 900 : 350,
        dimensionsCm: { l: 32, w: 26, h: r.cat === 'winter' ? 8 : 3 }, status: 'active', createdAt: created, updatedAt: created,
      });
    });
  });
});

export const SIZE_GUIDES: SizeGuide[] = [
  {
    id: 'apparel', name: 'Tops, dresses, co-ords & outerwear', unit: 'in', columns: ['Bust', 'Waist', 'Hip'],
    rows: [
      { size: 'XS', values: ['32', '26', '35'] }, { size: 'S', values: ['34', '28', '37'] }, { size: 'M', values: ['36', '30', '39'] },
      { size: 'L', values: ['38', '32', '41'] }, { size: 'XL', values: ['40', '34', '43'] },
    ],
    notes: 'Body measurements. Placeholder chart — replace with the client\'s approved garment measurements.',
  },
  {
    id: 'bottoms', name: 'Bottomwear', unit: 'in', columns: ['Waist', 'Hip', 'Inseam'],
    rows: [
      { size: 'XS', values: ['25', '34', '30'] }, { size: 'S', values: ['27', '36', '30'] }, { size: 'M', values: ['29', '38', '30.5'] },
      { size: 'L', values: ['31', '40', '30.5'] }, { size: 'XL', values: ['33', '42', '31'] },
    ],
    notes: 'Body measurements. Placeholder chart — replace with the client\'s approved garment measurements.',
  },
];

/** Evaluates rule collections for a product (used by the projection). */
export function ruleMatches(c: Collection, p: Product): boolean {
  if (c.kind !== 'rule' || !c.rules.length) return false;
  return c.rules.every((r) => {
    switch (r.field) {
      case 'label': return p.labels.includes(r.value as ProductLabel);
      case 'category': return p.categoryId === r.value;
      case 'occasion': return p.occasions.includes(r.value);
      case 'maxPrice': return p.sellingPricePaise <= Number(r.value);
      case 'minDiscount': return discountPercent(p.sellingPricePaise, p.mrpPaise) >= Number(r.value);
      case 'publishedWithinDays': return !!p.publishedAt && Date.now() - p.publishedAt <= Number(r.value) * 86_400_000;
      default: return false;
    }
  });
}

/** Builds the public projection of a product. Shared with Cloud Functions. */
export function projectProduct(p: Product, variants: ProductVariant[], collections: Collection[], categories: Category[], salesRank: number, rating: PublicProduct['rating'] = null): PublicProduct {
  const active = variants.filter((v) => v.status === 'active').sort((a, b) => a.colour.localeCompare(b.colour) || sizeRank(a.size) - sizeRank(b.size));
  const colours: { name: string; hex: string }[] = [];
  for (const v of variants.filter((x) => x.status === 'active')) if (!colours.some((c) => c.name === v.colour)) colours.push({ name: v.colour, hex: v.colourHex });
  // keep the colour order of first appearance in creation order
  const sizes = [...new Set(active.map((v) => v.size))].sort((a, b) => sizeRank(a) - sizeRank(b));
  const collectionIds = [...new Set([...p.collectionIds, ...collections.filter((c) => ruleMatches(c, p)).map((c) => c.id)])];
  const prices = active.map((v) => v.sellingPricePaise);
  const minPrice = prices.length ? Math.min(...prices) : p.sellingPricePaise;
  const mrpForMin = active.find((v) => v.sellingPricePaise === minPrice)?.mrpPaise ?? p.mrpPaise;
  const category = categories.find((c) => c.id === p.categoryId);
  const occasionNames = collections.filter((c) => p.occasions.includes(c.id)).map((c) => c.name);
  return {
    id: p.id, name: p.name, slug: p.slug, description: p.description, shortDescription: p.shortDescription, categoryId: p.categoryId,
    collectionIds, occasions: p.occasions, brand: p.brand, sellingPricePaise: minPrice, mrpPaise: mrpForMin,
    discountPercent: discountPercent(minPrice, mrpForMin), fabric: p.fabric, careInstructions: p.careInstructions, fit: p.fit,
    modelInformation: p.modelInformation, sizeGuideId: p.sizeGuideId, specifications: p.specifications, media: p.media, labels: p.labels,
    seoTitle: p.seoTitle, seoDescription: p.seoDescription,
    ...(p.video?.url ? { video: p.video } : {}),
    ...(p.relatedProductIds?.length ? { relatedProductIds: p.relatedProductIds } : {}),
    variants: active.map((v) => ({
      id: v.id, sku: v.sku, colour: v.colour, colourHex: v.colourHex, size: v.size, sellingPricePaise: v.sellingPricePaise, mrpPaise: v.mrpPaise,
      availability: availabilityFor(v.availableStock - v.reservedStock, v.lowStockThreshold), media: v.media,
    })),
    colours, sizes, inStock: active.some((v) => v.availableStock - v.reservedStock > 0), featuredRank: p.featuredRank, salesRank, rating,
    searchTokens: searchTokens({ name: p.name, category: category?.name, collections: collections.filter((c) => collectionIds.includes(c.id)).map((c) => c.name), occasions: occasionNames, skus: active.map((v) => v.sku), colours: colours.map((c) => c.name) }),
    publishedAt: p.publishedAt ?? p.createdAt, updatedAt: p.updatedAt, ...(p.devData ? { devData: true } : {}),
  };
}


export function samplePublicProducts(): PublicProduct[] {
  // Same rank formula as the Firestore projection: lower = more units sold; ties when there are no sales.
  return SAMPLE_PRODUCTS.filter((p) => p.status === 'published').map((p) =>
    projectProduct(p, SAMPLE_VARIANTS.filter((v) => v.productId === p.id), COLLECTIONS, CATEGORIES, 1_000_000 - (p.salesCount || 0)),
  );
}

const camp = (file: string, alt: string, w = 1600, h = 1067): MediaItem => ({ url: `/images/dev/${file}`, alt, width: w, height: h });

export const HOMEPAGE: HomepageSection[] = [
  {
    id: 'hero', type: 'hero', enabled: true, sortOrder: 1,
    slides: [{
      id: 'hero-1', eyebrow: 'The new season', title: 'Command the Room', subtitle: 'For the woman who leads, not follows.',
      cta: { label: 'Explore', href: '/collections/the-new' }, desktop: camp('hero-desktop.webp', 'Two models in black and burgundy tailoring against a sunlit concrete wall', 1920, 1080),
      mobile: camp('hero-mobile.webp', 'Model in a burgundy blazer and black wide-leg trousers', 900, 1440), align: 'center', tone: 'light',
      copyOptions: {
        titles: ['Command the Room', 'Poise, Perfected'],
        subtitles: ['For the woman who leads, not follows.', 'What’s new, what’s next, what’s yours.', 'Made for the woman who knows her style.'],
        ctaLabels: ['Explore'],
      },
    }],
  },
  {
    id: 'new-season', type: 'newSeason', enabled: true, sortOrder: 2, title: 'Refined Essentials', subtitle: 'Considered silhouettes, made to be worn your way.',
    panels: [{ id: 'ns-1', eyebrow: 'Just dropped', title: 'Refined Essentials', subtitle: 'Considered silhouettes, made to be worn your way.', cta: { label: 'Discover', href: '/collections/the-new' }, desktop: camp('new-season.webp', 'Model in a burgundy oversized blazer', 1200, 1500), mobile: null, align: 'left', tone: 'light' }],
  },
  { id: 'categories', type: 'categories', enabled: true, sortOrder: 3, title: 'The Collections', ctaLabel: 'Shop the Edit', ctaHref: '/collections/all' },
  {
    id: 'statement', type: 'statement', enabled: true, sortOrder: 4,
    text: 'No rules. Just style. · Elevate. Express. Own. · Dress loud, live chic. · Sassy cuts. Chic always.',
    messages: [
      { id: 'm1', text: 'The New', href: '/collections/the-new', enabled: true },
      { id: 'm2', text: 'Free Delivery over {freeShippingThreshold}', enabled: true, requires: ['freeShipping'] },
      { id: 'm3', text: 'Easy Returns', href: '/policies/returns', enabled: true, requires: ['returns'] },
      { id: 'm4', text: 'Considered Silhouettes', enabled: true },
    ],
  },
  {
    id: 'split', type: 'splitCampaign', enabled: true, sortOrder: 5,
    panels: [
      // Approved by the client — keep unchanged.
      { id: 'split-1', title: 'No rules. Just style.', subtitle: 'Sassy essentials, made for every you. Elevate. Express. Own.', cta: { label: 'Shop now', href: '/collections/party-wear' }, desktop: camp('split-left.webp', 'Model in a draped black gown and leather boots', 1000, 1300), mobile: null, align: 'center', tone: 'light' },
      { id: 'split-2', title: 'Classic fashion.', subtitle: 'Cut to flatter. Made to last.', cta: { label: 'Shop now', href: '/collections/work-wear' }, desktop: camp('split-right.webp', 'Model in a burgundy blazer with hands in pockets', 1000, 1300), mobile: null, align: 'center', tone: 'light' },
    ],
  },
  { id: 'new-arrivals', type: 'productRail', enabled: true, sortOrder: 6, title: 'New In', collectionId: 'the-new', ctaLabel: 'Shop the Edit' },
  { id: 'occasions', type: 'occasions', enabled: true, sortOrder: 7, title: 'A look for every plan.', ctaLabel: 'Shop the Edit' },
  { id: 'selected', type: 'productRail', enabled: true, sortOrder: 8, title: 'Our Edit, For You', collectionId: 'selected-for-you', ctaLabel: 'Shop the Edit' },
  { id: 'bestsellers', type: 'productRail', enabled: true, sortOrder: 9, title: 'Cult Favourites', collectionId: 'bestsellers', ctaLabel: 'Shop the Edit' },
  {
    id: 'editorial-grid', type: 'editorialGrid', enabled: true, sortOrder: 10, title: 'The Lookbook', collectionId: 'all', ctaLabel: 'Shop the Edit', ctaHref: '/collections/all',
    panels: [
      { id: 'eg-1', title: 'The Evening Slip', cta: { label: 'Discover', href: '/collections/party-wear' }, desktop: camp('editorial-1.webp', 'Black satin slip dress on a model', 900, 1200), mobile: null, align: 'center', tone: 'light' },
      { id: 'eg-2', title: 'The Art of the Suit', cta: { label: 'Shop tailoring', href: '/collections/work-wear' }, desktop: camp('editorial-2.webp', 'Brown three-piece suit on a model', 900, 1200), mobile: null, align: 'center', tone: 'light' },
      { id: 'eg-3', title: 'The Tweed Edit', cta: { label: 'Shop co-ords', href: '/collections/co-ord-sets' }, desktop: camp('editorial-3.webp', 'Ivory tweed jacket and skirt on a model', 900, 1200), mobile: null, align: 'center', tone: 'light' },
    ],
  },
  {
    // Client: no messaging until final winterwear styles are ready. Copy is kept (hidden) for reference only.
    id: 'seasonal', type: 'seasonal', enabled: true, sortOrder: 11,
    panels: [{ id: 'season-1', eyebrow: 'Winterwear', title: 'Layer up. Stay sassy.', subtitle: 'Longline coats, faux leather and cosy knits.', cta: { label: 'Shop winterwear', href: '/collections/winterwear' }, desktop: camp('seasonal.webp', 'Camel coat, ivory tweed and brown tailoring looks', 1800, 700), mobile: camp('seasonal-mobile.webp', 'Model in a camel longline coat', 900, 1200), align: 'center', tone: 'light', hideText: true }],
  },
  { id: 'reviews', type: 'reviews', enabled: true, sortOrder: 12, title: 'In their words' },
  {
    // Revision 3: requested by the client (proposed copy, editable). Placed directly above the collaboration section.
    // No 24/7, same-day dispatch or customer-count claims. "Easy Exchanges" hides itself if exchanges are switched off.
    id: 'trust', type: 'trust', enabled: true, sortOrder: 13, title: 'Why People Choose Sassy Chic', subtitle: 'Considered design. Confident style. Quality you can trust.',
    messages: [
      { id: 't1', icon: 'design', text: 'Considered Design', detail: 'Thoughtfully designed silhouettes for every version of you.', enabled: true },
      { id: 't2', icon: 'exchange', text: 'Easy Exchanges', detail: 'A simpler way to find your perfect fit.', enabled: true, requires: ['exchanges'] },
      { id: 't3', icon: 'support', text: 'Customer Support', detail: 'We’re here to help throughout your shopping journey.', enabled: true },
    ],
  },
  // Revision 3: client's exact wording for the collaboration section.
  { id: 'videos', type: 'videos', enabled: true, sortOrder: 14, eyebrow: 'The Feature', title: 'In Her Words', subtitle: 'Creators and collaborators, styled with Sassy Chic.' },
];

export const ANNOUNCEMENTS: Announcement[] = [
  { id: 'a1', text: 'Complimentary shipping on orders above {freeShippingThreshold}', enabled: true, requires: ['freeShipping'] },
  { id: 'a2', text: 'Enjoy 10% off with code SASSY10', href: '/collections/the-new', enabled: true, requires: ['coupon:SASSY10'] },
  { id: 'a3', text: 'Exchanges within {exchangeDays} days', href: '/policies/returns', enabled: true, requires: ['exchanges'] },
];

export const SITE_COPY: SiteCopy = {
  footerDescription: ['Premium women’s western wear.', 'Considered design, made accessible.'],
  newsletter: { eyebrow: 'The Sassy list', title: 'The Season, First', subtitle: 'Early access to new collections', ctaLabel: 'Join the list', ctaOptions: ['Join the list', 'Join'] },
};

/** Footer columns (Underneat reference structure, Sassy Chic content). `#cookie-preferences` opens the consent panel. */
export const FOOTER: FooterLinkGroup[] = [
  { title: 'Customer Service', links: [{ label: 'Track Order', href: '/track-order' }, { label: 'Return / Exchange', href: '/account' }, { label: 'Size Guide', href: '/size-guide' }, { label: 'Find Your Fit', href: '/find-your-fit' }, { label: 'FAQs', href: '/contact#frequently-asked-questions' }, { label: 'Contact Us', href: '/contact' }, { label: 'My Account', href: '/account' }] },
  { title: 'Policies', links: [{ label: 'Privacy Policy', href: '/policies/privacy' }, { label: 'Terms & Conditions', href: '/policies/terms' }, { label: 'Shipping / Delivery', href: '/policies/shipping' }, { label: 'Returns & Exchange', href: '/policies/returns' }, { label: 'Cookie Preferences', href: '#cookie-preferences' }] },
  { title: 'Brand', links: [{ label: 'About Us', href: '/about' }, { label: 'The Lookbook', href: '/lookbook' }, { label: 'Blogs', href: '/blogs' }, { label: 'The Collections', href: '/collections/all' }] },
];

export const BLOG_CATEGORIES = ['Style Guides', 'Seasonal Trends', 'Fashion Inspiration', 'Wardrobe Essentials', 'Styling Tips', 'Behind the Brand'];

/**
 * DEVELOPMENT placeholders for the video section. Shown only in the local preview (devData) and clearly
 * labelled; production shows published client videos only.
 */
export const DEV_VIDEO_PLACEHOLDERS: VideoCollaboration[] = ['midnight-slip-dress', 'tailored-blazer-jumpsuit', 'linen-wrap-midi-dress', 'ivory-tweed-co-ord-set', 'high-rise-straight-jeans', 'satin-cowl-neck-top'].map((slug, i) => ({
  id: `placeholder-${i + 1}`, title: 'Client video pending', creatorName: 'Placeholder', description: 'Development placeholder — replace with an approved creator or customer video in Admin → Videos & Collaborations.',
  videoType: 'upload', videoUrl: '', externalVideoUrl: '', thumbnailUrl: `/images/dev/p/${slug}-1.webp`, captionsUrl: '', productId: slug, collectionId: '', ctaLabel: 'Shop the look', ctaUrl: `/products/${slug}`,
  displayOrder: i + 1, isPublished: false, archived: false, createdAt: T0, updatedAt: T0, placeholder: true,
}));

export const PAGES: ContentPage[] = [
  { slug: 'about', title: 'About Sassy Chic', updatedAt: T0, seoDescription: 'Sassy Chic is accessible premium women’s western wear, designed in India.', body: '## Sassy cuts. Chic always.\n\nSassy Chic designs women’s western wear for the ones who walk in like they own the room — sharp tailoring, liquid satin, considered denim and pieces made to be worn your way.\n\n## Accessible premium\n\nWe obsess over fit, fabric and finish so that each piece earns its place in your wardrobe — at a price that makes sense.\n\n*This page is placeholder copy. Replace it with the brand story approved by Sassy Chic.*' },
  { slug: 'contact', title: 'Contact & FAQs', updatedAt: T0, seoDescription: 'Contact Sassy Chic customer care and read frequently asked questions.', body: '## Get in touch\n\nOur customer care details will appear here once confirmed by the brand.\n\n## Frequently asked questions\n\n### How long does delivery take?\n\nDelivery times depend on your PIN code. Check your PIN code on any product page for an estimate where available.\n\n### Can I exchange for a different size?\n\nYes — see our [returns and exchanges policy](/policies/returns) for the current window and conditions.\n\n### Is cash on delivery available?\n\nCash on delivery is available on eligible PIN codes and order values. Eligibility is shown at checkout.\n\n### How should I care for satin and linen pieces?\n\nFollow the care instructions on each product page and the garment’s care label.' },
  { slug: 'shipping', title: 'Shipping policy', updatedAt: T0, body: '## Shipping\n\n**Provisional policy — pending approval by Sassy Chic.**\n\n- Free shipping on orders above ₹2,999 (after discounts).\n- A standard shipping fee of ₹149 applies below that value.\n- Indicative delivery: metro cities 2–4 business days; other locations 4–7 business days.\n- Delivery estimates for your PIN code are shown only when our logistics partner can provide them.' },
  { slug: 'returns', title: 'Returns & exchanges', updatedAt: T0, body: '## Returns & exchanges\n\n**Provisional policy — pending approval by Sassy Chic.**\n\n- Request an exchange or return within 15 days of delivery from your account or the order tracking page.\n- Items must be unworn, unwashed and with all tags attached.\n- Refunds are processed to the original payment method within 5–7 business days of the returned item passing quality checks.\n- Cash on delivery refunds are issued to a bank account or as store credit, as agreed with customer care.' },
  { slug: 'privacy', title: 'Privacy policy', updatedAt: T0, body: '## Privacy policy\n\n**Placeholder — this policy must be drafted or reviewed by the client’s legal adviser before launch, including compliance with India’s Digital Personal Data Protection Act, 2023.**\n\n- We collect the information needed to process your orders: name, contact details and delivery address.\n- Payments are processed by our payment partner; we do not store card numbers or UPI PINs.\n- Analytics and marketing cookies are used only with your consent, which you can change at any time.\n- You can request deletion of your account from your account page.' },
  { slug: 'terms', title: 'Terms & conditions', updatedAt: T0, body: '## Terms & conditions\n\n**Placeholder — to be supplied by the client’s legal adviser before launch.**\n\nPrices are in Indian Rupees and inclusive of applicable taxes. Orders are confirmed once payment is verified or, for cash on delivery, once the order is accepted.' },
  { slug: 'size-guide', title: 'Size guide', updatedAt: T0, body: '## Find your fit\n\nMeasure over light clothing. If you are between sizes, each product page notes whether to size up or down. For step-by-step measuring help and a size suggestion, see [Find Your Fit](/find-your-fit).' },
  { slug: 'find-your-fit', title: 'Find Your Fit', updatedAt: T0, seoDescription: 'How to measure yourself and choose your Sassy Chic size.', body: '## How to measure\n\nUse a soft tape measure over light clothing or underwear. Keep the tape level and snug, but not tight.\n\n### Bust\n\nMeasure around the fullest part of your bust, keeping the tape straight across your back.\n\n### Waist\n\nMeasure around your natural waist — the narrowest part of your torso, usually just above the navel.\n\n### Hips\n\nStand with your feet together and measure around the fullest part of your hips and seat.\n\n## Choosing between sizes\n\nEach product page notes how the piece fits (for example relaxed, tailored or bias cut). If you are between sizes, follow that note. For anything else, [contact us](/contact) and we will help you choose.' },
  { slug: 'lookbook', title: 'Lookbook', updatedAt: T0, body: 'Our season, styled. Every look links back to the pieces in it.' },
  // Revision 3: Careers (More menu). No vacancies are invented — the team adds roles here when they open.
  { slug: 'careers', title: 'Careers', updatedAt: T0, seoDescription: 'Careers at Sassy Chic.', body: '## Work with us\n\nSassy Chic designs women’s western wear for the woman who walks in like she owns the room. We are a small team that cares about fit, fabric and finish.\n\n*Placeholder introduction — replace with copy approved by Sassy Chic.*\n\n## Open positions\n\nThere are no open positions right now. New roles will be listed here when they open.\n\n## How to apply\n\nApplication details will be published with each role.' },
];

export const SAMPLE_COUPONS: Coupon[] = [
  { code: 'SASSY10', description: '10% off your order (provisional promotion)', type: 'percent', value: 10, maxDiscountPaise: null, minOrderPaise: 0, productIds: [], collectionIds: [], categoryIds: [], firstOrderOnly: false, usageLimit: null, perCustomerLimit: 1, usedCount: 0, startsAt: null, endsAt: null, active: true },
];

export function sampleSiteContent(now = Date.now()): SiteContent {
  const settings = publicSettings(DEFAULT_SETTINGS);
  const ctx = { settings, activeCoupons: activeCouponCodes(SAMPLE_COUPONS, now) };
  return {
    announcements: resolveAnnouncements(ANNOUNCEMENTS, ctx),
    copy: SITE_COPY,
    categories: CATEGORIES,
    collections: COLLECTIONS,
    homepage: resolveSections(HOMEPAGE, ctx),
    // Preview only: the QR widget points at the store's own homepage so the homepage-only behaviour can be
    // reviewed. Deployed projects keep it off until the client supplies a real destination.
    settings: { ...settings, qr: { ...settings.qr, enabled: true, destinationUrl: 'https://www.sassychic.co.in/', caption: 'Scan to shop on your phone', mode: 'auto', showOnMobile: false } },
    footer: FOOTER,
    support: { ...DEFAULT_SUPPORT, faqs: faqsFromPage(PAGES.find((p) => p.slug === 'contact') ?? null) },
    devData: true,
  };
}
