/**
 * The Firebase project is shared with the existing iOS/Android shopping apps, which use unprefixed collection
 * names (products, orders, users, category, banner, …). Every website collection is stored under this prefix so
 * the two systems never read, write or trigger on each other's documents.
 */
export const SITE_PREFIX = 'site_';

/** Maps a logical collection path ("orders", "users/uid/addresses") to its stored path ("site_orders", …). */
export function sitePath(path: string): string {
  return path.startsWith(SITE_PREFIX) ? path : `${SITE_PREFIX}${path}`;
}
