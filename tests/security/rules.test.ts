import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, collection, getDocs, query, where, deleteDoc, updateDoc } from 'firebase/firestore';
import { ref, uploadBytes, getBytes } from 'firebase/storage';

/**
 * Firestore + Storage security rules, run against the Emulator Suite:
 *   npm run test:rules
 */
let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-sassy-chic-rules',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
    storage: { rules: readFileSync('storage.rules', 'utf8'), host: '127.0.0.1', port: 9199 },
  });
});
afterAll(async () => env?.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'site_publicProducts/p1'), { name: 'Dress', slug: 'dress' });
    await setDoc(doc(db, 'site_products/p1'), { name: 'Dress', sellingPricePaise: 100 });
    await setDoc(doc(db, 'site_productVariants/v1'), { productId: 'p1', availableStock: 4 });
    await setDoc(doc(db, 'site_orders/o-alice'), { uid: 'alice', totalPaise: 1000 });
    await setDoc(doc(db, 'site_orders/o-bob'), { uid: 'bob', totalPaise: 2000 });
    await setDoc(doc(db, 'site_users/alice'), { name: 'Alice' });
    await setDoc(doc(db, 'site_users/alice/addresses/a1'), { city: 'Pune' });
    await setDoc(doc(db, 'site_settings/store'), { codEnabled: true });
    await setDoc(doc(db, 'site_coupons/SASSY10'), { value: 10 });
    await setDoc(doc(db, 'site_admins/alice'), { role: 'super_admin' });
  });
});

describe('Firestore rules', () => {
  it('allows public catalogue reads but no writes', async () => {
    const anon = env.unauthenticatedContext().firestore();
    await assertSucceeds(getDoc(doc(anon, 'site_publicProducts/p1')));
    await assertFails(setDoc(doc(anon, 'site_publicProducts/p1'), { name: 'Hacked' }));
  });

  it('denies direct product, variant, settings and coupon access (prices/stock are server-only)', async () => {
    const alice = env.authenticatedContext('alice', { email_verified: true }).firestore();
    await assertFails(getDoc(doc(alice, 'site_products/p1')));
    await assertFails(updateDoc(doc(alice, 'site_products/p1'), { sellingPricePaise: 1 }));
    await assertFails(updateDoc(doc(alice, 'site_productVariants/v1'), { availableStock: 999 }));
    await assertFails(getDoc(doc(alice, 'site_settings/store')));
    await assertFails(getDoc(doc(alice, 'site_coupons/SASSY10')));
  });

  it("lets customers read only their own orders", async () => {
    const alice = env.authenticatedContext('alice').firestore();
    await assertSucceeds(getDoc(doc(alice, 'site_orders/o-alice')));
    await assertFails(getDoc(doc(alice, 'site_orders/o-bob')));
    await assertSucceeds(getDocs(query(collection(alice, 'site_orders'), where('uid', '==', 'alice'))));
    await assertFails(getDocs(collection(alice, 'site_orders')));
    await assertFails(setDoc(doc(alice, 'site_orders/new'), { uid: 'alice', totalPaise: 1 }));
    await assertFails(deleteDoc(doc(alice, 'site_orders/o-alice')));
  });

  it('protects profiles and addresses', async () => {
    const alice = env.authenticatedContext('alice').firestore();
    const bob = env.authenticatedContext('bob').firestore();
    await assertSucceeds(getDoc(doc(alice, 'site_users/alice')));
    await assertSucceeds(getDoc(doc(alice, 'site_users/alice/addresses/a1')));
    await assertFails(getDoc(doc(bob, 'site_users/alice')));
    await assertFails(getDoc(doc(bob, 'site_users/alice/addresses/a1')));
    await assertFails(setDoc(doc(alice, 'site_users/alice'), { name: 'x' }));
  });

  it('prevents users from granting themselves admin privileges', async () => {
    const mallory = env.authenticatedContext('mallory', { storeRole: 'super_admin' }).firestore();
    await assertFails(setDoc(doc(mallory, 'site_admins/mallory'), { role: 'super_admin' }));
    await assertFails(getDoc(doc(mallory, 'site_admins/alice')));
    await assertFails(getDoc(doc(mallory, 'site_products/p1')));
  });
  it('keeps product questions, support settings and migration backups server-only (revision 3)', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'site_productQuestions/q_1'), { email: 'asha@example.com', question: 'Is it lined?', uid: 'alice' });
      await setDoc(doc(db, 'site_settings/support'), { enabled: true });
      await setDoc(doc(db, 'site_migrations/revision-3'), { docs: [] });
    });
    const anon = env.unauthenticatedContext().firestore();
    const alice = env.authenticatedContext('alice', { email_verified: true }).firestore();
    for (const db of [anon, alice]) {
      await assertFails(getDoc(doc(db, 'site_productQuestions/q_1')));
      await assertFails(getDocs(collection(db, 'site_productQuestions')));
      await assertFails(setDoc(doc(db, 'site_productQuestions/q_2'), { question: 'spam' }));
      await assertFails(getDoc(doc(db, 'site_settings/support')));
      await assertFails(setDoc(doc(db, 'site_settings/support'), { enabled: false }));
      await assertFails(getDoc(doc(db, 'site_migrations/revision-3')));
    }
  });
});

