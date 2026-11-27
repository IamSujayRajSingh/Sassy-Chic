import { describe, expect, it } from 'vitest';
import { allocate, discountPercent, formatINR, includedTax, percentOf, rupeesToPaise } from '../../shared/money';
import { applyFilters, emptyFilters, filtersToParams, matchesQuery, paginate, parseFilters, searchTokens, slugify, sortProducts } from '../../shared/catalogue';
import { applyStock, StockError } from '../../shared/inventory';
import { canTransition, FULFILMENT_TRANSITIONS, ORDER_TRANSITIONS, orderStatusForFulfilment, PAYMENT_TRANSITIONS } from '../../shared/order-state';
import { evaluateCoupon, priceCart, taxRateFor, type PricedLineInput } from '../../shared/pricing';
import { renderMarkdown } from '../../shared/markdown';
import { can } from '../../shared/roles';
import { address, phone, placeOrderRequest } from '../../shared/schemas';
import { DEFAULT_SETTINGS, businessDate, qrVisible, startOfBusinessDay } from '../../shared/settings';
import { samplePublicProducts, SAMPLE_PRODUCTS, SAMPLE_VARIANTS } from '../../shared/sample-data';
import type { Coupon } from '../../shared/types';
import { mergeCarts, type CartItem } from '../../src/stores/cart';

describe('money', () => {
  it('formats paise as INR', () => {
    expect(formatINR(329900)).toBe('₹3,299');
    expect(formatINR(12345)).toBe('₹123.45');
    expect(() => formatINR(1.5)).toThrow();
  });
  it('converts and computes without floating point drift', () => {
    expect(rupeesToPaise('₹1,299.99')).toBe(129999);
    expect(percentOf(179900, 10)).toBe(17990);
    expect(discountPercent(329900, 429900)).toBe(23);
    expect(allocate(1001, [1, 1, 1]).reduce((a, b) => a + b, 0)).toBe(1001);
    expect(includedTax(105000, 5)).toBe(5000);
  });
});

describe('catalogue filters and search', () => {
  const products = samplePublicProducts();
  it('parses URL filters safely', () => {
    const f = parseFilters(new URLSearchParams('category=tops-shirts,<script>&size=m&sort=price-asc&page=999&price=under-2000,bogus'));
    expect(f.category).toEqual(['tops-shirts']);
    expect(f.size).toEqual(['M']);
    expect(f.sort).toBe('price-asc');
    expect(f.page).toBe(100);
    expect(f.price).toEqual(['under-2000']);
    expect(filtersToParams(f).get('category')).toBe('tops-shirts');
  });
  it('filters by category, colour, size, price and availability', () => {
    const tops = applyFilters(products, { ...emptyFilters(), category: ['tops-shirts'] });
    expect(tops).toHaveLength(4);
    const navy = applyFilters(products, { ...emptyFilters(), colour: ['navy'] });
    expect(navy.every((p) => p.colours.some((c) => c.name === 'Navy'))).toBe(true);
    const cheap = applyFilters(products, { ...emptyFilters(), price: ['under-2000'] });
    expect(cheap.every((p) => p.sellingPricePaise < 200000)).toBe(true);
    const inStock = applyFilters(products, { ...emptyFilters(), availability: 'in_stock' });
    expect(inStock.every((p) => p.variants.some((v) => v.availability !== 'out_of_stock'))).toBe(true);
  });
  it('sorts and paginates', () => {
    const asc = sortProducts(products, 'price-asc');
    expect(asc[0]!.sellingPricePaise).toBeLessThanOrEqual(asc[asc.length - 1]!.sellingPricePaise);
    const page = paginate(products, { ...emptyFilters(), page: 2 });
    expect(page.total).toBe(16);
    expect(page.products).toHaveLength(4);
    expect(page.pageCount).toBe(2);
  });
  it('supports prefix and SKU search', () => {
    const tokens = searchTokens({ name: 'Satin Cowl Neck Top', skus: ['SC-TOP-01-BLU-XS'] });
    expect(matchesQuery({ searchTokens: tokens }, 'sat cow')).toBe(true);
    expect(matchesQuery({ searchTokens: tokens }, 'sc-top-01-blu-xs')).toBe(true);
    expect(matchesQuery({ searchTokens: tokens }, 'denim')).toBe(false);
    expect(slugify('Co-ord Sets & More!')).toBe('co-ord-sets-and-more');
  });
});

