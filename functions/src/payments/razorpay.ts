import { hmacSha256Hex, safeEqualHex, ServiceError, type PaymentProvider, type ProviderPayment } from '../../../shared/services/context';

const API = 'https://api.razorpay.com/v1';

/**
 * Razorpay adapter (Orders API + Payments API + Refunds API).
 * Secrets come from Firebase Functions secret manager; nothing here is sent to the browser except the public key id.
 */
export class RazorpayProvider implements PaymentProvider {
  readonly name = 'razorpay' as const;
  readonly testMode: boolean;

  constructor(private readonly keyId: string, private readonly keySecret: string) {
    this.testMode = keyId.startsWith('rzp_test_');
  }

  private async call<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await fetch(`${API}${path}`, {
      ...init,
      headers: {
        authorization: `Basic ${Buffer.from(`${this.keyId}:${this.keySecret}`).toString('base64')}`,
        'content-type': 'application/json',
        ...(init.headers ?? {}),
      },
      signal: AbortSignal.timeout(15_000),
    });
    const body = (await res.json().catch(() => ({}))) as T & { error?: { code?: string; description?: string } };
    if (!res.ok) {
      // Never log the request body or credentials.
      console.error('razorpay_error', { path: path.split('/').slice(0, 2).join('/'), status: res.status, code: body.error?.code });
      throw new ServiceError('unavailable', 'The payment provider is temporarily unavailable. Please try again.');
    }
    return body;
  }

  async createOrder(input: { amountPaise: number; receipt: string; notes: Record<string, string> }) {
    const order = await this.call<{ id: string }>('/orders', {
      method: 'POST',
      body: JSON.stringify({ amount: input.amountPaise, currency: 'INR', receipt: input.receipt.slice(0, 40), notes: input.notes, payment_capture: 1 }),
    });
    return { providerOrderId: order.id };
  }

  /** Checkout signature = HMAC_SHA256(order_id + "|" + payment_id, key_secret). */
  async verifyCheckoutSignature(input: { providerOrderId: string; paymentId: string; signature: string }) {
    const expected = await hmacSha256Hex(this.keySecret, `${input.providerOrderId}|${input.paymentId}`);
    return safeEqualHex(expected, input.signature);
  }

  async fetchPayment(paymentId: string): Promise<ProviderPayment> {
    const p = await this.call<{ id: string; order_id: string; status: ProviderPayment['status']; amount: number; method: string }>(`/payments/${encodeURIComponent(paymentId)}`);
    return { id: p.id, orderId: p.order_id, status: p.status, amountPaise: p.amount, method: p.method };
  }

  /** Lists payments for a gateway order (used by reconciliation). */
  async paymentsForOrder(providerOrderId: string): Promise<ProviderPayment[]> {
    const r = await this.call<{ items: { id: string; order_id: string; status: ProviderPayment['status']; amount: number; method: string }[] }>(`/orders/${encodeURIComponent(providerOrderId)}/payments`);
    return r.items.map((p) => ({ id: p.id, orderId: p.order_id, status: p.status, amountPaise: p.amount, method: p.method }));
  }

  async refund(input: { paymentId: string; amountPaise: number; notes: Record<string, string> }) {
    const r = await this.call<{ id: string; status: string }>(`/payments/${encodeURIComponent(input.paymentId)}/refund`, {
      method: 'POST',
      body: JSON.stringify({ amount: input.amountPaise, notes: input.notes, speed: 'normal' }),
    });
    return { refundId: r.id, status: r.status === 'processed' ? ('processed' as const) : ('pending' as const) };
  }

  publicKeyId() {
    return this.keyId;
  }
}

/** Used when online payments are not configured: fails clearly instead of simulating success. */
export class UnconfiguredPayments implements PaymentProvider {
  readonly name = 'razorpay' as const;
  readonly testMode = false;
  private fail(): never {
    throw new ServiceError('failed-precondition', 'Online payment is not available right now. Please choose cash on delivery or try again later.');
  }
  async createOrder(): Promise<never> {
    return this.fail();
  }
  async verifyCheckoutSignature(): Promise<boolean> {
    return false;
  }
  async fetchPayment(): Promise<never> {
    return this.fail();
  }
  async refund(): Promise<never> {
    return this.fail();
  }
  publicKeyId() {
    return '';
  }
}
