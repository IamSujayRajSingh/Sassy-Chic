import { applyStock, sellable, StockError } from '../inventory';
import { normaliseCouponCode, priceCart, quoteHasProblems, type PricedLineInput } from '../pricing';
import { placeOrderRequest, quoteRequest, pin as pinSchema, firstError } from '../schemas';
import type { Address, CartLine, Coupon, Order, OrderLineSnapshot, Product, ProductVariant, Quote, StoreSettings } from '../types';
import type { Tx } from './db';
import { fail, loadSettings, orderNumber, randomToken, type Actor, type ServiceContext } from './context';
import { returnPolicySnapshot } from '../settings';
import { enqueueNotification } from './notifications';

type Reader = Pick<Tx, 'getMany' | 'get'>;
export interface CustomerStats { orderCount: number; lifetimePaise: number; lastOrderAt?: number }
interface Redemption { count: number; orderIds: string[] }

export interface LoadedLines {
  inputs: PricedLineInput[];
  variants: ProductVariant[];
  products: Map<string, Product>;
}

/** Reads authoritative product/variant data for cart lines. Unknown or unpublished items are rejected. */
export async function loadLines(reader: Reader, lines: CartLine[]): Promise<LoadedLines> {
  const merged = new Map<string, CartLine>();
  for (const l of lines) {
    const cur = merged.get(l.variantId);
    merged.set(l.variantId, cur ? { ...cur, quantity: cur.quantity + l.quantity } : { ...l });
  }
  const unique = [...merged.values()];
  const variants = await reader.getMany<ProductVariant>('productVariants', unique.map((l) => l.variantId));
  const productIds = [...new Set(unique.map((l) => l.productId))];
  const productDocs = await reader.getMany<Product>('products', productIds);
  const products = new Map(productDocs.filter((p): p is Product => !!p).map((p) => [p.id, p]));
  const inputs: PricedLineInput[] = [];
  const found: ProductVariant[] = [];
  unique.forEach((line, i) => {
    const v = variants[i];
    const p = products.get(line.productId);
    if (!v || !p || v.productId !== p.id) fail('invalid-argument', 'An item in your bag is no longer available.', { variantId: line.variantId });
    found.push(v);
    const image = (v.media[0] ?? p.media.find((m) => m.colour === v.colour) ?? p.media[0])?.url ?? '';
    inputs.push({
      productId: p.id, variantId: v.id, sku: v.sku, name: p.name, colour: v.colour, size: v.size, image,
      categoryId: p.categoryId, collectionIds: p.collectionIds, quantity: line.quantity,
      unitPricePaise: v.sellingPricePaise, unitMrpPaise: v.mrpPaise, sellable: sellable(v),
      purchasable: p.status === 'published' && v.status === 'active', lowStockThreshold: v.lowStockThreshold,
    });
  });
  return { inputs, variants: found, products };
}

export async function customerKey(ctx: ServiceContext, actor: Actor, email?: string | null): Promise<string | null> {
  if (actor.uid) return `u_${actor.uid}`;
  if (email) return `e_${(await ctx.sha256(email.trim().toLowerCase())).slice(0, 40)}`;
  return null;
}

async function couponContext(reader: Reader, code: string | null, key: string | null, now: number) {
  if (!code) {
    const stats = key ? await reader.get<CustomerStats>('customerStats', key) : null;
    return { coupon: null, redemption: null, stats, ctx: { now, priorOrders: stats?.orderCount ?? 0, priorRedemptions: 0 } };
  }
  const [coupon, redemption, stats] = await Promise.all([
    reader.get<Coupon>('coupons', code),
    key ? reader.get<Redemption>('couponRedemptions', `${code}_${key}`) : Promise.resolve(null),
    key ? reader.get<CustomerStats>('customerStats', key) : Promise.resolve(null),
  ]);
  return { coupon, redemption, stats, ctx: { now, priorOrders: stats?.orderCount ?? 0, priorRedemptions: redemption?.count ?? 0 } };
}

async function totalWeight(inputs: PricedLineInput[], variants: ProductVariant[]): Promise<number> {
  return inputs.reduce((g, l, i) => g + (variants[i]?.weightGrams ?? 400) * l.quantity, 0);
}

export async function serviceability(ctx: ServiceContext, rawPin: unknown, opts?: { weightGrams?: number; cod?: boolean; valuePaise?: number }) {
  const parsed = pinSchema.safeParse(rawPin);
  if (!parsed.success) fail('invalid-argument', firstError(parsed.error));
  const settings = await loadSettings(ctx.db);
  return ctx.shipping.serviceability(parsed.data, { weightGrams: opts?.weightGrams ?? 500, cod: opts?.cod ?? false, declaredValuePaise: opts?.valuePaise ?? 0 }, settings);
}

