import type { ClientConfig } from '../env';
import type { Api } from './types';

let config: ClientConfig | null = null;
let apiPromise: Promise<Api> | null = null;

/** Reads the client config embedded by BaseLayout (public values only). */
export function getClientConfig(): ClientConfig {
  if (config) return config;
  if (typeof document === 'undefined') throw new Error('Client config is only available in the browser');
  const el = document.getElementById('sc-config');
  config = JSON.parse(el?.textContent || '{}') as ClientConfig;
  return config;
}

/**
 * Lazily loads the backend adapter. The preview adapter (in-browser demo database) and the Firebase
 * adapter are separate chunks, so production pages never download demo code.
 */
export function getApi(): Promise<Api> {
  if (!apiPromise) {
    const cfg = getClientConfig();
    apiPromise = cfg.dataMode === 'preview'
      ? import('./preview-backend').then((m) => m.createPreviewApi())
      : import('./firebase-backend').then((m) => m.createFirebaseApi(cfg));
  }
  return apiPromise;
}

export { ApiError } from './types';
export type { Api, Session } from './types';
