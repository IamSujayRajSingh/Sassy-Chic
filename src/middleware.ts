import { defineMiddleware } from 'astro:middleware';
import { env } from './lib/env';
import { isPrivatePath } from './lib/cache-policy';
import { LEGACY_PAGE_REDIRECTS } from '@shared/policy';

export { isPrivatePath };

function functionsOrigins(): string[] {
  const region = env.functionsRegion;
  const project = env.firebase.projectId;
  const list = [`https://${region}-${project}.cloudfunctions.net`, 'https://*.run.app'];
  if (env.catalogueApi) {
    try {
      list.push(new URL(env.catalogueApi).origin);
    } catch {
      /* ignore */
    }
  }
  return list;
}

export function contentSecurityPolicy(): string {
  const dev = env.emulators || import.meta.env.DEV;
  const local = dev ? ' http://127.0.0.1:* http://localhost:* ws://localhost:* ws://127.0.0.1:*' : '';
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    // Astro island bootstrap is inline; third-party scripts load only after consent.
    `script-src 'self' 'unsafe-inline' https://checkout.razorpay.com https://www.googletagmanager.com https://connect.facebook.net https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/ https://apis.google.com${local}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: https://firebasestorage.googleapis.com https://storage.googleapis.com https://www.google-analytics.com https://www.googletagmanager.com https://www.facebook.com${local}`,
    `media-src 'self' https://firebasestorage.googleapis.com https://storage.googleapis.com${local}`,
    "font-src 'self' data:",
    `connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://firebaseinstallations.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://content-firebaseappcheck.googleapis.com https://api.razorpay.com https://lumberjack.razorpay.com https://www.google-analytics.com https://*.google-analytics.com https://www.googletagmanager.com https://connect.facebook.net https://www.facebook.com ${functionsOrigins().join(' ')}${local}`,
    `frame-src https://www.youtube-nocookie.com https://api.razorpay.com https://checkout.razorpay.com https://www.google.com/recaptcha/ https://recaptcha.google.com https://${env.firebase.authDomain || 'localhost'} https://www.googletagmanager.com`,
    ...(dev ? [] : ['upgrade-insecure-requests']),
  ].join('; ');
}

export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname } = context.url;

  // Canonical host & trailing slash normalisation for public pages.
  if (pathname.length > 1 && pathname.endsWith('/') && !pathname.startsWith('/api/')) {
    return context.redirect(pathname.replace(/\/+$/, '') + context.url.search, 301);
  }

  // Earlier About/policy URLs (previous site versions and the client's HTML files) → canonical /pages/… routes.
  const moved = LEGACY_PAGE_REDIRECTS[pathname];
  if (moved) return context.redirect(moved, 301);

  const response = await next();
  const headers = response.headers;
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(self "https://checkout.razorpay.com" "https://api.razorpay.com")');
  headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  if (!import.meta.env.DEV) headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  const type = headers.get('content-type') ?? '';
  if (type.includes('text/html')) headers.set('Content-Security-Policy', contentSecurityPolicy());

  if (isPrivatePath(pathname)) {
    headers.set('Cache-Control', 'private, no-store');
    headers.set('X-Robots-Tag', 'noindex, nofollow');
  } else if (env.noindex || env.dataMode === 'preview') {
    headers.set('X-Robots-Tag', 'noindex, nofollow');
    if (!headers.has('Cache-Control')) headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
  } else if (!headers.has('Cache-Control') && response.status === 200 && type.includes('text/html')) {
    // Short shared-cache lifetime for public catalogue pages; see docs/architecture.md#caching
    headers.set('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=600');
  }
  return response;
});
