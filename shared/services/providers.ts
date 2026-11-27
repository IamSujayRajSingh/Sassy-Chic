import type { Order, StoreSettings } from '../types';
import { hmacSha256Hex, safeEqualHex, type PaymentProvider, type ProviderPayment, type ShippingProvider } from './context';

/**
 * Administrator-managed shipping fallback. Uses only zones configured in settings — it never invents
 * delivery dates. Shipments are created manually by entering courier + AWB in the admin.
 */
export class ManualShippingProvider implements ShippingProvider {
  readonly name = 'manual' as const;

  async serviceability(pin: string, opts: { weightGrams: number; cod: boolean; declaredValuePaise: number }, settings: StoreSettings) {
    const zone = [...settings.manualZones]
      .sort((a, b) => Math.max(...b.pinPrefixes.map((p) => p.length)) - Math.max(...a.pinPrefixes.map((p) => p.length)))
      .find((z) => z.pinPrefixes.some((p) => pin.startsWith(p)));
    if (settings.manualZones.length && !zone) {
      return { serviceable: false, codAvailable: false, estimate: null, shippingPaise: null, message: 'We do not deliver to this PIN code yet.' };
    }
    void opts; // weight/COD flags are only used by provider-backed quotes
    const cod = settings.codEnabled && (zone ? zone.codAvailable : true);
    return {
      serviceable: true,
      codAvailable: cod,
      estimate: zone ? { minDays: zone.minDays, maxDays: zone.maxDays, source: 'manual_zone' as const } : null,
      shippingPaise: null,
      message: zone
        ? `Usually delivered in ${zone.minDays}–${zone.maxDays} business days.`
        : 'We deliver to this PIN code. A delivery estimate will be shared when your order ships.',
    };
  }

  async createShipment(): Promise<never> {
    throw new Error('Manual shipping: enter the courier and AWB number to create the shipment.');
  }
  async cancelShipment() {
    /* manual: nothing to call */
  }
  async track() {
    return null;
  }
}

/**
 * DEMO payment provider for the local preview and automated tests ONLY.
 * It never contacts a bank. The "checkout" is a clearly labelled test dialog, and signatures use a
 * fixed, public demo secret — so it can never be mistaken for, or used as, a production gateway.
 */
export const DEMO_SECRET = 'sassy-chic-demo-only-not-a-secret';

export class DemoPaymentProvider implements PaymentProvider {
  readonly name = 'demo' as const;
  readonly testMode = true;
  private orders = new Map<string, { amountPaise: number }>();
  private paymentsById = new Map<string, ProviderPayment>();

  constructor(private readonly persist?: { load(): Record<string, ProviderPayment>; save(p: Record<string, ProviderPayment>): void }) {
    for (const [k, v] of Object.entries(persist?.load() ?? {})) this.paymentsById.set(k, v);
  }

  async createOrder(input: { amountPaise: number }) {
    const id = `order_DEMO${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
    this.orders.set(id, { amountPaise: input.amountPaise });
    return { providerOrderId: id };
  }

  /** Simulates the gateway result in the demo dialog. */
  async simulate(providerOrderId: string, amountPaise: number, outcome: 'success' | 'failure') {
    const paymentId = `pay_DEMO${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
    const payment: ProviderPayment = { id: paymentId, orderId: providerOrderId, status: outcome === 'success' ? 'captured' : 'failed', amountPaise, method: 'demo' };
    this.paymentsById.set(paymentId, payment);
    this.persist?.save(Object.fromEntries(this.paymentsById));
    const signature = await hmacSha256Hex(DEMO_SECRET, `${providerOrderId}|${paymentId}`);
    return { razorpay_order_id: providerOrderId, razorpay_payment_id: paymentId, razorpay_signature: signature };
  }

  async verifyCheckoutSignature(input: { providerOrderId: string; paymentId: string; signature: string }) {
    return safeEqualHex(await hmacSha256Hex(DEMO_SECRET, `${input.providerOrderId}|${input.paymentId}`), input.signature);
  }

  async fetchPayment(paymentId: string) {
    const p = this.paymentsById.get(paymentId);
    if (!p) throw new Error('Unknown demo payment');
    return p;
  }

  async refund(input: { paymentId: string }) {
    const p = this.paymentsById.get(input.paymentId);
    if (p) p.status = 'refunded';
    this.persist?.save(Object.fromEntries(this.paymentsById));
    return { refundId: `rfnd_DEMO${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`, status: 'processed' as const };
  }

  publicKeyId() {
    return 'demo';
  }
}

export function weightOf(order: Order): number {
  return order.lines.reduce((g, l) => g + 400 * l.quantity, 0);
}