export async function quote(ctx: ServiceContext, actor: Actor, raw: unknown): Promise<Quote> {
  const parsed = quoteRequest.safeParse(raw);
  if (!parsed.success) fail('invalid-argument', firstError(parsed.error));
  const input = parsed.data;
  const settings = await loadSettings(ctx.db);
  const loaded = await loadLines(ctx.db, input.lines);
  const code = input.couponCode ? normaliseCouponCode(input.couponCode) : null;
  const key = await customerKey(ctx, actor, input.email);
  const cc = await couponContext(ctx.db, code, key, ctx.now());
  let providerShipping: number | null = null;
  let codServiceable: boolean | null = null;
  if (input.pin) {
    const s = await ctx.shipping.serviceability(input.pin, { weightGrams: await totalWeight(loaded.inputs, loaded.variants), cod: input.paymentMethod === 'cod', declaredValuePaise: 0 }, settings);
    if (!s.serviceable) fail('failed-precondition', s.message || 'We do not deliver to this PIN code yet.');
    providerShipping = s.shippingPaise;
    codServiceable = s.codAvailable;
  }
  return priceCart(loaded.inputs, settings, { coupon: cc.coupon, couponCode: code, couponContext: cc.ctx, paymentMethod: input.paymentMethod ?? null, providerShippingPaise: providerShipping, codServiceable });
}

export interface PlaceOrderResult {
  orderId: string;
  orderNumber: string;
  totalPaise: number;
  paymentMethod: 'razorpay' | 'cod';
  /** Returned once for guest orders; required to view the order without signing in. */
  guestToken: string | null;
}

function snapshotLines(q: Quote, products: Map<string, Product>): OrderLineSnapshot[] {
  return q.lines.map((l) => ({
    productId: l.productId, variantId: l.variantId, sku: l.sku, name: l.name, colour: l.colour, size: l.size, image: l.image,
    hsnCode: products.get(l.productId)?.hsnCode ?? '', quantity: l.quantity, unitPricePaise: l.unitPricePaise, unitMrpPaise: l.unitMrpPaise,
    lineTotalPaise: l.lineTotalPaise, discountPaise: l.discountPaise, taxRatePercent: l.taxRatePercent, taxPaise: l.taxPaise,
  }));
}

