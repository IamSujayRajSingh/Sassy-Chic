import { CheckCircle2, Clock } from 'lucide-react';
import { formatINR } from '@shared/money';
import { FULFILMENT_STATUS_LABEL, ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL } from '@shared/order-state';
import { formatDateIST } from '@shared/settings';
import type { CustomerOrder } from '@shared/types';

export function StatusPill({ children, tone = 'neutral' }: { children: React.ReactNode; tone?: 'neutral' | 'good' | 'warn' | 'bad' }) {
  const cls = { neutral: 'bg-canvas text-ink', good: 'bg-success/10 text-success', warn: 'bg-warning/10 text-warning', bad: 'bg-error/10 text-error' }[tone];
  return <span className={`inline-block px-2 py-0.5 text-xs font-semibold ${cls}`}>{children}</span>;
}

export function orderTone(status: CustomerOrder['orderStatus']): 'neutral' | 'good' | 'warn' | 'bad' {
  if (status === 'delivered') return 'good';
  if (status === 'cancelled' || status === 'expired' || status === 'returned') return 'bad';
  if (status === 'pending_payment') return 'warn';
  return 'neutral';
}

export default function OrderView({ order, actions }: { order: CustomerOrder; actions?: React.ReactNode }) {
  const steps = [
    { key: 'placed', label: 'Placed', done: !['pending_payment', 'expired'].includes(order.orderStatus) },
    { key: 'confirmed', label: 'Confirmed', done: ['confirmed', 'processing', 'shipped', 'delivered', 'returned'].includes(order.orderStatus) },
    { key: 'shipped', label: 'Shipped', done: ['shipped', 'delivered', 'returned'].includes(order.orderStatus) || ['in_transit', 'out_for_delivery', 'delivered'].includes(order.fulfilmentStatus) },
    { key: 'delivered', label: 'Delivered', done: order.fulfilmentStatus === 'delivered' },
  ];
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="eyebrow text-muted">Order</p>
          <p className="mt-1 text-xl font-semibold">{order.number}</p>
          <p className="text-sm text-ink-soft">Placed {formatDateIST(order.createdAt, true)} IST</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <StatusPill tone={orderTone(order.orderStatus)}>{ORDER_STATUS_LABEL[order.orderStatus]}</StatusPill>
          <StatusPill>{PAYMENT_STATUS_LABEL[order.paymentStatus]}</StatusPill>
          <StatusPill>{FULFILMENT_STATUS_LABEL[order.fulfilmentStatus]}</StatusPill>
        </div>
      </div>

      {order.orderStatus !== 'cancelled' && order.orderStatus !== 'expired' && (
        <ol className="grid grid-cols-4 gap-2" aria-label="Order progress">
          {steps.map((s) => (
            <li key={s.key} className={`border-t-2 pt-2 text-xs ${s.done ? 'border-ink text-ink' : 'border-line text-muted'}`}>
              <span className="flex items-center gap-1">{s.done ? <CheckCircle2 className="size-3.5" aria-hidden /> : <Clock className="size-3.5" aria-hidden />}{s.label}</span>
            </li>
          ))}
        </ol>
      )}

      {order.shipment && (
        <div className="bg-canvas p-4 text-sm">
          <p className="font-medium">Shipped with {order.shipment.courier}</p>
          <p className="text-ink-soft">Tracking number {order.shipment.awb}{order.shipment.estimatedDelivery ? ` · Estimated delivery ${order.shipment.estimatedDelivery}` : ''}</p>
          {order.shipment.trackingUrl && <a href={order.shipment.trackingUrl} className="link-inline" rel="noopener noreferrer" target="_blank">Track with courier</a>}
        </div>
      )}

      <ul className="divide-y divide-line border-y border-line">
        {order.lines.map((l) => (
          <li key={l.variantId} className="flex gap-4 py-4 text-sm">
            <span className="block h-24 w-18 shrink-0 bg-stone">{l.image && <img src={l.image} alt="" width={72} height={96} className="size-full object-cover" />}</span>
            <span className="flex-1">
              <span className="block font-medium">{l.name}</span>
              <span className="text-ink-soft">{l.colour} · {l.size} · Qty {l.quantity}</span>
              <span className="block text-xs text-muted">SKU {l.sku}</span>
            </span>
            <span className="text-right">{formatINR(l.lineTotalPaise)}{l.discountPaise > 0 && <span className="block text-xs text-success">−{formatINR(l.discountPaise)}</span>}</span>
          </li>
        ))}
      </ul>

      <div className="grid gap-8 sm:grid-cols-2">
        <div className="text-sm">
          <h3 className="heading-caps mb-2">Delivering to</h3>
          <p>{order.shippingAddress.name}</p>
          <p className="text-ink-soft">{[order.shippingAddress.line1, order.shippingAddress.line2, order.shippingAddress.landmark].filter(Boolean).join(', ')}</p>
          <p className="text-ink-soft">{order.shippingAddress.city}, {order.shippingAddress.state} {order.shippingAddress.pin}</p>
          <p className="text-ink-soft">{order.shippingAddress.phone}</p>
        </div>
        <dl className="text-sm">
          <div className="flex justify-between py-1"><dt>Subtotal</dt><dd>{formatINR(order.subtotalPaise)}</dd></div>
          {order.coupon && <div className="flex justify-between py-1 text-success"><dt>Promo {order.coupon.code}</dt><dd>−{formatINR(order.coupon.discountPaise)}</dd></div>}
          <div className="flex justify-between py-1"><dt>Shipping</dt><dd>{order.shippingPaise ? formatINR(order.shippingPaise) : 'Free'}</dd></div>
          {order.codFeePaise > 0 && <div className="flex justify-between py-1"><dt>COD fee</dt><dd>{formatINR(order.codFeePaise)}</dd></div>}
          <div className="mt-2 flex justify-between border-t border-line pt-2 font-semibold"><dt>Total</dt><dd>{formatINR(order.totalPaise)}</dd></div>
          <p className="text-xs text-muted">Includes GST {formatINR(order.taxPaise)} · {order.paymentMethod === 'cod' ? 'Cash on delivery' : 'Paid online'}</p>
          {order.refundedPaise > 0 && <p className="mt-1 text-xs text-success">Refunded {formatINR(order.refundedPaise)}</p>}
        </dl>
      </div>
      {actions}
    </div>
  );
}
