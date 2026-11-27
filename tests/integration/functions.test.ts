import { beforeAll, describe, expect, it } from 'vitest';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { FirestoreDb } from '../../functions/src/lib/firestore-db';
import { seedDevelopmentData } from '../../shared/services/seed';
import { quote, placeOrder } from '../../shared/services/checkout';
import { expireReservations } from '../../shared/services/payments';
import { webSha256, type ServiceContext } from '../../shared/services/context';
import { DemoPaymentProvider, ManualShippingProvider } from '../../shared/services/providers';
import type { ProductVariant } from '../../shared/types';

/**
 * Runs the shared services against the real Firestore emulator (transactions, indexes-free queries,
 * read-before-write ordering). Start with: npm run test:integration
 */
let ctx: ServiceContext;
const clock = { now: Date.now() };

beforeAll(async () => {
  process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
  const app = getApps()[0] ?? initializeApp({ projectId: 'demo-sassy-chic' });
  const fs = getFirestore(app);
  fs.settings({ ignoreUndefinedProperties: true });
  ctx = { db: new FirestoreDb(fs), now: () => clock.now, newId: () => crypto.randomUUID(), sha256: webSha256, payments: new DemoPaymentProvider(), shipping: new ManualShippingProvider(), devData: true };
  await seedDevelopmentData(ctx);
});

const address = { name: 'Test User', phone: '9876543210', line1: '1 Street', city: 'Mumbai', state: 'Maharashtra', pin: '400001' };

describe('Firestore-backed checkout', () => {
  it('reserves stock transactionally and never oversells under concurrency', async () => {
    const [v] = await ctx.db.query<ProductVariant>('productVariants', { where: [['availableStock', '>=', 2]], limit: 1 });
    if (!v) throw new Error('seed missing');
    await ctx.db.update('productVariants', v.id, { availableStock: 2, reservedStock: 0 });
    const lines = [{ productId: v.productId, variantId: v.id, quantity: 1 }];
    const q = await quote(ctx, { uid: null, email: null, emailVerified: false, phone: null, role: null }, { lines, pin: '400001', paymentMethod: 'razorpay' });
    const results = await Promise.allSettled(Array.from({ length: 5 }, (_, i) => placeOrder(ctx, { uid: null, email: null, emailVerified: false, phone: null, role: null }, {
      idempotencyKey: crypto.randomUUID(), lines, paymentMethod: 'razorpay', customer: { name: 'Buyer', email: `b${i}@example.com`, phone: '9876543210' },
      shippingAddress: address, billingSameAsShipping: true, expectedTotalPaise: q.totalPaise, consent: { analytics: false, marketing: false, whatsapp: false }, attribution: {},
    })));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(2);
    const after = await ctx.db.get<ProductVariant>('productVariants', v.id);
    expect(after?.reservedStock).toBe(2);
    clock.now += 60 * 60_000;
    expect(await expireReservations(ctx)).toBeGreaterThanOrEqual(2);
    expect((await ctx.db.get<ProductVariant>('productVariants', v.id))?.reservedStock).toBe(0);
  });
});
