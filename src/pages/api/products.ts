import type { APIRoute } from 'astro';
import { catalogue } from '../../lib/catalogue/source';

/** Public product projections by id (wishlist, recently viewed). Returns only approved public fields. */
export const GET: APIRoute = async ({ url }) => {
  const ids = (url.searchParams.get('ids') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^[a-z0-9][a-z0-9-]{0,79}$/.test(s))
    .slice(0, 30);
  try {
    const products = await catalogue().byIds(ids);
    return new Response(JSON.stringify({ products }), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=30' } });
  } catch {
    return new Response(JSON.stringify({ error: 'Catalogue unavailable' }), { status: 503, headers: { 'content-type': 'application/json' } });
  }
};
