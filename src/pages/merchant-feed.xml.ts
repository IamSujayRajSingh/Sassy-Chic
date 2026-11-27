import type { APIRoute } from 'astro';
import { paiseToRupeesString } from '@shared/money';
import { catalogue } from '../lib/catalogue/source';
import { allPublishedProducts, xmlEscape } from '../lib/discovery';
import { env } from '../lib/env';

/**
 * Google Merchant Center product feed (RSS 2.0 + g: namespace). One item per variant (SKU),
 * grouped by item_group_id. Only published products with live price and availability.
 */
export const GET: APIRoute = async () => {
  try {
    const [content, products] = await Promise.all([catalogue().content(), allPublishedProducts()]);
    const categoryName = new Map(content.categories.map((c) => [c.id, c.name]));
    const abs = (u: string) => (u.startsWith('http') ? u : env.siteUrl + u);
    const items = products.flatMap((p) =>
      p.variants.map((v) => {
        const image = (v.media[0] ?? p.media.find((m) => m.colour === v.colour) ?? p.media[0])?.url;
        const fields: Record<string, string> = {
          'g:id': v.sku,
          'g:item_group_id': p.id,
          'g:title': `${p.name} – ${v.colour} – ${v.size}`,
          'g:description': p.description,
          'g:link': `${env.siteUrl}/products/${p.slug}?variant=${encodeURIComponent(v.id)}`,
          ...(image ? { 'g:image_link': abs(image) } : {}),
          ...Object.fromEntries(p.media.slice(1, 6).map((m, i) => [`g:additional_image_link#${i}`, abs(m.url)])),
          'g:availability': v.availability === 'out_of_stock' ? 'out_of_stock' : 'in_stock',
          'g:price': `${paiseToRupeesString(v.mrpPaise)} INR`,
          ...(v.sellingPricePaise < v.mrpPaise ? { 'g:sale_price': `${paiseToRupeesString(v.sellingPricePaise)} INR` } : {}),
          'g:condition': 'new',
          'g:brand': p.brand,
          'g:color': v.colour,
          'g:size': v.size,
          'g:gender': 'female',
          'g:age_group': 'adult',
          'g:google_product_category': 'Apparel & Accessories > Clothing',
          'g:product_type': categoryName.get(p.categoryId) ?? 'Clothing',
          'g:identifier_exists': 'no',
        };
        return `<item>${Object.entries(fields).map(([k, val]) => { const tag = k.split('#')[0]; return `<${tag}>${xmlEscape(val)}</${tag}>`; }).join('')}</item>`;
      }),
    );
    const body = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>Sassy Chic</title><link>${xmlEscape(env.siteUrl)}</link><description>Sassy Chic product feed</description>\n${items.join('\n')}\n</channel></rss>\n`;
    return new Response(body, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=600' } });
  } catch {
    return new Response('Temporarily unavailable', { status: 503, headers: { 'retry-after': '300' } });
  }
};
