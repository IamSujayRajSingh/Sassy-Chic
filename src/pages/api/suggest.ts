import type { APIRoute } from 'astro';
import { catalogue } from '../../lib/catalogue/source';

/** Search suggestions: product names, SKUs, categories and collections (prefix-token search). */
export const GET: APIRoute = async ({ url }) => {
  const q = (url.searchParams.get('q') ?? '').trim().slice(0, 60);
  if (q.length < 2) return Response.json({ suggestions: [] });
  try {
    const suggestions = await catalogue().suggest(q);
    return new Response(JSON.stringify({ suggestions }), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=60' } });
  } catch {
    return Response.json({ suggestions: [] }, { status: 503 });
  }
};
