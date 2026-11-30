import { z } from 'zod';
import { address, firstError, id as idSchema, newsletterRequest, profileUpdate } from '../schemas';
import { MAX_CART_LINES, MAX_LINE_QUANTITY } from '../pricing';
import type { SavedAddress } from '../types';
import { fail, randomToken, requireUser, safeEqualHex, type Actor, type ServiceContext } from './context';
import { NEWSLETTER_CONSENT } from '../content-rules';

export interface UserProfile {
  uid: string;
  name: string;
  email: string | null;
  phone: string;
  preferences: { emailOffers: boolean; whatsappUpdates: boolean; smsUpdates: boolean };
  deletionRequestedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

const DEFAULT_PREFS = { emailOffers: false, whatsappUpdates: false, smsUpdates: false };

export async function getProfile(ctx: ServiceContext, actor: Actor): Promise<{ profile: UserProfile; addresses: SavedAddress[] }> {
  requireUser(actor);
  const [profile, addresses] = await Promise.all([
    ctx.db.get<UserProfile>('users', actor.uid),
    ctx.db.query<SavedAddress>(`users/${actor.uid}/addresses`, { orderBy: [['label', 'asc']], limit: 20 }),
  ]);
  const now = ctx.now();
  const value: UserProfile = profile ?? { uid: actor.uid, name: '', email: actor.email, phone: actor.phone ?? '', preferences: DEFAULT_PREFS, deletionRequestedAt: null, createdAt: now, updatedAt: now };
  if (!profile) await ctx.db.set('users', actor.uid, value as unknown as Record<string, unknown>);
  return { profile: { ...value, email: actor.email ?? value.email }, addresses };
}

export async function saveProfile(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requireUser(actor);
  const p = profileUpdate.safeParse(raw);
  if (!p.success) fail('invalid-argument', firstError(p.error));
  await ctx.db.set('users', actor.uid, { uid: actor.uid, name: p.data.name, phone: p.data.phone || '', preferences: p.data.preferences, email: actor.email, updatedAt: ctx.now() }, { merge: true });
  return getProfile(ctx, actor);
}

const addressInput = z.object({ id: idSchema.optional(), label: z.string().trim().min(1).max(30), isDefault: z.boolean(), address });
export async function saveAddress(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requireUser(actor);
  const p = addressInput.safeParse(raw);
  if (!p.success) fail('invalid-argument', firstError(p.error));
  const col = `users/${actor.uid}/addresses`;
  const existing = await ctx.db.query<SavedAddress>(col, { limit: 21 });
  if (!p.data.id && existing.length >= 20) fail('resource-exhausted', 'You can save up to 20 addresses.');
  const id = p.data.id ?? ctx.newId().replace(/-/g, '').slice(0, 20);
  await ctx.db.transaction(async (tx) => {
    if (p.data.isDefault) for (const a of existing.filter((x) => x.isDefault && x.id !== id)) tx.update(col, a.id, { isDefault: false });
    tx.set(col, id, { ...p.data.address, label: p.data.label, isDefault: p.data.isDefault || existing.length === 0, id });
  });
  return getProfile(ctx, actor);
}

export async function deleteAddress(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requireUser(actor);
  const p = z.object({ id: idSchema }).safeParse(raw);
  if (!p.success) fail('invalid-argument', firstError(p.error));
  await ctx.db.delete(`users/${actor.uid}/addresses`, p.data.id);
  return getProfile(ctx, actor);
}

const cartItem = z.object({
  productId: idSchema, variantId: idSchema, quantity: z.number().int().min(1).max(MAX_LINE_QUANTITY), slug: z.string().max(90), name: z.string().max(140),
  image: z.string().max(500), colour: z.string().max(40), size: z.string().max(10), pricePaise: z.number().int().min(0), mrpPaise: z.number().int().min(0), addedAt: z.number().int(),
});
const syncSchema = z.object({ items: z.array(cartItem).max(MAX_CART_LINES), wishlist: z.array(idSchema).max(200), replace: z.boolean().default(false) });

/**
 * Merges the browser (guest) cart and wishlist into the account copy and returns the merged result.
 * For the same variant the larger quantity wins, so items are never silently doubled.
 */
export async function syncShopping(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requireUser(actor);
  const p = syncSchema.safeParse(raw);
  if (!p.success) fail('invalid-argument', firstError(p.error));
  return ctx.db.transaction(async (tx) => {
    const cart = await tx.get<{ items: z.infer<typeof cartItem>[] }>('carts', actor.uid);
    const wish = await tx.get<{ productIds: string[] }>('wishlists', actor.uid);
    let items = p.data.items;
    let wishlist = p.data.wishlist;
    if (!p.data.replace) {
      const map = new Map((cart?.items ?? []).map((i) => [i.variantId, i]));
      for (const i of p.data.items) {
        const cur = map.get(i.variantId);
        map.set(i.variantId, cur ? { ...cur, quantity: Math.max(cur.quantity, i.quantity) } : i);
      }
      items = [...map.values()].sort((a, b) => a.addedAt - b.addedAt).slice(-MAX_CART_LINES);
      wishlist = [...new Set([...(wish?.productIds ?? []), ...p.data.wishlist])].slice(0, 200);
    }
    tx.set('carts', actor.uid, { items, updatedAt: ctx.now() });
    tx.set('wishlists', actor.uid, { productIds: wishlist, updatedAt: ctx.now() });
    return { items, wishlist };
  });
}

export async function requestAccountDeletion(ctx: ServiceContext, actor: Actor) {
  requireUser(actor);
  const now = ctx.now();
  await ctx.db.transaction(async (tx) => {
    tx.set('users', actor.uid, { deletionRequestedAt: now, updatedAt: now }, { merge: true });
    tx.set('deletionRequests', actor.uid, { uid: actor.uid, requestedAt: now, state: 'pending' });
  });
  return { requestedAt: now };
}

export interface NewsletterSubscriber {
  email: string;
  state: 'subscribed' | 'unsubscribed';
  consentText: string;
  consentVersion: string;
  consentAt: number;
  source: string;
  unsubscribeToken: string;
  unsubscribedAt?: number;
}

/**
 * Stores a newsletter subscription with the exact consent wording, its version and timestamp.
 * The document id is a hash of the email, so repeated sign-ups never create duplicates.
 */
export async function subscribeNewsletter(ctx: ServiceContext, raw: unknown) {
  const p = newsletterRequest.safeParse(raw);
  if (!p.success) fail('invalid-argument', firstError(p.error));
  const key = (await ctx.sha256(p.data.email)).slice(0, 40);
  return ctx.db.transaction(async (tx) => {
    const existing = await tx.get<NewsletterSubscriber>('newsletterSubscribers', key);
    if (existing?.state === 'subscribed') return { ok: true, alreadySubscribed: true };
    const record: NewsletterSubscriber = {
      email: p.data.email, state: 'subscribed', consentText: NEWSLETTER_CONSENT.text, consentVersion: NEWSLETTER_CONSENT.version,
      consentAt: ctx.now(), source: p.data.source, unsubscribeToken: existing?.unsubscribeToken ?? randomToken(16),
    };
    tx.set('newsletterSubscribers', key, record as unknown as Record<string, unknown>);
    return { ok: true, alreadySubscribed: false };
  });
}

const unsubscribeSchema = z.object({ id: z.string().regex(/^[a-f0-9]{40}$/), token: z.string().regex(/^[a-f0-9]{32}$/) });

/** One-click unsubscribe from the link in marketing emails (`/unsubscribe?id=…&token=…`). */
export async function unsubscribeNewsletter(ctx: ServiceContext, raw: unknown) {
  const p = unsubscribeSchema.safeParse(raw);
  if (!p.success) fail('invalid-argument', 'This unsubscribe link is not valid.');
  return ctx.db.transaction(async (tx) => {
    const sub = await tx.get<NewsletterSubscriber>('newsletterSubscribers', p.data.id);
    if (!sub || !safeEqualHex(sub.unsubscribeToken, p.data.token)) fail('not-found', 'This unsubscribe link is not valid.');
    if (sub.state !== 'unsubscribed') tx.update('newsletterSubscribers', p.data.id, { state: 'unsubscribed', unsubscribedAt: ctx.now() });
    return { ok: true };
  });
}
