import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore';
import { ref, uploadBytes, getBytes } from 'firebase/storage';

/** The iOS/Android apps share this Firebase project and use the client SDK with the access they had before 5 Dec 2026. */
let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-sassy-chic-shared',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
    storage: { rules: readFileSync('storage.rules', 'utf8'), host: '127.0.0.1', port: 9199 },
  });
});
afterAll(async () => env?.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'products/appProduct'), { description: 'App item', catId: 'c1', brandName: 'B', valid: true });
    await setDoc(doc(db, 'site_products/web-dress'), { name: 'Dress', slug: 'web-dress', status: 'published', sellingPricePaise: 329900, mrpPaise: 429900 });
    await setDoc(doc(db, 'adminUser/a1'), { email: 'x@example.com', name: 'Admin' });
    await setDoc(doc(db, 'orders/appOrder'), { userId: 'u1', firstName: 'A', subtotal: 100 });
    await setDoc(doc(db, 'users/u1'), { firstName: 'A', wallet: 0 });
    await setDoc(doc(db, 'site_orders/o1'), { uid: 'alice', totalPaise: 1000 });
    await setDoc(doc(db, 'site_users/alice'), { name: 'Alice' });
    await setDoc(doc(db, 'site_settings/store'), { codEnabled: true });
    await setDoc(doc(db, 'site_productVariants/v1'), { productId: 'web-dress', availableStock: 4 });
    await setDoc(doc(db, 'carts/appCart'), { userId: 'u1' });
  });
});

describe('mobile apps keep their previous access', () => {
  it('reads and writes app collections, app products, orders and users without signing in', async () => {
    const anon = env.unauthenticatedContext().firestore();
    await assertSucceeds(getDocs(collection(anon, 'products')));
    await assertSucceeds(getDocs(collection(anon, 'adminUser')));
    await assertSucceeds(getDocs(collection(anon, 'category')));
    await assertSucceeds(addDoc(collection(anon, 'banner'), { title: 'Sale', valid: true }));
    await assertSucceeds(updateDoc(doc(anon, 'products/appProduct'), { description: 'Edited' }));
    await assertSucceeds(addDoc(collection(anon, 'products'), { description: 'New', catId: 'c1' }));
    await assertSucceeds(deleteDoc(doc(anon, 'products/appProduct')));
    await assertSucceeds(getDocs(collection(anon, 'orders')));
    await assertSucceeds(addDoc(collection(anon, 'orders'), { userId: 'u1', subtotal: 10 }));
    await assertSucceeds(updateDoc(doc(anon, 'users/u1'), { wallet: 5 }));
  });

  it('keeps open storage outside the website media folder', async () => {
    const anon = env.unauthenticatedContext().storage();
    await assertSucceeds(uploadBytes(ref(anon, 'productImages/x.jpg'), new Uint8Array([1, 2, 3]), { contentType: 'image/jpeg' }));
    await assertSucceeds(getBytes(ref(anon, 'productImages/x.jpg')));
    await assertFails(uploadBytes(ref(anon, 'public-media/products/x.jpg'), new Uint8Array([1]), { contentType: 'image/jpeg' }));
  });
});

describe('website data stays protected', () => {
  it('blocks client access to website products, settings, stock and orders', async () => {
    const anon = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(anon, 'site_products/web-dress')));
    await assertFails(updateDoc(doc(anon, 'site_products/web-dress'), { sellingPricePaise: 100 }));
    await assertFails(setDoc(doc(anon, 'site_products/fake'), { name: 'Fake', sellingPricePaise: 1 }));
    await assertFails(getDoc(doc(anon, 'site_settings/store')));
    await assertFails(getDoc(doc(anon, 'site_productVariants/v1')));
    await assertFails(getDocs(collection(anon, 'site_orders')));
    await assertFails(getDoc(doc(anon, 'site_users/alice')));
    // App collections with generic names (carts, wishlists, …) are not affected by the website.
    await assertSucceeds(getDoc(doc(anon, 'carts/appCart')));
  });

  it('lets a signed-in customer read only their own website profile and orders', async () => {
    const alice = env.authenticatedContext('alice').firestore();
    const bob = env.authenticatedContext('bob').firestore();
    await assertSucceeds(getDoc(doc(alice, 'site_users/alice')));
    await assertSucceeds(getDoc(doc(alice, 'site_orders/o1')));
    await assertFails(getDoc(doc(bob, 'site_orders/o1')));
    await assertFails(getDoc(doc(bob, 'site_users/alice')));
  });
});
