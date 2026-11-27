import type { Db } from './db';
import { mergeSettings } from '../settings';
import type { AdminRole, FulfilmentStatus, Order, Paise, Serviceability, StoreSettings } from '../types';
import { can, type Permission } from '../roles';

export interface Actor {
  uid: string | null;
  email: string | null;
  emailVerified: boolean;
  phone: string | null;
  role: AdminRole | null;
  /** Hashed client identifier for rate limiting / logs (never raw IP). */
  clientKey?: string;
}

export const ANONYMOUS: Actor = { uid: null, email: null, emailVerified: false, phone: null, role: null };

export interface ProviderPayment {
  id: string;
  orderId: string;
  status: 'created' | 'authorized' | 'captured' | 'failed' | 'refunded';
  amountPaise: Paise;
  method: string;
}

export interface PaymentProvider {
  readonly name: 'razorpay' | 'demo';
  readonly testMode: boolean;
  createOrder(input: { amountPaise: Paise; receipt: string; notes: Record<string, string> }): Promise<{ providerOrderId: string }>;
  verifyCheckoutSignature(input: { providerOrderId: string; paymentId: string; signature: string }): Promise<boolean>;
  fetchPayment(paymentId: string): Promise<ProviderPayment>;
  refund(input: { paymentId: string; amountPaise: Paise; notes: Record<string, string> }): Promise<{ refundId: string; status: 'pending' | 'processed' }>;
  publicKeyId(): string;
}

export interface ShipmentResult {
  provider: string;
  awb: string;
  courier: string;
  trackingUrl: string;
  labelUrl: string;
  estimatedDelivery: string;
}

export interface ShippingProvider {
  readonly name: 'shiprocket' | 'manual';
  serviceability(pin: string, opts: { weightGrams: number; cod: boolean; declaredValuePaise: Paise }, settings: StoreSettings): Promise<Serviceability & { shippingPaise: Paise | null }>;
  createShipment(order: Order): Promise<ShipmentResult>;
  cancelShipment(awb: string): Promise<void>;
  track(awb: string): Promise<{ status: FulfilmentStatus; description: string } | null>;
}

export interface ServiceContext {
  db: Db;
  now(): number;
  newId(): string;
  sha256(input: string): Promise<string>;
  payments: PaymentProvider;
  shipping: ShippingProvider;
  /** Called for admin role changes (sets Firebase custom claims in production). */
  setRoleClaim?(uid: string, role: AdminRole | null): Promise<void>;
  /** Resolve a user id by email (Firebase Auth lookup in production). */
  findUserByEmail?(email: string): Promise<{ uid: string; emailVerified: boolean } | null>;
  devData?: boolean;
}

export class ServiceError extends Error {
  constructor(
    readonly code: 'invalid-argument' | 'not-found' | 'permission-denied' | 'unauthenticated' | 'failed-precondition' | 'already-exists' | 'resource-exhausted' | 'aborted' | 'unavailable' | 'internal',
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ServiceError';
  }
}

export function fail(code: ServiceError['code'], message: string, details?: Record<string, unknown>): never {
  throw new ServiceError(code, message, details);
}

export function requirePermission(actor: Actor, permission: Permission): asserts actor is Actor & { uid: string; role: AdminRole } {
  if (!actor.uid) fail('unauthenticated', 'Please sign in.');
  if (!can(actor.role, permission)) fail('permission-denied', 'You do not have access to this action.');
}

export function requireUser(actor: Actor): asserts actor is Actor & { uid: string } {
  if (!actor.uid) fail('unauthenticated', 'Please sign in.');
}

export async function loadSettings(db: Db): Promise<StoreSettings> {
  const stored = await db.get<Partial<StoreSettings>>('settings', 'store');
  return mergeSettings(stored ?? undefined);
}

export async function webSha256(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Constant-time comparison of two hex strings. */
export function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export function orderNumber(now: number): string {
  const d = new Date(now + 330 * 60_000); // IST for the human-readable prefix
  const yymm = `${String(d.getUTCFullYear()).slice(2)}${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return `SC-${yymm}${[...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join('')}`;
}

export function randomToken(bytes = 24): string {
  return [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function audit(ctx: ServiceContext, actor: Actor, action: string, target: string, details: Record<string, unknown> = {}): Promise<void> {
  await ctx.db.create('auditLogs', ctx.newId(), { at: ctx.now(), actorUid: actor.uid, actorEmail: actor.email, role: actor.role, action, target, details });
}
