import type { APIRoute } from 'astro';
import { catalogue } from '../../lib/catalogue/source';

/** Public size chart by id (Quick View). Admin-managed, non-personal data — safe to cache. */
export const GET: APIRoute = async ({ url }) => {
  const id = url.searchParams.get('id') ?? '';
  if (!/^[a-z0-9-]{1,40}$/.test(id)) return Response.json({ guide: null }, { status: 404 });
  try {
    const guide = await catalogue().sizeGuide(id);
    return new Response(JSON.stringify({ guide }), { status: guide ? 200 : 404, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': guide ? 'public, max-age=300' : 'no-store' } });
  } catch {
    return Response.json({ guide: null }, { status: 503 });
  }
};
