/**
 * Applies client revision 3 content to data already stored in Firestore (collaboration copy, trust section,
 * Careers page, support assistant settings). Only previous-default content is changed; edits are skipped.
 * Every changed document is backed up to `migrations/revision-3` first, so the run can be undone.
 *
 * Dry run (default — reads only):
 *   npm run migrate:revision-3 -- --project <projectId>
 * Apply:
 *   npm run migrate:revision-3 -- --project <projectId> --apply
 * Roll back (restores the backed-up documents, removes the ones it created):
 *   npm run migrate:revision-3 -- --project <projectId> --rollback
 *
 * Emulator: set FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 and use --project demo-sassy-chic.
 * Deployed projects use Application Default Credentials (`gcloud auth application-default login`).
 * Production changes require the client's explicit approval — run against staging first.
 */
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { FirestoreDb } from '../functions/src/lib/firestore-db';
import { applyRevision3, planRevision3, rollbackRevision3 } from '../shared/migrations/revision-3';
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
    console.error('Usage: npm run migrate:revision-3 -- --project <projectId> [--apply | --rollback]');
    process.exit(1);
  }
  const emulator = !!process.env.FIRESTORE_EMULATOR_HOST;
  const app = initializeApp(emulator ? { projectId } : { projectId, credential: applicationDefault() });
  const fs = getFirestore(app);
  fs.settings({ ignoreUndefinedProperties: true });
  const db = new FirestoreDb(fs);
  const audit = (action: string, details: Record<string, unknown>) => fs.collection(sitePath('auditLogs')).add({ at: Date.now(), actorUid: null, actorEmail: 'migrate-revision-3', role: null, action, target: 'revision-3', details });

  if (rollback) {
    const n = await rollbackRevision3(db);
    await audit('content.migration.rollback', { restored: n });
    console.log(n ? `Restored ${n} document(s) to their pre-revision-3 state.` : 'Nothing to roll back (revision 3 was not applied, or was already rolled back).');
    return;
  }

  const plan = await planRevision3(db);
  console.log(`Revision 3 migration — project ${projectId}${emulator ? ' (emulator)' : ''} — ${apply ? 'APPLY' : 'dry run'}\n`);
  for (const c of plan) console.log(`${c.action === 'skip' ? 'SKIP  ' : c.action === 'create' ? 'CREATE' : 'UPDATE'}  ${c.path}  ${c.description}${c.reason ? `  — ${c.reason}` : ''}`);
  if (!apply) {
    console.log('\nNo changes written. Re-run with --apply to write the UPDATE/CREATE lines (a backup is stored for --rollback).');
    return;
  }
  const n = await applyRevision3(db, plan);
  await audit('content.migration', { applied: n });
  console.log(`\nApplied ${n} change(s). Backup saved to migrations/revision-3. Content can take ~1 minute to appear (edge cache).`);
}

main().then(() => process.exit(0)).catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
