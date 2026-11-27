// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import cloudflare from '@astrojs/cloudflare';
import node from '@astrojs/node';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

/**
 * Deployment target:
 *   DEPLOY_TARGET=cloudflare (default) → Cloudflare Workers (see docs/cloudflare-deployment.md)
 *   DEPLOY_TARGET=firebase             → Node server for Firebase App Hosting / Cloud Run (see docs/firebase-app-hosting.md)
 */
const target = process.env.DEPLOY_TARGET === 'firebase' ? 'firebase' : 'cloudflare';

export default defineConfig({
  site: process.env.PUBLIC_SITE_URL || 'https://www.sassychic.co.in',
  output: 'server',
  trailingSlash: 'never',
  // Sessions are not used (cart/auth state lives in the browser + Firebase), so no KV namespace is provisioned.
  session: false,
  adapter:
    target === 'firebase'
      ? node({ mode: 'standalone' })
      : cloudflare({
          // Product media is served from Firebase Storage / static assets as pre-optimised WebP.
          imageService: 'passthrough',
        }),
  integrations: [react()],
  build: { inlineStylesheets: 'auto' },
  prefetch: { prefetchAll: false, defaultStrategy: 'hover' },
  vite: {
    plugins: [tailwindcss()],
    resolve: {
      alias: {
        '@shared': fileURLToPath(new URL('./shared', import.meta.url)),
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
  },
});
