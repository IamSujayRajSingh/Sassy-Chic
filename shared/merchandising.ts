import { sizeRank } from './catalogue';
import type { GridBanner, MediaItem, PublicProduct, PublicVariant } from './types';

/* ------------------------------------------------------------------------------------------------
 * Revision 3 — product listing layout, card media, colour comparison and recommendations.
 * Pure functions shared by server rendering, islands and tests.
 * ---------------------------------------------------------------------------------------------- */

export type GridRow<P> =
  | { kind: 'products'; products: { product: P; index: number }[] }
  | { kind: 'editorial'; tile: GridBanner; side: 'left' | 'right'; products: { product: P; index: number }[] };

/**
 * Editorial listing pattern (client reference, pages 4–5), repeating every four rows:
 *   row 1: 4 products · row 2: 2 products + tile (right) · row 3: tile (left) + 2 products · row 4: 4 products.
 * A tile is used only when at least two products remain for its row (never leaves gaps), and only at or after
 * its `position` (global product index, so tiles can be placed on later pages). Tiles never count as products.
 * Without tiles every row is a regular four-product row.
 */
export function editorialRows<P>(products: P[], tiles: GridBanner[], offset = 0): GridRow<P>[] {
  const queue = [...tiles].filter((t) => t.image?.url).sort((a, b) => a.position - b.position);
  const rows: GridRow<P>[] = [];
  let i = 0;
  let row = 0;
  let alternate: 'right' | 'left' = 'right';
  while (i < products.length) {
    const slot = row % 4 === 1 || row % 4 === 2;
    const next = queue[0];
    if (slot && next && next.position <= offset + i && products.length - i >= 2) {
      queue.shift();
      const side: 'left' | 'right' = next.side ?? alternate;
      alternate = side === 'right' ? 'left' : 'right';
      rows.push({ kind: 'editorial', tile: next, side, products: [0, 1].map((k) => ({ product: products[i + k] as P, index: i + k })) });
      i += 2;
    } else {
      const take = products.slice(i, i + 4).map((product, k) => ({ product, index: i + k }));
      rows.push({ kind: 'products', products: take });
      i += take.length;
    }
    row++;
  }
  return rows;
}

/** Primary and hover images for a product card. The hover image is the one flagged `hover`, else the second. */
export function cardImages(media: MediaItem[]): { primary: MediaItem | null; hover: MediaItem | null } {
  const primary = media[0] ?? null;
  const flagged = media.find((m, i) => i > 0 && m.hover);
  return { primary, hover: flagged ?? media[1] ?? null };
}

/** Gallery for a colour: variant photography first, then images tagged for the colour, then general images. */
export function galleryFor(product: Pick<PublicProduct, 'media' | 'variants'>, colour: string): MediaItem[] {
  const vMedia = product.variants.filter((v) => v.colour === colour).flatMap((v) => v.media);
  const tagged = product.media.filter((m) => m.colour === colour);
  const general = product.media.filter((m) => !m.colour);
  const list = [...vMedia, ...tagged, ...general];
  return list.filter((m, i) => list.findIndex((x) => x.url === m.url) === i);
}

export interface ColourOption {
  name: string;
  hex: string;
  /** First colour-specific photograph (actual uploaded variant photography only — never recoloured). */
  image: MediaItem | null;
  available: boolean;
  lowStock: boolean;
  fromPricePaise: number;
}

/** Colour options with their own photography, for "Compare colours". */
export function colourOptions(product: Pick<PublicProduct, 'colours' | 'variants' | 'media'>): ColourOption[] {
  return product.colours.map((c) => {
    const vs = product.variants.filter((v) => v.colour === c.name);
    const image = vs.flatMap((v) => v.media)[0] ?? product.media.find((m) => m.colour === c.name) ?? null;
    return {
      name: c.name,
      hex: c.hex,
      image,
      available: vs.some((v) => v.availability !== 'out_of_stock'),
      lowStock: vs.some((v) => v.availability === 'low_stock'),
      fromPricePaise: vs.length ? Math.min(...vs.map((v) => v.sellingPricePaise)) : 0,
    };
  });
}

/** Compare colours is offered only when at least two colours have their own photography. */
export function canCompareColours(product: Pick<PublicProduct, 'colours' | 'variants' | 'media'>): boolean {
  return colourOptions(product).filter((o) => o.image).length >= 2;
}

/** Variants of one colour, smallest size first. */
export function variantsForColour(product: Pick<PublicProduct, 'variants'>, colour: string): PublicVariant[] {
  return product.variants.filter((v) => v.colour === colour).sort((a, b) => sizeRank(a.size) - sizeRank(b.size));
}

/** Default colour: the first one with stock, else the first listed. */
export function defaultColour(product: Pick<PublicProduct, 'colours' | 'variants'>): string {
  return product.colours.find((c) => product.variants.some((v) => v.colour === c.name && v.availability !== 'out_of_stock'))?.name ?? product.colours[0]?.name ?? '';
}

/**
 * "You may also like": administrator picks first (in their order), then the same category, then shared
 * collections, then complementary styles (another category for the same occasion). Excludes the product
 * itself and anything not in the public catalogue (unpublished/deleted products are absent from candidates).
 */
export function rankRelated(product: PublicProduct, candidates: PublicProduct[], limit: number): PublicProduct[] {
  const pool = new Map(candidates.filter((c) => c.id !== product.id).map((c) => [c.id, c]));
  const picked: PublicProduct[] = [];
  for (const id of product.relatedProductIds ?? []) {
    const p = pool.get(id);
    if (p) {
      picked.push(p);
      pool.delete(id);
    }
  }
  const sharedCollections = (p: PublicProduct) => p.collectionIds.filter((c) => product.collectionIds.includes(c) && !product.occasions.includes(c)).length;
  const sharedOccasions = (p: PublicProduct) => p.occasions.filter((o) => product.occasions.includes(o)).length;
  const score = (p: PublicProduct) =>
    (p.categoryId === product.categoryId ? 100 : 0) + sharedCollections(p) * 10 + sharedOccasions(p) * (p.categoryId === product.categoryId ? 3 : 20) + (p.inStock ? 5 : 0);
  const rest = [...pool.values()].filter((p) => score(p) > 5).sort((a, b) => score(b) - score(a) || a.featuredRank - b.featuredRank);
  return [...picked, ...rest].slice(0, limit);
}
