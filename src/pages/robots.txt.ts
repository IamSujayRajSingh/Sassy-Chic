import type { APIRoute } from 'astro';
import { env, isPreview } from '../lib/env';

export const GET: APIRoute = () => {
  const blockAll = env.noindex || isPreview;
  const body = blockAll
    ? 'User-agent: *\nDisallow: /\n'
    : [
        'User-agent: *',
        'Disallow: /admin',
        'Disallow: /account',
        'Disallow: /cart',
        'Disallow: /checkout',
        'Disallow: /wishlist',
        'Disallow: /order-confirmation',
        'Disallow: /track-order',
        'Disallow: /search',
        'Disallow: /api/',
        'Disallow: /*?*sort=',
        '',
        `Sitemap: ${env.siteUrl}/sitemap.xml`,
        '',
      ].join('\n');
  return new Response(body, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
};
