import { useMemo, useState } from 'react';
import { discountPercent } from '@shared/money';
import { defaultColour, galleryFor, variantsForColour } from '@shared/merchandising';
import type { MediaItem, PublicProduct, PublicVariant } from '@shared/types';
import { addToCart } from '../../stores/cart';
import { track } from '../../lib/analytics';

/**
 * Colour/size selection shared by the product page and Quick View: one source for the selected
 * variant, its price, availability and colour-specific photography. Prices always come from the
 * variant (the server re-prices at checkout).
 */
export function useVariantSelection(p: PublicProduct, initialVariantId?: string) {
  const initial = p.variants.find((v) => v.id === initialVariantId);
  const [colour, setColourState] = useState(initial?.colour ?? defaultColour(p));
  const [size, setSize] = useState<string | null>(initial?.size ?? null);
  const colourVariants = useMemo(() => variantsForColour(p, colour), [p, colour]);
  const variant: PublicVariant | null = colourVariants.find((v) => v.size === size) ?? null;
  const price = variant?.sellingPricePaise ?? colourVariants[0]?.sellingPricePaise ?? p.sellingPricePaise;
  const mrp = variant?.mrpPaise ?? colourVariants[0]?.mrpPaise ?? p.mrpPaise;
  const media: MediaItem[] = useMemo(() => galleryFor(p, colour), [p, colour]);
  const soldOut = colourVariants.length === 0 || colourVariants.every((v) => v.availability === 'out_of_stock');
  const setColour = (c: string) => {
    setColourState(c);
    // Keep the size if it exists (and is available) in the new colour; otherwise ask again.
    const keep = p.variants.find((v) => v.colour === c && v.size === size && v.availability !== 'out_of_stock');
    if (!keep) setSize(null);
  };
  return { colour, setColour, size, setSize, colourVariants, variant, price, mrp, off: discountPercent(price, mrp), media, soldOut };
}

export function availabilityText(v: PublicVariant | null, soldOut: boolean, colour: string): { text: string; tone: 'ok' | 'low' | 'out' } | null {
  if (soldOut) return { text: `Sold out in ${colour}`, tone: 'out' };
  if (!v) return null;
  if (v.availability === 'out_of_stock') return { text: `Size ${v.size} is sold out`, tone: 'out' };
  if (v.availability === 'low_stock') return { text: `Only a few left in ${v.size}`, tone: 'low' };
  return { text: 'In stock', tone: 'ok' };
}

/** Adds the selected variant to the existing bag (same cart store as everywhere else). */
export function addVariant(p: PublicProduct, v: PublicVariant, media: MediaItem[]): boolean {
  if (v.availability === 'out_of_stock') return false;
  addToCart({ productId: p.id, variantId: v.id, slug: p.slug, name: p.name, image: (v.media[0] ?? media[0])?.url ?? '', colour: v.colour, size: v.size, pricePaise: v.sellingPricePaise, mrpPaise: v.mrpPaise });
  track('AddToCart', { items: [{ id: p.id, variantId: v.id, pricePaise: v.sellingPricePaise, quantity: 1 }] });
  return true;
}
