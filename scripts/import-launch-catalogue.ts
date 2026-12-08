/**
 * Publishes the launch catalogue (17 styles, taxonomy, homepage, pages, settings) into a live Firebase project.
 * Creates missing documents only — never overwrites or deletes existing data. See shared/migrations/launch-catalogue.ts.
 *
 * Dry run (default — reads only):
 *   npm run import:launch-catalogue -- --project <projectId>
 * Apply (creates missing documents, then rebuilds the public product projections):
 *   npm run import:launch-catalogue -- --project <projectId> --apply
 * Roll back (removes only the documents this import created):
 *   npm run import:launch-catalogue -- --project <projectId> --rollback
 *
 * Credentials: Application Default Credentials (GOOGLE_APPLICATION_CREDENTIALS or `gcloud auth application-default login`).
 */
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { FirestoreDb } from '../functions/src/lib/firestore-db';
import { UnconfiguredPayments } from '../functions/src/payments/razorpay';
import { applyLaunchCatalogue, planLaunchCatalogue, rollbackLaunchCatalogue } from '../shared/migrations/launch-catalogue';
import { reprojectAll } from '../shared/services/catalogue';
import { webSha256, type ServiceContext } from '../shared/services/context';
import { ManualShippingProvider } from '../shared/services/providers';
import { sitePath } from '../functions/src/lib/collections';

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
};

async function main() {
  const projectId = arg('project');
  const apply = process.argv.includes('--apply');
  const rollback = process.argv.includes('--rollback');
  if (!projectId || (apply && rollback)) {
    console.error('Usage: npm run import:launch-catalogue -- --project <projectId> [--apply | --rollback]');
    process.exit(1);
  }
  const emulator = !!process.env.FIRESTORE_EMULATOR_HOST;
  const app = initializeApp(emulator ? { projectId } : { projectId, credential: applicationDefault() });
  const fs = getFirestore(app);
  fs.settings({ ignoreUndefinedProperties: true });
  const db = new FirestoreDb(fs);
  const ctx: ServiceContext = { db, now: () => Date.now(), newId: () => crypto.randomUUID(), sha256: webSha256, payments: new UnconfiguredPayments(), shipping: new ManualShippingProvider(), devData: false };
  const audit = (action: string, details: Record<string, unknown>) => fs.collection(sitePath('auditLogs')).add({ at: Date.now(), actorUid: null, actorEmail: 'import-launch-catalogue', role: null, action, target: 'launch-catalogue', details });

  if (rollback) {
    const n = await rollbackLaunchCatalogue(db);
    if (n) await reprojectAll(ctx);
    await audit('content.migration.rollback', { removed: n });
    console.log(n ? `Removed ${n} document(s) created by the launch import.` : 'Nothing to roll back.');
    return;
  }

  const plan = await planLaunchCatalogue(db);
  const creates = plan.filter((c) => c.action === 'create').length;
  console.log(`Launch catalogue — project ${projectId}${emulator ? ' (emulator)' : ''} — ${apply ? 'APPLY' : 'dry run'}`);
  console.log(`${creates} document(s) to create, ${plan.length - creates} already present (left unchanged).`);
  for (const c of plan) if (c.action === 'skip') console.log(`SKIP    ${c.path}  ${c.description} — ${c.reason}`);
  if (!apply) {
    console.log('\nNo changes written. Re-run with --apply.');
    return;
  }
  const n = await applyLaunchCatalogue(db, plan);
  const projected = await reprojectAll(ctx);
  await audit('content.migration', { created: n, projected });
  console.log(`\nCreated ${n} document(s); rebuilt ${projected} public product record(s).`);
}

main().then(() => process.exit(0)).catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