export async function placeOrder(ctx: ServiceContext, actor: Actor, raw: unknown): Promise<PlaceOrderResult> {
  const parsed = placeOrderRequest.safeParse(raw);
  if (!parsed.success) fail('invalid-argument', firstError(parsed.error));
  const input = parsed.data;
  const now = ctx.now();
  const ownerKey = (await customerKey(ctx, actor, input.customer.email)) as string;
  const orderId = `o_${(await ctx.sha256(`${ownerKey}|${input.idempotencyKey}`)).slice(0, 26)}`;
  const fingerprint = await ctx.sha256(JSON.stringify({ l: input.lines, c: input.couponCode ?? null, m: input.paymentMethod, s: input.shippingAddress, e: input.customer.email }));

  // Idempotency: a retried request returns the original order.
  const existing = await ctx.db.get<Order & { fingerprint: string }>('orders', orderId);
  if (existing) {
    if (existing.fingerprint !== fingerprint) fail('already-exists', 'This checkout was already submitted with different details. Please refresh and try again.');
    return { orderId, orderNumber: existing.number, totalPaise: existing.totalPaise, paymentMethod: existing.paymentMethod, guestToken: null };
  }

  const settings = await loadSettings(ctx.db);
  const shipping = await ctx.shipping.serviceability(input.shippingAddress.pin, { weightGrams: 500, cod: input.paymentMethod === 'cod', declaredValuePaise: input.expectedTotalPaise }, settings);
  if (!shipping.serviceable) fail('failed-precondition', shipping.message || 'We do not deliver to this PIN code yet.');

  const code = input.couponCode ? normaliseCouponCode(input.couponCode) : null;
  const guestToken = actor.uid ? null : randomToken();
  const guestTokenHash = guestToken ? await ctx.sha256(guestToken) : null;
  const number = orderNumber(now);
  const billing: Address = input.billingSameAsShipping || !input.billingAddress ? input.shippingAddress : input.billingAddress;

  const result = await ctx.db.transaction(async (tx) => {
    if (await tx.get('orders', orderId)) fail('already-exists', 'This order is already being processed.');
    const loaded = await loadLines(tx, input.lines);
    const cc = await couponContext(tx, code, ownerKey, now);
    const q = priceCart(loaded.inputs, settings, {
      coupon: cc.coupon, couponCode: code, couponContext: cc.ctx, paymentMethod: input.paymentMethod,
      providerShippingPaise: shipping.shippingPaise, codServiceable: shipping.codAvailable,
    });
    if (quoteHasProblems(q)) fail('failed-precondition', 'Some items in your bag are no longer available in the requested quantity.', { quote: q });
    if (code && !q.couponCode) fail('failed-precondition', q.couponMessage ?? 'This code cannot be applied.', { quote: q });
    if (q.totalPaise !== input.expectedTotalPaise) fail('aborted', 'Prices or charges have changed. Please review your updated total.', { quote: q });
    if (input.paymentMethod === 'cod' && !q.codAllowed) fail('failed-precondition', q.codReason ?? 'Cash on delivery is not available for this order.');

    const isCod = input.paymentMethod === 'cod';
    const action = isCod ? 'commit_direct' : 'reserve';
    // Stock: reserve for prepaid (released on expiry), commit immediately for accepted COD orders.
    q.lines.forEach((line, i) => {
      const v = loaded.variants[i] as ProductVariant;
      let next;
      try {
        next = applyStock(v, action, line.quantity);
      } catch (e) {
        if (e instanceof StockError) fail('failed-precondition', `${line.name} (${line.size}) is no longer available in that quantity.`, { quote: q });
        throw e;
      }
      tx.update('productVariants', v.id, { availableStock: next.availableStock, reservedStock: next.reservedStock, updatedAt: now });
      tx.create('inventoryMovements', `${orderId}_${v.id}_${action}`, { variantId: v.id, sku: v.sku, productId: v.productId, orderId, action, quantity: line.quantity, delta: isCod ? -line.quantity : 0, reason: isCod ? 'cod_order' : 'checkout_reservation', actor: actor.uid ?? 'guest', at: now });
    });

    // Coupon redemption counted atomically with the order.
    if (q.couponCode && cc.coupon) {
      const redemptionId = `${q.couponCode}_${ownerKey}`;
      const prior = cc.redemption;
      tx.set('couponRedemptions', redemptionId, { code: q.couponCode, customerKey: ownerKey, count: (prior?.count ?? 0) + 1, orderIds: [...(prior?.orderIds ?? []), orderId].slice(-20), updatedAt: now });
      tx.update('coupons', q.couponCode, { usedCount: cc.coupon.usedCount + 1 });
    }

    const expiresAt = now + settings.reservationMinutes * 60_000;
    if (!isCod) {
      tx.create('inventoryReservations', orderId, { orderId, state: 'active', expiresAt, lines: q.lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity })), createdAt: now });
    }

    const order: Order & { fingerprint: string; customerKey: string; couponRedemptionId: string | null } = {
      id: orderId, number, uid: actor.uid, guestTokenHash, customer: input.customer,
      shippingAddress: input.shippingAddress, billingAddress: billing, lines: snapshotLines(q, loaded.products),
      coupon: q.couponCode ? { code: q.couponCode, discountPaise: q.couponDiscountPaise } : null,
      subtotalPaise: q.subtotalPaise, mrpTotalPaise: q.mrpTotalPaise, shippingPaise: q.shippingPaise, codFeePaise: q.codFeePaise,
      taxPaise: q.taxPaise, totalPaise: q.totalPaise, refundedPaise: 0, paymentMethod: input.paymentMethod,
      orderStatus: isCod ? 'placed' : 'pending_payment', paymentStatus: isCod ? 'cod_pending' : 'pending', fulfilmentStatus: 'unfulfilled',
      shipment: null, razorpayOrderId: null, attribution: input.attribution, consent: input.consent,
      history: [{ at: now, type: 'order', status: isCod ? 'placed' : 'pending_payment', note: isCod ? 'Cash on delivery order placed' : 'Awaiting online payment', actor: actor.uid ?? 'customer' }],
      reservationExpiresAt: isCod ? null : expiresAt, purchaseEventSent: false, idempotencyKey: input.idempotencyKey,
      returnPolicy: returnPolicySnapshot(settings),
      createdAt: now, updatedAt: now, fingerprint, customerKey: ownerKey, couponRedemptionId: q.couponCode ? `${q.couponCode}_${ownerKey}` : null,
      ...(ctx.devData ? { devData: true } : {}),
    };
    tx.create('orders', orderId, order as unknown as Record<string, unknown>);
    tx.create('orderNumbers', number, { orderId });

    if (isCod) {
      recordSale(tx, order, loaded.products, cc.stats, now);
      enqueueNotification(tx, ctx, order, 'order_confirmation');
    }
    return { orderId, orderNumber: number, totalPaise: q.totalPaise, paymentMethod: input.paymentMethod, guestToken };
  });
  return result;
}

/**
 * Updates sales counters and customer stats when an order becomes a sale.
 * Pure writes: callers must have read `products` and `stats` earlier in the same transaction.
 */
export function recordSale(tx: Tx, order: Pick<Order, 'lines' | 'totalPaise'> & { customerKey?: string }, products: Map<string, Product>, stats: CustomerStats | null, now: number): void {
  const qty = new Map<string, number>();
  for (const l of order.lines) qty.set(l.productId, (qty.get(l.productId) ?? 0) + l.quantity);
  for (const [productId, q] of qty) {
    const p = products.get(productId);
    if (p) tx.update('products', p.id, { salesCount: (p.salesCount || 0) + q });
  }
  if (order.customerKey) {
    tx.set('customerStats', order.customerKey, { orderCount: (stats?.orderCount ?? 0) + 1, lifetimePaise: (stats?.lifetimePaise ?? 0) + order.totalPaise, lastOrderAt: now });
  }
}

export function settingsForDisplay(s: StoreSettings) {
  return { freeShippingThresholdPaise: s.freeShippingThresholdPaise, standardShippingPaise: s.standardShippingPaise };
}
