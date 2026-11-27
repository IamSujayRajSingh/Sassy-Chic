import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { mapShiprocketStatus } from '../../functions/src/shipping/shiprocket';
import { hmacSha256Hex, safeEqualHex } from '../../shared/services/context';
import { ManualShippingProvider } from '../../shared/services/providers';
import { DEFAULT_SETTINGS } from '../../shared/settings';
import { isPrivatePath } from '../../src/lib/cache-policy';
import { jsonLdString, productLd } from '../../src/lib/seo';
import { samplePublicProducts } from '../../shared/sample-data';

describe('Razorpay signature verification', () => {
  it('matches the documented HMAC-SHA256(order_id|payment_id) scheme byte for byte', async () => {
    // Cross-checked against Node's independent OpenSSL-backed HMAC implementation.
    const sig = await hmacSha256Hex('secret', 'order_TEST123|pay_TEST456');
    expect(sig).toBe(createHmac('sha256', 'secret').update('order_TEST123|pay_TEST456').digest('hex'));
    expect(safeEqualHex(sig, await hmacSha256Hex('secret', 'order_TEST123|pay_TEST456'))).toBe(true);
    expect(safeEqualHex(sig, await hmacSha256Hex('secret', 'order_TEST123|pay_OTHER'))).toBe(false);
    expect(safeEqualHex(sig, sig.slice(0, 63))).toBe(false);
  });
});

describe('shipping', () => {
  it('maps courier statuses including NDR and RTO', () => {
    expect(mapShiprocketStatus('IN TRANSIT')).toBe('in_transit');
    expect(mapShiprocketStatus('Out For Delivery')).toBe('out_for_delivery');
    expect(mapShiprocketStatus('DELIVERED')).toBe('delivered');
    expect(mapShiprocketStatus('UNDELIVERED')).toBe('ndr');
    expect(mapShiprocketStatus('RTO INITIATED')).toBe('rto_initiated');
    expect(mapShiprocketStatus('RTO DELIVERED')).toBe('rto_delivered');
    expect(mapShiprocketStatus('something new')).toBeNull();
  });

  it('never fabricates delivery dates without a provider or configured zone', async () => {
    const manual = new ManualShippingProvider();
    const open = await manual.serviceability('560001', { weightGrams: 500, cod: true, declaredValuePaise: 0 }, DEFAULT_SETTINGS);
    expect(open.serviceable).toBe(true);
    expect(open.estimate).toBeNull();
    const zoned = { ...DEFAULT_SETTINGS, manualZones: [{ id: 'm', name: 'Metro', pinPrefixes: ['560'], minDays: 2, maxDays: 4, codAvailable: false }] };
    const inZone = await manual.serviceability('560001', { weightGrams: 500, cod: true, declaredValuePaise: 0 }, zoned);
    expect(inZone.estimate).toEqual({ minDays: 2, maxDays: 4, source: 'manual_zone' });
    expect(inZone.codAvailable).toBe(false);
    const outZone = await manual.serviceability('110001', { weightGrams: 500, cod: true, declaredValuePaise: 0 }, zoned);
    expect(outZone.serviceable).toBe(false);
  });
});

describe('caching and SEO helpers', () => {
  it('marks private routes so they are never stored in shared caches', () => {
    for (const p of ['/account', '/cart', '/checkout', '/admin', '/wishlist', '/order-confirmation', '/track-order', '/api/products']) expect(isPrivatePath(p)).toBe(true);
    for (const p of ['/', '/collections/all', '/products/x', '/accountant-guide']) expect(isPrivatePath(p)).toBe(false);
  });
  it('emits product structured data without fabricated ratings and escapes script content', () => {
    const p = { ...samplePublicProducts()[0]!, name: 'Evil </script><script>alert(1)</script>' };
    const ld = productLd(p, []);
    expect(ld['@type']).toBe('ProductGroup');
    expect('aggregateRating' in ld).toBe(false);
    expect(jsonLdString(ld)).not.toContain('</script>');
  });
});