describe('inventory arithmetic', () => {
  it('reserves, commits and releases within invariants', () => {
    let s = { availableStock: 3, reservedStock: 0 };
    s = applyStock(s, 'reserve', 2);
    expect(s).toEqual({ availableStock: 3, reservedStock: 2 });
    expect(() => applyStock(s, 'reserve', 2)).toThrow(StockError);
    s = applyStock(s, 'commit', 1);
    expect(s).toEqual({ availableStock: 2, reservedStock: 1 });
    s = applyStock(s, 'release', 1);
    expect(s).toEqual({ availableStock: 2, reservedStock: 0 });
    expect(() => applyStock({ availableStock: 2, reservedStock: 2 }, 'adjust', -1)).toThrow(StockError);
  });
});

describe('order state machines', () => {
  it('allows only valid transitions', () => {
    expect(canTransition(ORDER_TRANSITIONS, 'placed', 'confirmed')).toBe(true);
    expect(canTransition(ORDER_TRANSITIONS, 'delivered', 'processing')).toBe(false);
    expect(canTransition(PAYMENT_TRANSITIONS, 'refunded', 'paid')).toBe(false);
    expect(canTransition(FULFILMENT_TRANSITIONS, 'unfulfilled', 'delivered')).toBe(false);
    expect(orderStatusForFulfilment('processing', 'in_transit')).toBe('shipped');
  });
});

describe('pricing', () => {
  const line = (over: Partial<PricedLineInput> = {}): PricedLineInput => ({
    productId: 'p', variantId: 'v', sku: 'S', name: 'N', colour: 'Navy', size: 'M', image: '', categoryId: 'tops-shirts', collectionIds: [], quantity: 1,
    unitPricePaise: 179900, unitMrpPaise: 249900, sellable: 5, purchasable: true, lowStockThreshold: 2, ...over,
  });
  const coupon: Coupon = { code: 'TEN', description: '', type: 'percent', value: 10, maxDiscountPaise: null, minOrderPaise: 0, productIds: [], collectionIds: [], categoryIds: [], firstOrderOnly: false, usageLimit: 1, perCustomerLimit: null, usedCount: 0, startsAt: null, endsAt: null, active: true };
  const ctx = { now: 1000, priorOrders: 0, priorRedemptions: 0 };

  it('applies free shipping threshold after discounts', () => {
    const q = priceCart([line({ unitPricePaise: 299900 })], DEFAULT_SETTINGS, { coupon, couponCode: 'TEN', couponContext: ctx, paymentMethod: null, providerShippingPaise: null, codServiceable: null });
    expect(q.couponDiscountPaise).toBe(29990);
    expect(q.shippingPaise).toBe(DEFAULT_SETTINGS.standardShippingPaise); // 2,699.10 after discount < 2,999
    expect(q.totalPaise).toBe(299900 - 29990 + 14900);
  });
  it('validates coupon limits, expiry, scope and first-order rules', () => {
    expect(evaluateCoupon({ ...coupon, usedCount: 1 }, [line()], ctx)).toMatchObject({ ok: false });
    expect(evaluateCoupon({ ...coupon, endsAt: 10 }, [line()], ctx)).toMatchObject({ ok: false });
    expect(evaluateCoupon({ ...coupon, categoryIds: ['winterwear'] }, [line()], ctx)).toMatchObject({ ok: false });
    expect(evaluateCoupon({ ...coupon, firstOrderOnly: true }, [line()], { ...ctx, priorOrders: 1 })).toMatchObject({ ok: false });
    expect(evaluateCoupon({ ...coupon, type: 'fixed', value: 50000, minOrderPaise: 500000 }, [line()], ctx)).toMatchObject({ ok: false });
    expect(evaluateCoupon({ ...coupon, maxDiscountPaise: 5000 }, [line()], ctx)).toMatchObject({ ok: true, discountPaise: 5000 });
  });
  it('blocks COD above the limit and flags stock problems', () => {
    const q = priceCart([line({ unitPricePaise: 600000, quantity: 2, sellable: 1 })], DEFAULT_SETTINGS, { coupon: null, couponCode: null, couponContext: ctx, paymentMethod: 'cod', providerShippingPaise: null, codServiceable: true });
    expect(q.codAllowed).toBe(false);
    expect(q.lines[0]?.problem).toBe('insufficient_stock');
  });
  it('uses configurable GST slabs on tax-inclusive prices', () => {
    expect(taxRateFor(249900, DEFAULT_SETTINGS.taxSlabs)).toBe(5);
    expect(taxRateFor(329900, DEFAULT_SETTINGS.taxSlabs)).toBe(18);
  });
});

