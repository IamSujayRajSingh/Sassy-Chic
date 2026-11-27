/**
 * Builds DEVELOPMENT placeholder images from generated campaign art in assets/dev-source.
 * Output: public/images/dev/**.webp. Replace through the admin dashboard with real photography.
 *
 *   npm run images
 */
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'public/images/dev');
const GRID = path.join(root, 'assets/dev-source/looks-grid.png'); // 3×3 grid of looks
const WIDE = path.join(root, 'assets/dev-source/campaign-wide.png'); // 1536×1024 two-model campaign

type Crop = { x: number; y: number; w: number }; // normalised to a tile, height = w × 4/3
const FULL: Crop = { x: 0.125, y: 0, w: 0.75 };
const UPPER: Crop = { x: 0.2, y: 0.04, w: 0.6 };
const LOWER: Crop = { x: 0.22, y: 0.3, w: 0.52 };
const TIGHT: Crop = { x: 0.31, y: 0.2, w: 0.38 };

const PRODUCTS: Record<string, [number, Crop, Crop, Crop]> = {
  'satin-cowl-neck-top': [0, FULL, UPPER, TIGHT],
  'poplin-oversized-shirt': [3, UPPER, FULL, TIGHT],
  'ribbed-square-neck-tee': [3, FULL, UPPER, TIGHT],
  'corset-detail-top': [7, FULL, UPPER, TIGHT],
  'midnight-slip-dress': [1, FULL, UPPER, TIGHT],
  'linen-wrap-midi-dress': [6, FULL, UPPER, TIGHT],
  'tailored-blazer-jumpsuit': [2, FULL, UPPER, TIGHT],
  'off-shoulder-ruffle-dress': [6, UPPER, FULL, TIGHT],
  'ivory-tweed-co-ord-set': [5, FULL, UPPER, TIGHT],
  'resort-print-co-ord': [5, UPPER, FULL, TIGHT],
  'high-rise-straight-jeans': [3, LOWER, FULL, TIGHT],
  'pleated-wide-leg-trousers': [7, LOWER, FULL, TIGHT],
  'satin-bias-skirt': [8, FULL, LOWER, TIGHT],
  'wool-blend-longline-coat': [4, FULL, UPPER, TIGHT],
  'cable-knit-cardigan': [4, UPPER, FULL, TIGHT],
};

async function tileCrop(tile: number, crop: Crop, file: string, width = 720) {
  const meta = await sharp(GRID).metadata();
  const size = Math.floor((meta.width ?? 1254) / 3);
  const left = (tile % 3) * size + Math.round(crop.x * size);
  const top = Math.floor(tile / 3) * size + Math.round(crop.y * size);
  const w = Math.round(crop.w * size);
  const h = Math.min(Math.round((w * 4) / 3), size - Math.round(crop.y * size));
  await sharp(GRID)
    .extract({ left, top, width: w, height: h })
    .resize(width, Math.round((width * 4) / 3), { fit: 'cover', kernel: 'lanczos3' })
    .modulate({ saturation: 0.96 })
    .webp({ quality: 80 })
    .toFile(path.join(out, file));
}

async function wideCrop(left: number, top: number, width: number, height: number, outW: number, outH: number, file: string) {
  await sharp(WIDE).extract({ left, top, width, height }).resize(outW, outH, { fit: 'cover', kernel: 'lanczos3' }).webp({ quality: 80 }).toFile(path.join(out, file));
}

async function main() {
  await mkdir(path.join(out, 'p'), { recursive: true });
  for (const [slug, [tile, a, b, c]] of Object.entries(PRODUCTS)) {
    await tileCrop(tile, a, `p/${slug}-1.webp`);
    await tileCrop(tile, b, `p/${slug}-2.webp`);
    await tileCrop(tile, c, `p/${slug}-3.webp`);
  }
  // Cropped faux leather jacket → burgundy blazer model from the wide campaign
  await wideCrop(1060, 120, 450, 600, 720, 960, 'p/cropped-faux-leather-jacket-1.webp');
  await wideCrop(1110, 150, 300, 400, 720, 960, 'p/cropped-faux-leather-jacket-2.webp');
  await wideCrop(1170, 260, 180, 240, 720, 960, 'p/cropped-faux-leather-jacket-3.webp');

  // Campaign media
  await wideCrop(0, 80, 1536, 864, 1920, 1080, 'hero-desktop.webp');
  await wideCrop(896, 0, 640, 1024, 900, 1440, 'hero-mobile.webp');
  await wideCrop(717, 0, 819, 1024, 1200, 1500, 'new-season.webp');
  await wideCrop(0, 0, 788, 1024, 1000, 1300, 'split-left.webp');
  await wideCrop(748, 0, 788, 1024, 1000, 1300, 'split-right.webp');
  await tileCrop(1, FULL, 'editorial-1.webp', 900);
  await tileCrop(2, FULL, 'editorial-2.webp', 900);
  await tileCrop(5, FULL, 'editorial-3.webp', 900);
  await tileCrop(4, FULL, 'seasonal-mobile.webp', 900);

  // Seasonal triptych (coat · tweed · suit)
  const meta = await sharp(GRID).metadata();
  const size = Math.floor((meta.width ?? 1254) / 3);
  const tiles = await Promise.all([4, 5, 2].map((t) => sharp(GRID).extract({ left: (t % 3) * size, top: Math.floor(t / 3) * size, width: size, height: size }).resize(600, 600).toBuffer()));
  await sharp({ create: { width: 1800, height: 600, channels: 3, background: '#b9a99a' } })
    .composite(tiles.map((input, i) => ({ input, left: i * 600, top: 0 })))
    .resize(1800, 700, { fit: 'cover' })
    .webp({ quality: 80 })
    .toFile(path.join(out, 'seasonal.webp'));

  const tiles2: [string, number][] = [
    ['category-tops-shirts', 0], ['category-dresses-jumpsuits', 1], ['category-co-ord-sets', 5], ['category-bottomwear', 8], ['category-winterwear', 4],
    ['occasion-work-wear', 2], ['occasion-party-wear', 7], ['occasion-casual-outings', 3], ['occasion-vacation-edit', 6],
  ];
  for (const [name, tile] of tiles2) await tileCrop(tile, FULL, `${name}.webp`, 900);
  console.log('Placeholder images written to public/images/dev');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
