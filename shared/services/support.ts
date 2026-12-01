import { z } from 'zod';
import { firstError, questionRequest } from '../schemas';
import { DEFAULT_SUPPORT, mergeSupport, SUPPORT_ACTIONS } from '../support';
import type { ProductQuestion, PublicProduct, SupportSettings } from '../types';
import { audit, fail, requirePermission, type Actor, type ServiceContext } from './context';

/* ---------------- Product questions & support messages (revision 3) ---------------- */

/** Minimum time a genuine shopper takes to fill the form; faster submissions are treated as automated. */
const MIN_FORM_MS = 2500;

/**
 * Stores a shopper's product question (or a general support message from the assistant).
 * Spam controls: honeypot field, minimum fill time, link limit, per-client rate limit (Functions) and
 * de-duplication (the same person asking the same question about the same product creates one record).
 * Contact details are stored for staff only — `productQuestions` is never readable from browsers.
 */
export async function askQuestion(ctx: ServiceContext, actor: Actor, raw: unknown) {
  const p = questionRequest.safeParse(raw);
  if (!p.success) fail('invalid-argument', firstError(p.error));
  const input = p.data;
  // Automated submissions get the normal response but nothing is stored.
  if (input.website || (input.elapsedMs !== undefined && input.elapsedMs < MIN_FORM_MS)) return { ok: true };

  let product: PublicProduct | null = null;
  let variantLabel = '';
  if (input.productId) {
    product = await ctx.db.get<PublicProduct>('publicProducts', input.productId);
    if (!product) fail('invalid-argument', 'This product is no longer available.');
    if (input.variantId) {
      const v = product.variants.find((x) => x.id === input.variantId);
      if (!v) fail('invalid-argument', 'Please choose a valid colour and size.');
      variantLabel = `${v.colour} / ${v.size} (${v.sku})`;
    }
  }
  const normalised = input.question.toLowerCase().replace(/\s+/g, ' ').trim();
  const id = `q_${(await ctx.sha256(`${input.email}|${input.productId}|${normalised}`)).slice(0, 30)}`;
  const now = ctx.now();
  return ctx.db.transaction(async (tx) => {
    const existing = await tx.get<ProductQuestion>('productQuestions', id);
    if (existing) return { ok: true };
    const record: ProductQuestion = {
      id, name: input.name, email: input.email, phone: input.phone ?? '', question: input.question,
      productId: product?.id ?? '', productName: product?.name ?? '', productSlug: product?.slug ?? '',
      variantId: variantLabel ? input.variantId : '', variantLabel,
      source: input.source, status: 'open', note: '', uid: actor.uid, createdAt: now, updatedAt: now, resolvedAt: null, resolvedBy: null,
    };
    tx.create('productQuestions', id, record as unknown as Record<string, unknown>);
    return { ok: true };
  });
}

export async function listQuestions(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'customers:read');
  const { status } = z.object({ status: z.enum(['', 'open', 'resolved']).default('open') }).parse(raw ?? {});
  const where: [string, '==', unknown][] = status ? [['status', '==', status]] : [];
  return ctx.db.query<ProductQuestion>('productQuestions', { where, orderBy: [['createdAt', 'desc']], limit: 300 });
}

/** Marks a question open/resolved and keeps an internal note. Replies go out through the store's own email/WhatsApp. */
export async function updateQuestion(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'customers:write');
  const p = z.object({ id: z.string().regex(/^q_[a-f0-9]{30}$/), status: z.enum(['open', 'resolved']), note: z.string().trim().max(1000).default('') }).parse(raw);
  const now = ctx.now();
  await ctx.db.transaction(async (tx) => {
    const q = await tx.get<ProductQuestion>('productQuestions', p.id);
    if (!q) fail('not-found', 'Question not found.');
    tx.update('productQuestions', p.id, {
      status: p.status, note: p.note, updatedAt: now,
      resolvedAt: p.status === 'resolved' ? (q.resolvedAt ?? now) : null,
      resolvedBy: p.status === 'resolved' ? (actor.email ?? actor.uid) : null,
    });
  });
  await audit(ctx, actor, `question.${p.status}`, p.id);
  return { ok: true };
}

/* ---------------- Support assistant settings ---------------- */

export async function getSupportAdmin(ctx: ServiceContext, actor: Actor): Promise<SupportSettings> {
  requirePermission(actor, 'content:write');
  return mergeSupport(await ctx.db.get<Partial<SupportSettings>>('settings', 'support'));
}

const pathOrHttps = (max: number) => z.string().trim().max(max).refine((u) => !u || u.startsWith('/') || u.startsWith('https://'), 'Links must start with / or https://');
const supportSchema = z.object({
  enabled: z.boolean(),
  name: z.string().trim().min(2).max(40),
  logoUrl: z.string().trim().max(1_600_000).refine((u) => !u || (u.length <= 1000 && (u.startsWith('/') || u.startsWith('https://'))) || /^data:image\/(png|jpeg|webp|avif);base64,/.test(u), 'Use an https or site-relative image URL'),
  welcomeMessage: z.string().trim().min(2).max(200),
  quickActions: z.array(z.object({ id: z.enum(SUPPORT_ACTIONS.map((a) => a.id) as [SupportSettings['quickActions'][number]['id'], ...SupportSettings['quickActions'][number]['id'][]]), label: z.string().trim().min(2).max(40), enabled: z.boolean() })).max(SUPPORT_ACTIONS.length),
  faqs: z.array(z.object({
    id: z.string().regex(/^[a-z0-9-]{1,40}$/), question: z.string().trim().min(3).max(160), answer: z.string().trim().min(3).max(1200),
    keywords: z.array(z.string().trim().max(30)).max(12), href: pathOrHttps(300).optional(), enabled: z.boolean(),
  })).max(40),
  email: z.union([z.literal(''), z.string().trim().toLowerCase().max(120).pipe(z.email('Enter a valid support email'))]),
  phone: z.string().trim().max(20),
  whatsapp: z.string().trim().max(20).refine((v) => !v || /^\+?[0-9 ]{8,16}$/.test(v), 'WhatsApp: digits with country code, e.g. +91 98…'),
  hours: z.string().trim().max(80),
  escalationUrl: pathOrHttps(300),
});

export async function saveSupport(ctx: ServiceContext, actor: Actor, raw: unknown) {
  requirePermission(actor, 'content:write');
  const p = supportSchema.safeParse(raw);
  if (!p.success) fail('invalid-argument', firstError(p.error));
  await ctx.db.set('settings', 'support', p.data as unknown as Record<string, unknown>);
  await audit(ctx, actor, 'content.support', 'support', { enabled: p.data.enabled, faqs: p.data.faqs.length });
  return { ok: true };
}

export { DEFAULT_SUPPORT };
