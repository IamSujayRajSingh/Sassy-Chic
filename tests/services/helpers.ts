import { MemoryDb } from '../../shared/services/memory-db';
import { DemoPaymentProvider, ManualShippingProvider } from '../../shared/services/providers';
import { seedDevelopmentData } from '../../shared/services/seed';
import { webSha256, type Actor, type ServiceContext } from '../../shared/services/context';
import { SAMPLE_VARIANTS } from '../../shared/sample-data';
import { placeOrder } from '../../shared/services/checkout';
import { quote } from '../../shared/services/checkout';
import type { AdminRole } from '../../shared/types';

export interface TestEnv {
  ctx: ServiceContext;
  db: MemoryDb;
  payments: DemoPaymentProvider;
  clock: { now: number };
  claims: Map<string, AdminRole | null>;
}

export async function createEnv(): Promise<TestEnv> {
  const db = new MemoryDb();
  const payments = new DemoPaymentProvider();
  const clock = { now: Date.UTC(2026, 10, 20, 6, 0, 0) };
  const claims = new Map<string, AdminRole | null>();
  const users = new Map([['new.manager@example.com', { uid: 'u-manager', emailVerified: true }], ['unverified@example.com', { uid: 'u-unverified', emailVerified: false }]]);
  const ctx: ServiceContext = {
    db,
    now: () => clock.now,
    newId: () => crypto.randomUUID(),
    sha256: webSha256,
    payments,
    shipping: new ManualShippingProvider(),
    devData: true,
    setRoleClaim: async (uid, role) => void claims.set(uid, role),
    findUserByEmail: async (email) => users.get(email) ?? null,
  };
  await seedDevelopmentData(ctx);
  return { ctx, db, payments, clock, claims };
}

export const guest: Actor = { uid: null, email: null, emailVerified: false, phone: null, role: null };
export const customerA: Actor = { uid: 'cust-a', email: 'a@example.com', emailVerified: true, phone: null, role: null };
export const customerB: Actor = { uid: 'cust-b', email: 'b@example.com', emailVerified: true, phone: null, role: null };
export const superAdmin: Actor = { uid: 'admin-1', email: 'owner@example.com', emailVerified: true, phone: null, role: 'super_admin' };
export const support: Actor = { uid: 'support-1', email: 'support@example.com', emailVerified: true, phone: null, role: 'customer_support' };

/** A variant with plenty of stock, and one with exactly `n` units. */
export function variantWithStock(min: number) {
  const v = SAMPLE_VARIANTS.find((x) => x.availableStock >= min);
  if (!v) throw new Error('No variant with enough stock');
  return v;
}

export const address = { name: 'Test Customer', phone: '9876543210', line1: '12 MG Road', line2: '', landmark: '', city: 'Bengaluru', state: 'Karnataka' as const, pin: '560001', country: 'IN' as const };

export async function checkout(env: TestEnv, actor: Actor, opts: { variantId: string; productId: string; quantity?: number; method?: 'cod' | 'razorpay'; coupon?: string | null; email?: string; key?: string }) {
  const lines = [{ productId: opts.productId, variantId: opts.variantId, quantity: opts.quantity ?? 1 }];
  const q = await quote(env.ctx, actor, { lines, couponCode: opts.coupon ?? null, pin: address.pin, paymentMethod: opts.method ?? 'cod', email: opts.email ?? 'guest@example.com' });
  return placeOrder(env.ctx, actor, {
    idempotencyKey: opts.key ?? crypto.randomUUID(), lines, couponCode: opts.coupon ?? null, paymentMethod: opts.method ?? 'cod',
    customer: { name: 'Test Customer', email: opts.email ?? actor.email ?? 'guest@example.com', phone: '9876543210' },
    shippingAddress: address, billingSameAsShipping: true, expectedTotalPaise: q.totalPaise,
    consent: { analytics: false, marketing: true, whatsapp: false }, attribution: {},
  });
}
