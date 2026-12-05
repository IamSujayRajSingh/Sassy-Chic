import { initializeApp, type FirebaseApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import {
  browserLocalPersistence, connectAuthEmulator, createUserWithEmailAndPassword, getAuth, GoogleAuthProvider, onIdTokenChanged, RecaptchaVerifier,
  sendEmailVerification, sendPasswordResetEmail, setPersistence, signInWithEmailAndPassword, signInWithPhoneNumber, signInWithPopup, signOut, updateProfile,
  type Auth, type User,
} from 'firebase/auth';
import { connectFunctionsEmulator, getFunctions, httpsCallable, type Functions } from 'firebase/functions';
import { connectStorageEmulator, getDownloadURL, getStorage, ref, uploadBytes } from 'firebase/storage';
import { isAdminRole } from '@shared/roles';
import type { MediaItem } from '@shared/types';
import type { ClientConfig } from '../env';
import { ApiError, type Api, type AuthApi, type RazorpaySuccess, type Session } from './types';

const AUTH_MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'Email or password is incorrect.',
  'auth/wrong-password': 'Email or password is incorrect.',
  'auth/user-not-found': 'Email or password is incorrect.',
  'auth/email-already-in-use': 'An account with this email already exists. Try signing in.',
  'auth/weak-password': 'Use at least 8 characters, mixing letters and numbers.',
  'auth/too-many-requests': 'Too many attempts. Please wait a few minutes and try again.',
  'auth/invalid-phone-number': 'Enter a valid mobile number.',
  'auth/invalid-verification-code': 'That code is incorrect.',
  'auth/code-expired': 'That code has expired. Request a new one.',
  'auth/popup-closed-by-user': 'Sign-in was cancelled.',
  'auth/network-request-failed': 'Network error. Check your connection and try again.',
};

function toApiError(e: unknown): ApiError {
  const err = e as { code?: string; message?: string; details?: Record<string, unknown> };
  const code = (err.code ?? 'internal').replace(/^functions\//, '');
  if (code.startsWith('auth/')) return new ApiError(code, AUTH_MESSAGES[code] ?? 'Sign-in failed. Please try again.');
  return new ApiError(code, err.message && code !== 'internal' ? err.message : 'We couldn’t complete your request. Please try again or contact customer support.', err.details);
}

async function sessionFrom(user: User | null): Promise<Session | null> {
  if (!user) return null;
  const token = await user.getIdTokenResult();
  const role = token.claims.storeRole;
  return {
    uid: user.uid,
    email: user.email,
    phone: user.phoneNumber,
    name: user.displayName,
    emailVerified: user.emailVerified,
    role: isAdminRole(role) && user.emailVerified ? role : null,
    provider: (user.providerData[0]?.providerId === 'google.com' ? 'google' : user.providerData[0]?.providerId === 'phone' ? 'phone' : 'password'),
  };
}

export function createFirebaseApi(cfg: ClientConfig): Api {
  const app: FirebaseApp = initializeApp(cfg.firebase);
  if (cfg.appCheckSiteKey && !cfg.emulators) {
    initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(cfg.appCheckSiteKey), isTokenAutoRefreshEnabled: true });
  }
  const auth: Auth = getAuth(app);
  const functions: Functions = getFunctions(app, cfg.functionsRegion);
  const storage = getStorage(app);
  if (cfg.emulators) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFunctionsEmulator(functions, '127.0.0.1', 5001);
    connectStorageEmulator(storage, '127.0.0.1', 9199);
  }
  void setPersistence(auth, browserLocalPersistence);
  auth.languageCode = 'en';

  const callable = async (name: string, data: unknown) => {
    try {
      const res = await httpsCallable(functions, name, { timeout: 30_000 })(data ?? {});
      return res.data;
    } catch (e) {
      throw toApiError(e);
    }
  };

  const authApi: AuthApi = {
    onChange(cb) {
      return onIdTokenChanged(auth, (u) => void sessionFrom(u).then(cb));
    },
    async signIn(email, password) {
      try {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      } catch (e) {
        throw toApiError(e);
      }
    },
    async signUp(name, email, password) {
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: name });
        await sendEmailVerification(cred.user);
      } catch (e) {
        throw toApiError(e);
      }
    },
    async resetPassword(email) {
      try {
        await sendPasswordResetEmail(auth, email.trim());
      } catch (e) {
        // Do not reveal whether the account exists.
        if ((e as { code?: string }).code !== 'auth/user-not-found') throw toApiError(e);
      }
    },
    async signInWithGoogle() {
      if (!cfg.auth.google) throw new ApiError('unavailable', 'Google sign-in is not enabled.');
      try {
        await signInWithPopup(auth, new GoogleAuthProvider());
      } catch (e) {
        throw toApiError(e);
      }
    },
    async startPhoneSignIn(phoneE164, containerId) {
      if (!cfg.auth.phone) throw new ApiError('unavailable', 'Phone sign-in is not enabled.');
      try {
        const verifier = new RecaptchaVerifier(auth, containerId, { size: 'invisible' });
        const confirmation = await signInWithPhoneNumber(auth, phoneE164, verifier);
        return {
          async confirm(code: string) {
            try {
              await confirmation.confirm(code);
            } catch (e) {
              throw toApiError(e);
            }
          },
        };
      } catch (e) {
        throw toApiError(e);
      }
    },
    async resendVerification() {
      if (auth.currentUser) await sendEmailVerification(auth.currentUser);
    },
    async signOut() {
      await signOut(auth);
    },
    async refresh() {
      await auth.currentUser?.getIdToken(true);
    },
  };

  return {
    mode: 'firebase',
    auth: authApi,
    // Local Emulator Suite only: the server refuses this call in deployed projects.
    ...(cfg.emulators ? { demoPay: (providerOrderId: string, amountPaise: number, outcome: 'success' | 'failure') => callable('emulatorDemoPay', { providerOrderId, amountPaise, outcome }) as Promise<RazorpaySuccess> } : {}),
    store: ((op: string, data?: unknown) => callable(op, data)) as Api['store'],
    account: ((op: string, data?: unknown) => callable('account', { op, data: data ?? {} })) as Api['account'],
    admin: ((op: string, data?: unknown) => callable('admin', { op, data: data ?? {} })) as Api['admin'],
    async uploadMedia(file, folder): Promise<MediaItem> {
      if (!/^(image\/(jpeg|png|webp|avif)|video\/(mp4|webm)|text\/vtt)$/.test(file.type)) throw new ApiError('invalid-argument', 'Use JPEG, PNG, WebP, AVIF, MP4, WebM or VTT files.');
      const limit = file.type.startsWith('video/') ? 40 : file.type === 'text/vtt' ? 1 : 10;
      if (file.size > limit * 1024 * 1024) throw new ApiError('invalid-argument', `Files must be under ${limit} MB.`);
      const ext = file.type.split('/')[1]?.replace('jpeg', 'jpg') ?? 'bin';
      const path = `public-media/${folder}/${crypto.randomUUID()}.${ext}`;
      try {
        const snap = await uploadBytes(ref(storage, path), file, { contentType: file.type, cacheControl: 'public, max-age=31536000, immutable' });
        const url = await getDownloadURL(snap.ref);
        return { url, alt: file.name.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]/g, ' ') };
      } catch (e) {
        throw toApiError(e);
      }
    },
  };
}
