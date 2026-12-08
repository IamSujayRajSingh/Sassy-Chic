import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { defineBoolean, defineSecret, defineString } from 'firebase-functions/params';
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';
import { isAdminRole } from '../../../shared/roles';
import { ANONYMOUS, ServiceError, webSha256, type Actor, type PaymentProvider, type ServiceContext, type ShippingProvider } from '../../../shared/services/context';
import { DemoPaymentProvider, ManualShippingProvider } from '../../../shared/services/providers';
import { FirestoreDb } from './firestore-db';
import { sitePath } from './collections';
import { RazorpayProvider, UnconfiguredPayments } from '../payments/razorpay';
import { ShiprocketProvider, type ShiprocketConfig } from '../shipping/shiprocket';

if (!getApps().length) initializeApp();
export const firestore = getFirestore();
firestore.settings({ ignoreUndefinedProperties: true });
export const db = new FirestoreDb(firestore);

export const REGION = 'asia-south1';
export const isEmulator = process.env.FUNCTIONS_EMULATOR === 'true';

/* ---- Non-secret parameters (set per environment in functions/.env.<project>) ---- */
export const RAZORPAY_KEY_ID = defineString('RAZORPAY_KEY_ID', { default: '' });
export const ENFORCE_APP_CHECK = defineBoolean('ENFORCE_APP_CHECK', { default: true });
export const ALLOWED_ORIGINS = defineString('ALLOWED_ORIGINS', { default: 'https://www.sassychic.co.in' });
export const SITE_URL = defineString('SITE_URL', { default: 'https://www.sassychic.co.in' });
export const EMAIL_PROVIDER = defineString('EMAIL_PROVIDER', { default: 'none' }); // resend | sendgrid | none
export const EMAIL_FROM = defineString('EMAIL_FROM', { default: '' });
export const META_PIXEL_ID = defineString('META_PIXEL_ID', { default: '' });
export const WHATSAPP_TEMPLATE_LANG = defineString('WHATSAPP_TEMPLATE_LANG', { default: 'en' });

/* ---- Secrets (Firebase secret manager). Set unused ones to the literal value "disabled". ---- */
export const RAZORPAY_KEY_SECRET = defineSecret('RAZORPAY_KEY_SECRET');
export const RAZORPAY_WEBHOOK_SECRET = defineSecret('RAZORPAY_WEBHOOK_SECRET');
export const SHIPROCKET_CREDENTIALS = defineSecret('SHIPROCKET_CREDENTIALS');
export const SHIPPING_WEBHOOK_SECRET = defineSecret('SHIPPING_WEBHOOK_SECRET');
export const WHATSAPP_ACCESS_TOKEN = defineSecret('WHATSAPP_ACCESS_TOKEN');
export const WHATSAPP_PHONE_NUMBER_ID = defineSecret('WHATSAPP_PHONE_NUMBER_ID');
export const EMAIL_PROVIDER_API_KEY = defineSecret('EMAIL_PROVIDER_API_KEY');
export const META_CAPI_ACCESS_TOKEN = defineSecret('META_CAPI_ACCESS_TOKEN');

export const PAYMENT_SECRETS = [RAZORPAY_KEY_SECRET];
export const SHIPPING_SECRETS = [SHIPROCKET_CREDENTIALS];

export function configured(value: string | undefined): value is string {
  return !!value && value !== 'disabled' && !value.startsWith('REPLACE');
}

let paymentProvider: PaymentProvider | null = null;
function payments(): PaymentProvider {
  if (paymentProvider) return paymentProvider;
  const keyId = RAZORPAY_KEY_ID.value();
  let secret = '';
  try {
    secret = RAZORPAY_KEY_SECRET.value();
  } catch {
    /* not bound to this function */
  }
  if (configured(keyId) && configured(secret)) paymentProvider = new RazorpayProvider(keyId, secret);
  // The demo provider exists ONLY inside the local Emulator Suite. It can never run in a deployed project.
  else if (isEmulator) paymentProvider = new DemoPaymentProvider();
  else paymentProvider = new UnconfiguredPayments();
  return paymentProvider;
}

let shippingProvider: ShippingProvider | null = null;
function shipping(): ShippingProvider {
  if (shippingProvider) return shippingProvider;
  let raw = '';
  try {
    raw = SHIPROCKET_CREDENTIALS.value();
  } catch {
    /* not bound */
  }
  if (configured(raw)) {
    try {
      shippingProvider = new ShiprocketProvider(JSON.parse(raw) as ShiprocketConfig);
    } catch {
      console.error('shiprocket_config_invalid');
      shippingProvider = new ManualShippingProvider();
    }
  } else shippingProvider = new ManualShippingProvider();
  return shippingProvider;
}

