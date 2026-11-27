import type { FulfilmentStatus, Order, StoreSettings } from '../../../shared/types';
import { ManualShippingProvider } from '../../../shared/services/providers';
import { ServiceError, type ShipmentResult, type ShippingProvider } from '../../../shared/services/context';

const API = 'https://apiv2.shiprocket.in/v1/external';

export interface ShiprocketConfig {
  email: string;
  password: string;
  pickupLocation: string;
  pickupPin: string;
  /** Optional channel id for orders created via API. */
  channelId?: string;
}

/**
 * Shiprocket adapter: serviceability, shipment creation + AWB assignment, tracking and cancellation.
 * Credentials are a JSON secret (SHIPROCKET_CREDENTIALS). If the API is unreachable, serviceability
 * falls back to the admin-managed manual zones — it never invents a delivery date.
 */
export class ShiprocketProvider implements ShippingProvider {
  readonly name = 'shiprocket' as const;
  private token: { value: string; expires: number } | null = null;
  private readonly fallback = new ManualShippingProvider();

  constructor(private readonly cfg: ShiprocketConfig) {}

  private async auth(): Promise<string> {
    if (this.token && this.token.expires > Date.now()) return this.token.value;
    const res = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: this.cfg.email, password: this.cfg.password }), signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new ServiceError('unavailable', 'Logistics provider authentication failed.');
    const body = (await res.json()) as { token: string };
    this.token = { value: body.token, expires: Date.now() + 8 * 24 * 3600_000 }; // tokens last 10 days
    return body.token;
  }

  private async call<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = await this.auth();
    const res = await fetch(`${API}${path}`, { ...init, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', ...(init.headers ?? {}) }, signal: AbortSignal.timeout(15_000) });
    const body = (await res.json().catch(() => ({}))) as T;
    if (!res.ok) {
      console.error('shiprocket_error', { path: path.split('?')[0], status: res.status });
      throw new ServiceError('unavailable', 'The logistics provider is temporarily unavailable.');
    }
    return body;
  }

  async serviceability(pin: string, opts: { weightGrams: number; cod: boolean; declaredValuePaise: number }, settings: StoreSettings) {
    try {
      const params = new URLSearchParams({ pickup_postcode: this.cfg.pickupPin, delivery_postcode: pin, weight: String(Math.max(0.1, opts.weightGrams / 1000)), cod: opts.cod ? '1' : '0', declared_value: String(Math.round(opts.declaredValuePaise / 100)) });
      const r = await this.call<{ status: number; data?: { available_courier_companies?: { cod: number; estimated_delivery_days: string; rate: number; etd?: string }[] } }>(`/courier/serviceability/?${params}`);
      const couriers = r.data?.available_courier_companies ?? [];
      if (!couriers.length) return { serviceable: false, codAvailable: false, estimate: null, shippingPaise: null, message: 'We do not deliver to this PIN code yet.' };
      const days = couriers.map((c) => Number.parseInt(c.estimated_delivery_days, 10)).filter((n) => Number.isFinite(n) && n > 0);
      const min = days.length ? Math.min(...days) : null;
      const max = days.length ? Math.max(...days) : null;
      return {
        serviceable: true,
        codAvailable: settings.codEnabled && couriers.some((c) => c.cod === 1),
        estimate: min && max ? { minDays: min, maxDays: max, source: 'provider' as const } : null,
        // Customer shipping fee stays the store's configured fee; provider rate is the merchant's cost.
        shippingPaise: null,
        message: min && max ? `Estimated delivery in ${min === max ? min : `${min}–${max}`} days.` : 'We deliver to this PIN code.',
      };
    } catch {
      return this.fallback.serviceability(pin, opts, settings);
    }
  }

  async createShipment(order: Order): Promise<ShipmentResult> {
    const a = order.shippingAddress;
    const created = await this.call<{ order_id: number; shipment_id: number }>('/orders/create/adhoc', {
      method: 'POST',
      body: JSON.stringify({
        order_id: order.number,
        order_date: new Date(order.createdAt).toISOString().slice(0, 16).replace('T', ' '),
        pickup_location: this.cfg.pickupLocation,
        ...(this.cfg.channelId ? { channel_id: this.cfg.channelId } : {}),
        billing_customer_name: a.name, billing_last_name: '', billing_address: a.line1, billing_address_2: [a.line2, a.landmark].filter(Boolean).join(', '),
        billing_city: a.city, billing_pincode: a.pin, billing_state: a.state, billing_country: 'India', billing_email: order.customer.email, billing_phone: a.phone,
        shipping_is_billing: true,
        order_items: order.lines.map((l) => ({ name: `${l.name} ${l.colour} ${l.size}`.slice(0, 100), sku: l.sku, units: l.quantity, selling_price: (l.lineTotalPaise - l.discountPaise) / l.quantity / 100, hsn: l.hsnCode || undefined })),
        payment_method: order.paymentMethod === 'cod' ? 'COD' : 'Prepaid',
        shipping_charges: order.shippingPaise / 100,
        sub_total: (order.totalPaise - order.shippingPaise - order.codFeePaise) / 100,
        length: 30, breadth: 25, height: 5, weight: Math.max(0.3, order.lines.reduce((g, l) => g + l.quantity * 0.4, 0)),
      }),
    });
    const awb = await this.call<{ response?: { data?: { awb_code?: string; courier_name?: string } } }>('/courier/assign/awb', { method: 'POST', body: JSON.stringify({ shipment_id: created.shipment_id }) });
    const code = awb.response?.data?.awb_code;
    if (!code) throw new ServiceError('unavailable', 'Shipment created but AWB assignment failed. Assign it in Shiprocket, then record it manually.');
    let labelUrl = '';
    try {
      const label = await this.call<{ label_url?: string }>('/courier/generate/label', { method: 'POST', body: JSON.stringify({ shipment_id: [created.shipment_id] }) });
      labelUrl = label.label_url ?? '';
    } catch {
      /* label can be downloaded from Shiprocket */
    }
    return { provider: 'shiprocket', awb: code, courier: awb.response?.data?.courier_name ?? 'Courier', trackingUrl: `https://shiprocket.co/tracking/${encodeURIComponent(code)}`, labelUrl, estimatedDelivery: '' };
  }

  async cancelShipment(awb: string) {
    await this.call('/orders/cancel/shipment/awbs', { method: 'POST', body: JSON.stringify({ awbs: [awb] }) });
  }

  async track(awb: string) {
    const r = await this.call<{ tracking_data?: { shipment_status?: number; shipment_track?: { current_status?: string }[] } }>(`/courier/track/awb/${encodeURIComponent(awb)}`);
    const status = r.tracking_data?.shipment_track?.[0]?.current_status ?? '';
    const mapped = mapShiprocketStatus(status);
    return mapped ? { status: mapped, description: status } : null;
  }
}

/** Maps Shiprocket status text to our fulfilment states (NDR and RTO included). */
export function mapShiprocketStatus(raw: string): FulfilmentStatus | null {
  const s = raw.trim().toUpperCase();
  if (!s) return null;
  if (s.includes('RTO DELIVERED')) return 'rto_delivered';
  if (s.startsWith('RTO')) return 'rto_initiated';
  if (s.includes('UNDELIVERED') || s.includes('NDR')) return 'ndr';
  if (s === 'DELIVERED') return 'delivered';
  if (s.includes('OUT FOR DELIVERY')) return 'out_for_delivery';
  if (s.includes('IN TRANSIT') || s.includes('SHIPPED') || s.includes('PICKED UP') || s.includes('REACHED')) return 'in_transit';
  if (s.includes('CANCEL')) return 'cancelled';
  return null;
}