describe('validation, roles, content safety', () => {
  it('validates Indian phone numbers, PIN codes and addresses', () => {
    expect(phone.parse('+91 98765 43210')).toBe('9876543210');
    expect(phone.safeParse('12345').success).toBe(false);
    expect(address.safeParse({ name: 'A B', phone: '9876543210', line1: 'x', city: 'Pune', state: 'Maharashtra', pin: '012345' }).success).toBe(false);
  });
  it('rejects unknown attribution keys', () => {
    const r = placeOrderRequest.shape.attribution.safeParse({ utm_source: 'ig', password: 'x' });
    expect(r.success).toBe(false);
  });
  it('enforces least privilege', () => {
    expect(can('content_manager', 'orders:refund')).toBe(false);
    expect(can('order_manager', 'orders:refund')).toBe(true);
    expect(can('store_manager', 'team:write')).toBe(false);
    expect(can(null, 'dashboard:read')).toBe(false);
  });
  it('escapes HTML in admin-managed markdown', () => {
    const html = renderMarkdown('## Hi <script>alert(1)</script>\n\n[x](javascript:alert(1)) [ok](/about) **b**');
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('<a href="/about">ok</a>');
    expect(html).toContain('<strong>b</strong>');
  });
  it('shows the QR card only with an image and an https destination', () => {
    expect(qrVisible({ enabled: true, imageUrl: '/qr.png', destinationUrl: '', caption: '' })).toBe(false);
    expect(qrVisible({ enabled: true, imageUrl: '/qr.png', destinationUrl: 'javascript:alert(1)', caption: '' })).toBe(false);
    expect(qrVisible({ enabled: true, imageUrl: '/qr.png', destinationUrl: 'https://example.com', caption: '' })).toBe(true);
  });
  it('reports business dates in Asia/Kolkata', () => {
    const lateUtc = Date.UTC(2026, 10, 26, 20, 0); // 01:30 IST on 27 Nov
    expect(businessDate(lateUtc)).toBe('2026-11-27');
    expect(businessDate(startOfBusinessDay(lateUtc))).toBe('2026-11-27');
  });
});

describe('sample data', () => {
  it('preserves the 16 prototype styles with clearly marked development data', () => {
    expect(SAMPLE_PRODUCTS).toHaveLength(16);
    expect(SAMPLE_PRODUCTS.every((p) => p.devData)).toBe(true);
    expect(new Set(SAMPLE_VARIANTS.map((v) => v.sku)).size).toBe(SAMPLE_VARIANTS.length);
    expect(new Set(SAMPLE_PRODUCTS.map((p) => p.fabric)).size).toBe(16); // no generic fabric copy
  });
});

describe('cart merge', () => {
  const item = (variantId: string, quantity: number, addedAt = 1): CartItem => ({ productId: 'p', variantId, quantity, slug: 's', name: 'n', image: '', colour: 'c', size: 'M', pricePaise: 100, mrpPaise: 100, addedAt });
  it('keeps the larger quantity instead of doubling', () => {
    const merged = mergeCarts([item('a', 2), item('b', 1)], [item('a', 1), item('c', 3)]);
    expect(merged.find((i) => i.variantId === 'a')?.quantity).toBe(2);
    expect(merged).toHaveLength(3);
  });
});
