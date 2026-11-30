import { onRequest } from 'firebase-functions/v2/https';
import * as catalogue from '../../../shared/services/catalogue';
import { context, REGION } from '../lib/runtime';

const SAFE = /^[a-z0-9][a-z0-9-]{0,79}$/;

/**
 * Public, read-only catalogue endpoint used by the Cloudflare SSR worker (and nothing else needs it).
 * Returns only the public projections (no stock counts, costs, customer or order data).
 * Responses are cacheable at the edge; product edits re-project immediately and appear within the TTL.
 */
export const catalogueApi = onRequest({ region: REGION, memory: '512MiB', maxInstances: 30, minInstances: 0, cors: false }, async (req, res) => {
  if (req.method !== 'GET') {
    res.status(405).set('allow', 'GET').send('Method not allowed');
    return;
  }
  const ctx = context();
  const q = new URLSearchParams(req.url.split('?')[1] ?? '');
  const resource = q.get('resource') ?? '';
  const send = (status: number, body: unknown, maxAge = 60) => {
    res.status(status).set({
      'content-type': 'application/json; charset=utf-8',
      'cache-control': status === 200 ? `public, max-age=${Math.min(maxAge, 60)}, s-maxage=${maxAge}, stale-while-revalidate=300` : 'no-store',
      'x-content-type-options': 'nosniff',
    }).send(JSON.stringify(body));
  };
  try {
    switch (resource) {
      case 'content':
        return send(200, await catalogue.siteContent(ctx), 60);
      case 'product': {
        const slug = q.get('slug') ?? '';
        if (!SAFE.test(slug)) return send(404, { error: 'not_found' });
        const product = await catalogue.productBySlug(ctx, slug);
        return product ? send(200, { product }, 60) : send(404, { error: 'not_found' });
      }
      case 'list': {
        const scopeCategory = q.get('scopeCategory') ?? undefined;
        const scopeCollection = q.get('scopeCollection') ?? undefined;
        if ((scopeCategory && !SAFE.test(scopeCategory)) || (scopeCollection && !SAFE.test(scopeCollection))) return send(400, { error: 'bad_scope' });
        return send(200, await catalogue.listProducts(ctx, { scopeCategory, scopeCollection, params: q }), 30);
      }
      case 'rail': {
        const id = q.get('collection') ?? 'all';
        if (!SAFE.test(id)) return send(400, { error: 'bad_collection' });
        return send(200, { products: await catalogue.rail(ctx, id, Number(q.get('limit') ?? 8)) }, 60);
      }
      case 'batch': {
        const ids = (q.get('ids') ?? '').split(',').filter((s) => SAFE.test(s)).slice(0, 30);
        return send(200, { products: await catalogue.byIds(ctx, ids) }, 15);
      }
      case 'related': {
        const id = q.get('id') ?? '';
        if (!SAFE.test(id)) return send(400, { error: 'bad_id' });
        return send(200, { products: await catalogue.related(ctx, id, Math.min(Number(q.get('limit') ?? 8), 12)) }, 300);
      }
      case 'suggest':
        return send(200, { suggestions: await catalogue.suggest(ctx, (q.get('q') ?? '').slice(0, 60)) }, 120);
      case 'discover': {
        const cursor = q.get('cursor');
        return send(200, await catalogue.discover(ctx, cursor && SAFE.test(cursor) ? cursor : null), 300);
      }
      case 'page': {
        const slug = q.get('slug') ?? '';
        const page = SAFE.test(slug) ? await catalogue.page(ctx, slug) : null;
        return page ? send(200, { page }, 300) : send(404, { error: 'not_found' });
      }
      case 'sizeGuide': {
        const id = q.get('id') ?? '';
        const guide = SAFE.test(id) ? await catalogue.sizeGuide(ctx, id) : null;
        return guide ? send(200, { guide }, 300) : send(404, { error: 'not_found' });
      }
      case 'reviews': {
        const productId = q.get('productId');
        return send(200, { reviews: await catalogue.approvedReviews(ctx, productId && SAFE.test(productId) ? productId : null, Number(q.get('limit') ?? 10)) }, 300);
      }
      case 'videos':
        return send(200, { videos: await catalogue.publishedVideos(ctx, Number(q.get('limit') ?? 12)) }, 120);
      case 'blogs': {
        const category = (q.get('category') ?? '').slice(0, 40) || null;
        return send(200, { posts: await catalogue.publishedPosts(ctx, category, Number(q.get('limit') ?? 24)), categories: await catalogue.blogCategories(ctx) }, 120);
      }
      case 'blog': {
        const slug = q.get('slug') ?? '';
        const post = SAFE.test(slug) ? await catalogue.publishedPost(ctx, slug) : null;
        return post ? send(200, { post }, 120) : send(404, { error: 'not_found' });
      }
      default:
        return send(404, { error: 'unknown_resource' });
    }
  } catch (e) {
    console.error('catalogue_error', { resource, message: (e as Error).message?.slice(0, 200) });
    return send(503, { error: 'unavailable' });
  }
});