describe('Storage rules', () => {
  const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const name = 'public-media/products/123e4567-e89b-12d3-a456-426614174000.png';

  it('allows verified media editors to upload valid images', async () => {
    const editor = env.authenticatedContext('ed', { email_verified: true, storeRole: 'content_manager' }).storage();
    await assertSucceeds(uploadBytes(ref(editor, name), png, { contentType: 'image/png' }));
  });

  it('rejects customers, unverified admins, bad types and bad paths', async () => {
    const customer = env.authenticatedContext('c1', { email_verified: true }).storage();
    await assertFails(uploadBytes(ref(customer, name), png, { contentType: 'image/png' }));
    const unverified = env.authenticatedContext('ed', { email_verified: false, storeRole: 'super_admin' }).storage();
    await assertFails(uploadBytes(ref(unverified, name), png, { contentType: 'image/png' }));
    const editor = env.authenticatedContext('ed', { email_verified: true, storeRole: 'super_admin' }).storage();
    await assertFails(uploadBytes(ref(editor, name.replace('.png', '.svg')), png, { contentType: 'image/svg+xml' }));
    await assertFails(uploadBytes(ref(editor, 'private/invoice.pdf'), png, { contentType: 'application/pdf' }));
    const support = env.authenticatedContext('s', { email_verified: true, storeRole: 'customer_support' }).storage();
    await assertFails(uploadBytes(ref(support, name), png, { contentType: 'image/png' }));
  });

  it('accepts collaboration videos and captions from content managers only', async () => {
    const mp4 = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112]);
    const video = 'public-media/videos/123e4567-e89b-12d3-a456-426614174001.mp4';
    const vtt = 'public-media/videos/123e4567-e89b-12d3-a456-426614174002.vtt';
    const content = env.authenticatedContext('cm', { email_verified: true, storeRole: 'content_manager' }).storage();
    await assertSucceeds(uploadBytes(ref(content, video), mp4, { contentType: 'video/mp4' }));
    await assertSucceeds(uploadBytes(ref(content, vtt), new TextEncoder().encode('WEBVTT'), { contentType: 'text/vtt' }));
    const customer = env.authenticatedContext('c2', { email_verified: true }).storage();
    await assertFails(uploadBytes(ref(customer, video.replace('001', '003')), mp4, { contentType: 'video/mp4' }));
    await assertFails(uploadBytes(ref(content, 'public-media/videos/123e4567-e89b-12d3-a456-426614174004.mp4'), mp4, { contentType: 'application/octet-stream' }));
  });

  it('serves public media to anyone but denies private files', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await uploadBytes(ref(ctx.storage(), name), png, { contentType: 'image/png' });
      await uploadBytes(ref(ctx.storage(), 'private/x.png'), png, { contentType: 'image/png' });
    });
    const anon = env.unauthenticatedContext().storage();
    await assertSucceeds(getBytes(ref(anon, name)));
    await assertFails(getBytes(ref(anon, 'private/x.png')));
  });
});
