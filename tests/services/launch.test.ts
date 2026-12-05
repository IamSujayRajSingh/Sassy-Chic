import { describe, expect, it } from 'vitest';
import { MemoryDb } from '../../shared/services/memory-db';
import { applyLaunchCatalogue, planLaunchCatalogue, rollbackLaunchCatalogue } from '../../shared/migrations/launch-catalogue';
import { SAMPLE_PRODUCTS, SAMPLE_VARIANTS } from '../../shared/sample-data';
import { POLICY_PAGES } from '../../shared/policy-content';
import { truthfulPromo } from '../../shared/content-rules';

describe('launch catalogue import', () => {
  it('creates the launch range, policy pages and settings without coupons or development flags', async () => {
    const db = new MemoryDb();
    const plan = await planLaunchCatalogue(db);
    expect(plan.every((c) => c.action === 'create')).toBe(true);
    await applyLaunchCatalogue(db, plan);
    expect(await db.query('products', {})).toHaveLength(SAMPLE_PRODUCTS.length);
    expect(await db.query('productVariants', {})).toHaveLength(SAMPLE_VARIANTS.length);
    expect(await db.query('coupons', {})).toHaveLength(0);
    const store = await db.get<{ devData: boolean; codEnabled: boolean; returnDays: number }>('settings', 'store');
    expect(store).toMatchObject({ devData: false, codEnabled: true, returnDays: 7 });
    for (const p of POLICY_PAGES) expect(await db.get('pages', p.slug)).toBeTruthy();
    expect(await db.get('pages', 'privacy-policy')).toBeNull();
    expect(await db.get('pageDrafts', 'privacy-policy')).toBeTruthy();
  });

  it('never overwrites existing documents and rolls back only what it created', async () => {
    const db = new MemoryDb();
    const first = SAMPLE_PRODUCTS[0]!;
    await db.set('products', first.id, { ...first, name: 'Edited in Admin' });
    await db.set('orders', 'o-1', { id: 'o-1' });
    const plan = await planLaunchCatalogue(db);
    expect(plan.find((c) => c.path === `products/${first.id}`)?.action).toBe('skip');
    await applyLaunchCatalogue(db, plan);
    expect((await db.get<{ name: string }>('products', first.id))?.name).toBe('Edited in Admin');
    await rollbackLaunchCatalogue(db);
    expect((await db.get<{ name: string }>('products', first.id))?.name).toBe('Edited in Admin');
    expect(await db.get('orders', 'o-1')).toBeTruthy();
    expect(await db.query('products', {})).toHaveLength(1);
  });
});

describe('truthful promotions', () => {
  it('hides a promo that names an inactive coupon and keeps the rest', () => {
    expect(truthfulPromo('Extra 10% off with code SASSY10 at checkout', new Set())).toBe('');
    expect(truthfulPromo('Extra 10% off with code SASSY10 at checkout', new Set(['SASSY10']))).toContain('SASSY10');
    expect(truthfulPromo('Free shipping on orders above ₹2,999', new Set())).toBe('Free shipping on orders above ₹2,999');
  });
});
