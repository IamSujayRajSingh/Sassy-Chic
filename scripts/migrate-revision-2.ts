/**
 * Applies client revision 2 copy to content already stored in Firestore.
 * Only fields that still hold the previous default are changed; edited content is skipped.
 *
 * Dry run (default — reads only):
 *   npm run migrate:revision-2 -- --project <projectId>
 * Apply:
 *   npm run migrate:revision-2 -- --project <projectId> --apply
 *
 * Emulator: set FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 and use --project demo-sassy-chic.
 * Deployed projects use Application Default Credentials (`gcloud auth application-default login`).
 * Production changes require the client's explicit approval — run against staging first.
 */
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { FirestoreDb } from '../functions/src/lib/firestore-db';
import { applyRevision2, planRevision2 } from '../shared/migrations/revision-2';
import { sitePath } from '../functions/src/lib/collections';

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
};

async function main() {
  const projectId = arg('project');
  const apply = process.argv.includes('--apply');
  if (!projectId) {
    console.error('Usage: npm run migrate:revision-2 -- --project <projectId> [--apply]');
    process.exit(1);
  }
  const emulator = !!process.env.FIRESTORE_EMULATOR_HOST;
  const app = initializeApp(emulator ? { projectId } : { projectId, credential: applicationDefault() });
  const fs = getFirestore(app);
  fs.settings({ ignoreUndefinedProperties: true });
  const db = new FirestoreDb(fs);
  const plan = await planRevision2(db);
  console.log(`Revision 2 migration — project ${projectId}${emulator ? ' (emulator)' : ''} — ${apply ? 'APPLY' : 'dry run'}\n`);
  for (const c of plan) console.log(`${c.action === 'skip' ? 'SKIP  ' : c.action === 'create' ? 'CREATE' : 'UPDATE'}  ${c.path}  ${c.description}${c.reason ? `  — ${c.reason}` : ''}`);
  if (!apply) {
    console.log('\nNo changes written. Re-run with --apply to write the UPDATE/CREATE lines.');
    return;
  }
  const n = await applyRevision2(db, plan);
  await fs.collection(sitePath('auditLogs')).add({ at: Date.now(), actorUid: null, actorEmail: 'migrate-revision-2', role: null, action: 'content.migration', target: 'revision-2', details: { applied: n } });
  console.log(`\nApplied ${n} change(s). Product edits can take ~1 minute to appear (edge cache).`);
}

main().then(() => process.exit(0)).catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
