/**
 * Applies the client's policy pages (1 December 2026) and the production clean-up to data already stored in
 * Firestore: 7-day return/exchange windows, delivery estimates, published About / Terms / Shipping & Returns
 * pages, an UNPUBLISHED Privacy Policy draft, canonical policy links, and removal of development copy.
 * Only previous-default values are changed; edits are reported as SKIP. Every changed document is backed up
 * to `migrations/policies-2026-12` first, so the run can be undone.
 *
 * Dry run (default — reads only):
 *   npm run migrate:policies -- --project <projectId>
 * Apply:
 *   npm run migrate:policies -- --project <projectId> --apply
 * Roll back (restores the backed-up documents, removes the ones it created):
 *   npm run migrate:policies -- --project <projectId> --rollback
 *
 * Emulator: set FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 and use --project demo-sassy-chic.
 * Deployed projects use Application Default Credentials (`gcloud auth application-default login`).
 * Production changes require the client's explicit approval — run against staging first.
 */
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { FirestoreDb } from '../functions/src/lib/firestore-db';
import { applyPolicies202612, planPolicies202612, rollbackPolicies202612 } from '../shared/migrations/policies-2026-12';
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
    console.error('Usage: npm run migrate:policies -- --project <projectId> [--apply | --rollback]');
    process.exit(1);
  }
  const emulator = !!process.env.FIRESTORE_EMULATOR_HOST;
  const app = initializeApp(emulator ? { projectId } : { projectId, credential: applicationDefault() });
  const fs = getFirestore(app);
  fs.settings({ ignoreUndefinedProperties: true });
  const db = new FirestoreDb(fs);
  const audit = (action: string, details: Record<string, unknown>) => fs.collection(sitePath('auditLogs')).add({ at: Date.now(), actorUid: null, actorEmail: 'migrate-policies-2026-12', role: null, action, target: 'policies-2026-12', details });

  if (rollback) {
    const n = await rollbackPolicies202612(db);
    await audit('content.migration.rollback', { restored: n });
    console.log(n ? `Restored ${n} document(s) to their pre-policies-2026-12 state.` : 'Nothing to roll back (the policy migration was not applied, or was already rolled back).');
    return;
  }

  const plan = await planPolicies202612(db);
  console.log(`Policies (1 Dec 2026) migration — project ${projectId}${emulator ? ' (emulator)' : ''} — ${apply ? 'APPLY' : 'dry run'}\n`);
  for (const c of plan) console.log(`${c.action === 'skip' ? 'SKIP  ' : c.action === 'create' ? 'CREATE' : 'UPDATE'}  ${c.path}  ${c.description}${c.reason ? `  — ${c.reason}` : ''}`);
  if (!apply) {
    console.log('\nNo changes written. Re-run with --apply to write the UPDATE/CREATE lines (a backup is stored for --rollback).');
    return;
  }
  const n = await applyPolicies202612(db, plan);
  await audit('content.migration', { applied: n });
  console.log(`\nApplied ${n} change(s). Backup saved to migrations/policies-2026-12. Content can take ~1 minute to appear (edge cache).`);
}

main().then(() => process.exit(0)).catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
