/** Paths that must never be cached in shared caches or indexed (account, checkout, admin, APIs…). */
const PRIVATE_PREFIXES = ['/account', '/cart', '/checkout', '/wishlist', '/track-order', '/order-confirmation', '/admin', '/search', '/unsubscribe', '/api/'];

export function isPrivatePath(pathname: string): boolean {
  return PRIVATE_PREFIXES.some((p) => (p.endsWith('/') ? pathname.startsWith(p) : pathname === p || pathname.startsWith(`${p}/`)));
}