export function context(): ServiceContext {
  return {
    db,
    now: () => Date.now(),
    newId: () => crypto.randomUUID(),
    sha256: webSha256,
    payments: payments(),
    shipping: shipping(),
    devData: isEmulator,
    async setRoleClaim(uid, role) {
      const user = await getAuth().getUser(uid);
      const claims = { ...(user.customClaims ?? {}) };
      if (role) claims.storeRole = role;
      else delete claims.storeRole;
      await getAuth().setCustomUserClaims(uid, claims);
      await getAuth().revokeRefreshTokens(uid); // force fresh tokens so the new role applies everywhere
    },
    async findUserByEmail(email) {
      try {
        const u = await getAuth().getUserByEmail(email);
        return { uid: u.uid, emailVerified: u.emailVerified };
      } catch {
        return null;
      }
    },
  };
}

/** Admin roles are honoured only for verified-email accounts with the server-set `storeRole` claim. */
export function actorFrom(request: Pick<CallableRequest, 'auth' | 'rawRequest'>): Actor {
  const t = request.auth?.token;
  if (!request.auth || !t) return { ...ANONYMOUS };
  const role = t.email_verified && isAdminRole(t.storeRole) ? t.storeRole : null;
  return { uid: request.auth.uid, email: t.email ?? null, emailVerified: !!t.email_verified, phone: t.phone_number ?? null, role };
}

const ERROR_MAP: Record<ServiceError['code'], ConstructorParameters<typeof HttpsError>[0]> = {
  'invalid-argument': 'invalid-argument', 'not-found': 'not-found', 'permission-denied': 'permission-denied', unauthenticated: 'unauthenticated',
  'failed-precondition': 'failed-precondition', 'already-exists': 'already-exists', 'resource-exhausted': 'resource-exhausted', aborted: 'aborted',
  unavailable: 'unavailable', internal: 'internal',
};

export function toHttpsError(e: unknown): HttpsError {
  if (e instanceof HttpsError) return e;
  if (e instanceof ServiceError) return new HttpsError(ERROR_MAP[e.code], e.message, e.details);
  if (e && typeof e === 'object' && 'issues' in e) return new HttpsError('invalid-argument', 'Invalid request.');
  // Safe error message: internals are logged without request data and never returned.
  console.error('unhandled_error', { name: (e as Error)?.name, message: (e as Error)?.message?.slice(0, 200) });
  return new HttpsError('internal', 'Something went wrong. Please try again.');
}

/** Fixed-window rate limit keyed by uid or hashed IP. */
async function rateLimit(op: string, key: string, perMinute: number) {
  const windowId = Math.floor(Date.now() / 60_000);
  const ref = firestore.collection(sitePath('rateLimits')).doc(`${op}_${key}_${windowId}`);
  const count = await firestore.runTransaction(async (t) => {
    const s = await t.get(ref);
    const n = ((s.data()?.count as number | undefined) ?? 0) + 1;
    t.set(ref, { count: n, expiresAt: new Date((windowId + 2) * 60_000) }, { merge: true });
    return n;
  });
  if (count > perMinute) throw new HttpsError('resource-exhausted', 'Too many requests. Please wait a minute and try again.');
}

export interface CallableConfig {
  name: string;
  perMinute: number;
  secrets?: ReturnType<typeof defineSecret>[];
  timeoutSeconds?: number;
  minInstances?: number;
}

/**
 * Hardened callable: App Check (configurable per environment), authentication context, rate limiting,
 * input validation inside the service, safe error mapping, and no PII in logs.
 */
export function callable<T>(cfg: CallableConfig, handler: (ctx: ServiceContext, actor: Actor, data: unknown, req: CallableRequest) => Promise<T>) {
  return onCall(
    {
      region: REGION,
      enforceAppCheck: isEmulator ? false : ENFORCE_APP_CHECK,
      secrets: cfg.secrets ?? [],
      timeoutSeconds: cfg.timeoutSeconds ?? 30,
      memory: '256MiB',
      maxInstances: 20,
      ...(cfg.minInstances ? { minInstances: cfg.minInstances } : {}),
      // Read from the environment at load time (functions/.env.<project>); defaults to the production origin.
      cors: isEmulator ? true : (process.env.ALLOWED_ORIGINS ?? 'https://www.sassychic.co.in').split(',').map((s) => s.trim()),
    },
    async (request) => {
      const actor = actorFrom(request);
      // Callables are reached directly (not via Cloudflare), so the Google front end's client IP is used.
      const ip = request.rawRequest.ip ?? 'unknown';
      const key = actor.uid ?? (await webSha256(String(ip))).slice(0, 24);
      try {
        await rateLimit(cfg.name, key, cfg.perMinute);
        return await handler(context(), actor, request.data, request);
      } catch (e) {
        throw toHttpsError(e);
      }
    },
  );
}
