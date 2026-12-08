/**
 * Builds the website logo and icons from the client's logo artwork (white line art on navy):
 *   assets/brand/sassy-chic-logo.jpeg
 *
 * Output (public/):
 *   brand/logo-ink.png      transparent logo in the ink colour, for the light header and white panels
 *   brand/logo-white.png    transparent white logo, for the navy footer and admin sidebar
 *   favicon.ico             16/32/48 px, the logo's first "s" in white on navy
 *   favicon-32.png, apple-touch-icon.png (180), icon-192.png, icon-512.png
 *
 *   npm run brand
 */
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const SOURCE = path.join(root, 'assets/brand/sassy-chic-logo.jpeg');
const PUBLIC = path.join(root, 'public');
const INK = { r: 0x12, g: 0x15, b: 0x1f }; // --sc-ink
const WHITE = { r: 255, g: 255, b: 255 };
const NAVY = { r: 0x0e, g: 0x17, b: 0x30 }; // --sc-navy

type Mask = { data: Uint8Array; width: number; height: number };
type Box = { left: number; top: number; width: number; height: number };

/** Alpha mask from brightness: the navy background becomes transparent, the white lines opaque (anti-aliased). */
async function lineMask(): Promise<Mask> {
  const { data, info } = await sharp(SOURCE).greyscale().raw().toBuffer({ resolveWithObject: true });
  const bg = 45; // navy background luminance in the JPEG (with compression noise)
  const fg = 225; // white line luminance
  const alpha = new Uint8Array(info.width * info.height);
  for (let i = 0; i < alpha.length; i++) alpha[i] = Math.round(Math.min(1, Math.max(0, (data[i]! - bg) / (fg - bg))) * 255);
  return { data: alpha, width: info.width, height: info.height };
}

/** Bounding box of opaque pixels inside a region. */
function bounds(m: Mask, region: Box = { left: 0, top: 0, width: m.width, height: m.height }, threshold = 96): Box {
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  for (let y = region.top; y < region.top + region.height; y++) {
    for (let x = region.left; x < region.left + region.width; x++) {
      if (m.data[y * m.width + x]! >= threshold) {
        x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      }
    }
  }
  if (x1 < 0) throw new Error('No logo lines found in the region.');
  return { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

/** Tinted RGBA image of the mask, cropped to a box. */
function tinted(m: Mask, box: Box, colour: { r: number; g: number; b: number }) {
  const out = Buffer.alloc(box.width * box.height * 4);
  for (let y = 0; y < box.height; y++) {
    for (let x = 0; x < box.width; x++) {
      const o = (y * box.width + x) * 4;
      out[o] = colour.r; out[o + 1] = colour.g; out[o + 2] = colour.b;
      out[o + 3] = m.data[(box.top + y) * m.width + box.left + x]!;
    }
  }
  return sharp(out, { raw: { width: box.width, height: box.height, channels: 4 } });
}

/** The first letter of "sassy": columns from the left edge of the word up to the first empty column. */
function firstLetter(m: Mask, word: Box): Box {
  let end = word.left;
  let seen = false;
  for (let x = word.left; x < word.left + word.width; x++) {
    let filled = false;
    for (let y = word.top; y < word.top + word.height && !filled; y++) filled = m.data[y * m.width + x]! >= 96;
    if (filled) { seen = true; end = x; } else if (seen) break;
  }
  return bounds(m, { left: word.left, top: word.top, width: end - word.left + 1, height: word.height });
}

/** Square icon: the letter in white, centred on navy with a margin. */
async function icon(m: Mask, letter: Box, size: number): Promise<Buffer> {
  const inner = Math.round(size * (size <= 48 ? 0.78 : 0.62));
  const glyph = await tinted(m, letter, WHITE).png().toBuffer();
  const scaled = await sharp(glyph).resize({ width: inner, height: inner, fit: 'inside' }).png().toBuffer();
  return sharp({ create: { width: size, height: size, channels: 4, background: { ...NAVY, alpha: 1 } } })
    .composite([{ input: scaled, gravity: 'center' }])
    .png()
    .toBuffer();
}

/** ICO container holding PNG images (supported by every current browser). */
function ico(images: { size: number; png: Buffer }[]): Buffer {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(images.length, 4);
  const entries: Buffer[] = [];
  let offset = 6 + 16 * images.length;
  for (const { size, png } of images) {
    const e = Buffer.alloc(16);
    e.writeUInt8(size >= 256 ? 0 : size, 0); e.writeUInt8(size >= 256 ? 0 : size, 1);
    e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6); e.writeUInt32LE(png.length, 8); e.writeUInt32LE(offset, 12);
    entries.push(e);
    offset += png.length;
  }
  return Buffer.concat([header, ...entries, ...images.map((i) => i.png)]);
}

async function main() {
  const m = await lineMask();
  const logo = bounds(m);
  const pad = Math.round(logo.height * 0.04);
  const box = { left: Math.max(0, logo.left - pad), top: Math.max(0, logo.top - pad), width: Math.min(m.width - logo.left + pad, logo.width + 2 * pad), height: Math.min(m.height - logo.top + pad, logo.height + 2 * pad) };

  await mkdir(path.join(PUBLIC, 'brand'), { recursive: true });
  for (const [name, colour] of [['logo-ink', INK], ['logo-white', WHITE]] as const) {
    const info = await tinted(m, box, colour).png({ compressionLevel: 9, palette: true, quality: 90 }).toFile(path.join(PUBLIC, 'brand', `${name}.png`));
    console.log(`brand/${name}.png  ${info.width}×${info.height}  ${(info.size / 1024).toFixed(1)} KB`);
  }

  // "sassy" sits above the "CHIC ———•" line; take the top 70% of the logo for the word.
  const word = bounds(m, { left: logo.left, top: logo.top, width: logo.width, height: Math.round(logo.height * 0.7) });
  const letter = firstLetter(m, word);

  const sizes = [16, 32, 48, 180, 192, 512];
  const pngs = new Map<number, Buffer>();
  for (const s of sizes) pngs.set(s, await icon(m, letter, s));
  await writeFile(path.join(PUBLIC, 'favicon.ico'), ico([16, 32, 48].map((size) => ({ size, png: pngs.get(size)! }))));
  await writeFile(path.join(PUBLIC, 'favicon-32.png'), pngs.get(32)!);
  await writeFile(path.join(PUBLIC, 'apple-touch-icon.png'), pngs.get(180)!);
  await writeFile(path.join(PUBLIC, 'icon-192.png'), pngs.get(192)!);
  await writeFile(path.join(PUBLIC, 'icon-512.png'), pngs.get(512)!);
  console.log('favicon.ico (16/32/48), favicon-32.png, apple-touch-icon.png, icon-192.png, icon-512.png');
  console.log(`logo aspect ${(box.width / box.height).toFixed(3)} (width ÷ height)`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
