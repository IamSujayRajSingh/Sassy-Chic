/** Public, build-time configuration. Only PUBLIC_* values may be read here (they are inlined into bundles). */
const e = import.meta.env;
const bool = (v: unknown) => v === 'true' || v === true;

export type DataMode = 'preview' | 'firebase';

export const env = {
  siteUrl: String(e.PUBLIC_SITE_URL || 'http://localhost:4321').replace(/\/$/, ''),
  dataMode: (e.PUBLIC_DATA_MODE === 'firebase' ? 'firebase' : 'preview') as DataMode,
  emulators: bool(e.PUBLIC_FIREBASE_EMULATORS),
  noindex: bool(e.PUBLIC_NOINDEX),
  firebase: {
    apiKey: String(e.PUBLIC_FIREBASE_API_KEY || ''),
    authDomain: String(e.PUBLIC_FIREBASE_AUTH_DOMAIN || ''),
    projectId: String(e.PUBLIC_FIREBASE_PROJECT_ID || 'demo-sassy-chic'),
    storageBucket: String(e.PUBLIC_FIREBASE_STORAGE_BUCKET || ''),
    messagingSenderId: String(e.PUBLIC_FIREBASE_MESSAGING_SENDER_ID || ''),
    appId: String(e.PUBLIC_FIREBASE_APP_ID || ''),
  },
  functionsRegion: String(e.PUBLIC_FIREBASE_FUNCTIONS_REGION || 'asia-south1'),
  appCheckSiteKey: String(e.PUBLIC_FIREBASE_APP_CHECK_SITE_KEY || ''),
  catalogueApi: String(e.PUBLIC_CATALOGUE_API_URL || ''),
  auth: { google: bool(e.PUBLIC_AUTH_GOOGLE), phone: bool(e.PUBLIC_AUTH_PHONE) },
  razorpayKeyId: String(e.PUBLIC_RAZORPAY_KEY_ID || ''),
  analytics: {
    ga: String(e.PUBLIC_GA_MEASUREMENT_ID || ''),
    gtm: String(e.PUBLIC_GTM_ID || ''),
    pixel: String(e.PUBLIC_META_PIXEL_ID || ''),
  },
};

export const isPreview = env.dataMode === 'preview';
/** Razorpay test keys or preview mode → show a visible test-mode banner at checkout. */
export const isTestMode = isPreview || env.emulators || env.razorpayKeyId.startsWith('rzp_test_');

/** Client-safe subset passed to React islands. */
export interface ClientConfig {
  dataMode: DataMode;
  emulators: boolean;
  firebase: typeof env.firebase;
  functionsRegion: string;
  appCheckSiteKey: string;
  auth: typeof env.auth;
  razorpayKeyId: string;
  testMode: boolean;
  analytics: typeof env.analytics;
}

export function clientConfig(): ClientConfig {
  return {
    dataMode: env.dataMode,
    emulators: env.emulators,
    firebase: env.firebase,
    functionsRegion: env.functionsRegion,
    appCheckSiteKey: env.appCheckSiteKey,
    auth: env.auth,
    razorpayKeyId: env.razorpayKeyId,
    testMode: isTestMode,
    analytics: env.analytics,
  };
}
