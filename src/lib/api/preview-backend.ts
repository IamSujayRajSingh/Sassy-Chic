/**
 * DEVELOPMENT PREVIEW BACKEND — runs the real shared business services in the browser against a
 * localStorage database seeded with the sample catalogue. No network, no real payments, no emails.
 * Every screen that uses it shows a "Demo mode" notice. Production builds use firebase-backend.ts.
 */
import { ACCOUNT_OPS, ADMIN_OPS, STORE_OPS } from '@shared/services/api';
import { ANONYMOUS, ServiceError, webSha256, type Actor, type ServiceContext } from '@shared/services/context';
import { MemoryDb } from '@shared/services/memory-db';
import { DemoPaymentProvider, ManualShippingProvider } from '@shared/services/providers';
import { seedDevelopmentData } from '@shared/services/seed';
import type { AdminRole, MediaItem } from '@shared/types';
import { ApiError, type Api, type AuthApi, type Session } from './types';

const DB_KEY = 'sc_preview_db_v3'; // bumped for client revision 2 defaults
const SESSION_KEY = 'sc_preview_session_v1';
const USERS_KEY = 'sc_preview_users_v1';
const PAY_KEY = 'sc_preview_payments_v1';

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* quota exceeded — demo only */
  }
}

let session: Session | null = load<Session | null>(SESSION_KEY, null);
const listeners = new Set<(s: Session | null) => void>();
function setSession(s: Session | null) {
  session = s;
  save(SESSION_KEY, s);
  listeners.forEach((l) => l(s));
}

function actor(): Actor {
  if (!session) return ANONYMOUS;
  return { uid: session.uid, email: session.email, emailVerified: true, phone: session.phone, role: session.role };
}

function wrap(e: unknown): never {
  if (e instanceof ServiceError) throw new ApiError(e.code, e.message, e.details);
  if (e && typeof e === 'object' && 'issues' in e) throw new ApiError('invalid-argument', 'Please check the highlighted details.');
  throw new ApiError('internal', e instanceof Error ? e.message : 'Something went wrong');
}

