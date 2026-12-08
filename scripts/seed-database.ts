/**
 * Seeds the LOCAL Firebase Emulator Suite with DEVELOPMENT data (16 prototype styles, taxonomy,
 * homepage, provisional settings) and two emulator-only test accounts.
 *
 * Safety: refuses to run unless FIRESTORE_EMULATOR_HOST is set and the project id starts with "demo-".
 *   npm run emulators          (terminal 1)
 *   npm run seed               (terminal 2)
 */
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { FirestoreDb } from '../functions/src/lib/firestore-db';
import { seedDevelopmentData } from '../shared/services/seed';
import { webSha256, type ServiceContext } from '../shared/services/context';
import { DemoPaymentProvider, ManualShippingProvider } from '../shared/services/providers';
import { sitePath } from '../functions/src/lib/collections';

const projectId = process.env.GCLOUD_PROJECT ?? 'demo-sassy-chic';
process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
process.env.FIREBASE_AUTH_EMULATOR_HOST ??= '127.0.0.1:9099';

if (!projectId.startsWith('demo-')) {
  console.error(`Refusing to seed "${projectId}". Seeding is only allowed for local demo-* emulator projects.`);
  process.exit(1);
}

async function main() {
  const app = initializeApp({ projectId });
  const fs = getFirestore(app);
  fs.settings({ ignoreUndefinedProperties: true });
  const ctx: ServiceContext = {
    db: new FirestoreDb(fs),
    now: () => Date.now(),
    newId: () => crypto.randomUUID(),
    sha256: webSha256,
    payments: new DemoPaymentProvider(),
    shipping: new ManualShippingProvider(),
    devData: true,
  };
  const result = await seedDevelopmentData(ctx);
  console.log(`Seeded ${result.products} development products and ${result.variants} variants into ${projectId}.`);

  // Emulator-only test accounts. Passwords are generated per run and printed once — they are not real credentials.
  const auth = getAuth(app);
  const accounts = [
    { email: 'admin@sassychic.test', name: 'Demo Super Admin', role: 'super_admin' },
    { email: 'customer@sassychic.test', name: 'Demo Customer', role: null },
  ];
  for (const a of accounts) {
    const password = `Emu-${crypto.randomUUID().slice(0, 8)}!`;
    let uid: string;
    try {
      uid = (await auth.getUserByEmail(a.email)).uid;
      await auth.updateUser(uid, { password, emailVerified: true });
    } catch {
      uid = (await auth.createUser({ email: a.email, password, displayName: a.name, emailVerified: true })).uid;
    }
    if (a.role) {
      await auth.setCustomUserClaims(uid, { storeRole: a.role });
      await fs.collection(sitePath('admins')).doc(uid).set({ uid, email: a.email, role: a.role, updatedAt: Date.now(), updatedBy: 'seed' });
    }
    console.log(`Emulator account: ${a.email} / ${password}${a.role ? ` (${a.role})` : ''}`);
  }
}

main().then(() => process.exit(0)).catch((e) => {
  console.error(e);
  process.exit(1);
});
