/**
 * Grants an administrator role to an EXISTING, email-verified Firebase Authentication user.
 * Run by a project owner with Application Default Credentials — never exposed to the public.
 *
 *   gcloud auth application-default login
 *   npm run create-admin -- --project sassy-chic-staging --email owner@example.com --role super_admin
 *
 * The person must first create an account on the site and verify their email address.
 */
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { ADMIN_ROLES, isAdminRole } from '../shared/roles';
import { sitePath } from '../functions/src/lib/collections';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

async function main() {
  const projectId = arg('project');
  const email = arg('email')?.trim().toLowerCase();
  const role = arg('role') ?? 'super_admin';
  if (!projectId || !email) {
    console.error('Usage: npm run create-admin -- --project <projectId> --email <email> [--role super_admin]');
    process.exit(1);
  }
  if (!isAdminRole(role)) {
    console.error(`Unknown role "${role}". Use one of: ${ADMIN_ROLES.map((r) => r.value).join(', ')}`);
    process.exit(1);
  }
  const emulator = !!process.env.FIREBASE_AUTH_EMULATOR_HOST;
  // Local user credentials need a quota project for Firebase Authentication calls; without it every lookup fails.
  if (!emulator) process.env.GOOGLE_CLOUD_QUOTA_PROJECT ??= projectId;
  const app = initializeApp(emulator ? { projectId } : { projectId, credential: applicationDefault() });
  const auth = getAuth(app);
  const user = await auth.getUserByEmail(email).catch((e: { code?: string }) => {
    if (e?.code === 'auth/user-not-found') return null;
    throw e; // access or configuration problems must not look like "no account"
  });
  if (!user) {
    console.error('No account with that email. Ask the person to sign up on the website first.');
    process.exit(1);
  }
  if (!user.emailVerified) {
    console.error('That account has not verified its email address. Admin roles require a verified email.');
    process.exit(1);
  }
  await auth.setCustomUserClaims(user.uid, { ...(user.customClaims ?? {}), storeRole: role });
  await auth.revokeRefreshTokens(user.uid);
  const now = Date.now();
  const fs = getFirestore(app);
  await fs.collection(sitePath('admins')).doc(user.uid).set({ uid: user.uid, email, role, updatedAt: now, updatedBy: 'create-admin-script' });
  await fs.collection(sitePath('auditLogs')).add({ at: now, actorUid: null, actorEmail: 'create-admin-script', role: null, action: 'team.role', target: user.uid, details: { email, role } });
  console.log(`Granted ${role} to ${email} in ${projectId}. They must sign out and back in.`);
}

main().then(() => process.exit(0)).catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
