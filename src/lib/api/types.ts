import type { ACCOUNT_OPS, ADMIN_OPS, OpResult, STORE_OPS } from '@shared/services/api';
import type { AdminRole, MediaItem } from '@shared/types';

export type StoreOps = typeof STORE_OPS;
export type AccountOps = typeof ACCOUNT_OPS;
export type AdminOps = typeof ADMIN_OPS;

export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface Session {
  uid: string;
  email: string | null;
  phone: string | null;
  name: string | null;
  emailVerified: boolean;
  role: AdminRole | null;
  provider: 'password' | 'google' | 'phone' | 'demo';
}

export interface PhoneVerification {
  confirm(code: string): Promise<void>;
}

export interface AuthApi {
  onChange(cb: (session: Session | null) => void): () => void;
  signIn(email: string, password: string): Promise<void>;
  signUp(name: string, email: string, password: string): Promise<void>;
  resetPassword(email: string): Promise<void>;
  signInWithGoogle(): Promise<void>;
  startPhoneSignIn(phoneE164: string, recaptchaContainerId: string): Promise<PhoneVerification>;
  resendVerification(): Promise<void>;
  signOut(): Promise<void>;
  /** Refreshes the ID token so new custom claims (roles) take effect. */
  refresh(): Promise<void>;
  /** Preview mode only: sign in as a demo administrator with the given role. */
  demoAdmin?(role: AdminRole): Promise<void>;
}

export interface RazorpaySuccess {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export interface Api {
  mode: 'preview' | 'firebase';
  auth: AuthApi;
  store<K extends keyof StoreOps>(op: K, data?: unknown): Promise<OpResult<StoreOps, K>>;
  account<K extends keyof AccountOps>(op: K, data?: unknown): Promise<OpResult<AccountOps, K>>;
  admin<K extends keyof AdminOps>(op: K, data?: unknown): Promise<OpResult<AdminOps, K>>;
  uploadMedia(file: File, folder: 'products' | 'banners' | 'collections' | 'lookbook' | 'brand' | 'videos' | 'blog'): Promise<MediaItem>;
  /** Preview mode only: completes the labelled demo payment dialog. */
  demoPay?(providerOrderId: string, amountPaise: number, outcome: 'success' | 'failure'): Promise<RazorpaySuccess>;
  /** Preview mode only: wipes the in-browser demo database. */
  resetDemo?(): Promise<void>;
}
