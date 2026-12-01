import type { APIRoute } from 'astro';
import { catalogue } from '../lib/catalogue/source';
import { allPublishedProducts, xmlEscape } from '../lib/discovery';
import { env } from '../lib/env';

/** Dynamic sitemap: new products appear without a rebuild. Faceted URLs are excluded. */
export const GET: APIRoute = async () => {
  try {
    const [content, products, blog] = await Promise.all([catalogue().content(), allPublishedProducts(), catalogue().blogs(null).catch(() => ({ posts: [], categories: [] }))]);
    const urls: { loc: string; lastmod?: number }[] = [
      { loc: '/' },
      { loc: '/collections/all' },
      ...content.categories.map((c) => ({ loc: `/collections/${c.id}` })),
      ...content.collections.map((c) => ({ loc: `/collections/${c.id}` })),
      ...products.map((p) => ({ loc: `/products/${p.slug}`, lastmod: p.updatedAt })),
      ...blog.posts.map((p) => ({ loc: `/blogs/${p.slug}`, lastmod: p.updatedAt })),
      ...(blog.posts.length ? [{ loc: '/blogs' }] : []),
      ...['/about', '/contact', '/lookbook', '/size-guide', '/find-your-fit', '/careers', '/policies/shipping', '/policies/returns', '/policies/privacy', '/policies/terms'].map((loc) => ({ loc })),
    ];
    const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
      .map((u) => `  <url><loc>${xmlEscape(env.siteUrl + u.loc)}</loc>${u.lastmod ? `<lastmod>${new Date(u.lastmod).toISOString()}</lastmod>` : ''}</url>`)
      .join('\n')}\n</urlset>\n`;
    return new Response(body, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=300, s-maxage=900' } });
  } catch {
    return new Response('Temporarily unavailable', { status: 503, headers: { 'retry-after': '120' } });
  }
};