export async function createPreviewApi(): Promise<Api> {
  const stored = load<Record<string, Record<string, Record<string, unknown>>> | null>(DB_KEY, null);
  const db = new MemoryDb(stored ?? {}, (store) => save(DB_KEY, store));
  const payments = new DemoPaymentProvider({ load: () => load(PAY_KEY, {}), save: (p) => save(PAY_KEY, p) });
  const ctx: ServiceContext = {
    db,
    now: () => Date.now(),
    newId: () => crypto.randomUUID(),
    sha256: webSha256,
    payments,
    shipping: new ManualShippingProvider(),
    devData: true,
    setRoleClaim: async (uid, role) => {
      const users = load<Record<string, { uid: string; role: AdminRole | null }>>(USERS_KEY, {});
      for (const u of Object.values(users)) if (u.uid === uid) u.role = role;
      save(USERS_KEY, users);
    },
    findUserByEmail: async (email) => {
      const u = load<Record<string, { uid: string }>>(USERS_KEY, {})[email];
      return u ? { uid: u.uid, emailVerified: true } : null;
    },
  };
  if (!stored) await seedDevelopmentData(ctx);

  const auth: AuthApi = {
    onChange(cb) {
      listeners.add(cb);
      queueMicrotask(() => cb(session));
      return () => listeners.delete(cb);
    },
    async signIn(email, password) {
      const users = load<Record<string, { uid: string; hash: string; name: string; role: AdminRole | null }>>(USERS_KEY, {});
      const u = users[email.trim().toLowerCase()];
      if (!u || u.hash !== (await webSha256(`demo:${password}`))) throw new ApiError('unauthenticated', 'Email or password is incorrect.');
      setSession({ uid: u.uid, email: email.trim().toLowerCase(), phone: null, name: u.name, emailVerified: true, role: u.role, provider: 'demo' });
    },
    async signUp(name, email, password) {
      const key = email.trim().toLowerCase();
      if (password.length < 8) throw new ApiError('invalid-argument', 'Use at least 8 characters.');
      const users = load<Record<string, { uid: string; hash: string; name: string; role: AdminRole | null }>>(USERS_KEY, {});
      if (users[key]) throw new ApiError('already-exists', 'An account with this email already exists.');
      users[key] = { uid: `demo-${crypto.randomUUID().slice(0, 8)}`, hash: await webSha256(`demo:${password}`), name, role: null };
      save(USERS_KEY, users);
      await auth.signIn(key, password);
    },
    async resetPassword() {
      /* demo: nothing is sent */
    },
    async signInWithGoogle() {
      throw new ApiError('unavailable', 'Google sign-in needs a Firebase project. It is disabled in the demo preview.');
    },
    async startPhoneSignIn() {
      throw new ApiError('unavailable', 'Phone OTP needs a Firebase project. It is disabled in the demo preview.');
    },
    async resendVerification() {},
    async signOut() {
      setSession(null);
    },
    async refresh() {},
    async demoAdmin(role) {
      const email = `demo-${role.replace(/_/g, '-')}@sassychic.test`;
      const users = load<Record<string, { uid: string; hash: string; name: string; role: AdminRole | null }>>(USERS_KEY, {});
      users[email] = { uid: `demo-admin-${role}`, hash: '', name: `Demo ${role}`, role };
      save(USERS_KEY, users);
      setSession({ uid: `demo-admin-${role}`, email, phone: null, name: `Demo ${role}`, emailVerified: true, role, provider: 'demo' });
    },
  };

  const call = async (map: Record<string, (c: ServiceContext, a: Actor, d: unknown) => Promise<unknown>>, op: string, data: unknown) => {
    const fn = map[op];
    if (!fn) throw new ApiError('not-found', `Unknown operation ${op}`);
    try {
      // Round-trip through JSON so the preview behaves like a network API.
      return JSON.parse(JSON.stringify(await fn(ctx, actor(), JSON.parse(JSON.stringify(data ?? {}))) ?? null));
    } catch (e) {
      return wrap(e);
    }
  };

  return {
    mode: 'preview',
    auth,
    store: ((op: string, data?: unknown) => call(STORE_OPS as never, op, data)) as Api['store'],
    account: ((op: string, data?: unknown) => call(ACCOUNT_OPS as never, op, data)) as Api['account'],
    admin: ((op: string, data?: unknown) => call(ADMIN_OPS as never, op, data)) as Api['admin'],
    async uploadMedia(file: File): Promise<MediaItem> {
      if (!/^image\/(jpeg|png|webp|avif)$/.test(file.type)) throw new ApiError('invalid-argument', file.type.startsWith('video/') ? 'Video uploads need the Firebase backend (Cloud Storage). In the demo preview, paste a video URL instead.' : 'Use a JPEG, PNG, WebP or AVIF image.');
      if (file.size > 1.5 * 1024 * 1024) throw new ApiError('invalid-argument', 'Demo preview stores images in your browser — use an image under 1.5 MB.');
      const url = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.onerror = () => reject(new ApiError('internal', 'Could not read the file'));
        r.readAsDataURL(file);
      });
      const dims = await new Promise<{ w: number; h: number }>((resolve) => {
        const img = new Image();
        img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
        img.onerror = () => resolve({ w: 900, h: 1200 });
        img.src = url;
      });
      return { url, alt: file.name.replace(/\.[a-z]+$/i, '').replace(/[-_]/g, ' '), width: dims.w, height: dims.h };
    },
    demoPay: (providerOrderId, amountPaise, outcome) => payments.simulate(providerOrderId, amountPaise, outcome),
    async resetDemo() {
      localStorage.removeItem(DB_KEY);
      localStorage.removeItem(PAY_KEY);
      location.reload();
    },
  };
}
