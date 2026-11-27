import { formatINR } from '@shared/money';
import type { Quote } from '@shared/types';

export default function Summary({ quote, loading, shippingNote }: { quote: Quote | null; loading?: boolean; shippingNote?: string }) {
  if (!quote) return <div className="h-40 skeleton" aria-busy="true" />;
  const savings = quote.mrpTotalPaise - quote.subtotalPaise;
  const Row = ({ label, value, tone }: { label: string; value: string; tone?: 'muted' | 'success' }) => (
    <div className={`flex justify-between py-1.5 text-sm ${tone === 'success' ? 'text-success' : tone === 'muted' ? 'text-muted' : ''}`}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
  return (
    <dl className={`transition-opacity ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
      <Row label="MRP total" value={formatINR(quote.mrpTotalPaise)} tone="muted" />
      {savings > 0 && <Row label="Discount on MRP" value={`−${formatINR(savings)}`} tone="success" />}
      <Row label="Subtotal" value={formatINR(quote.subtotalPaise)} />
      {quote.couponDiscountPaise > 0 && <Row label={`Promo (${quote.couponCode})`} value={`−${formatINR(quote.couponDiscountPaise)}`} tone="success" />}
      <Row label="Shipping" value={quote.shippingPaise === 0 ? 'Free' : formatINR(quote.shippingPaise)} />
      {quote.codFeePaise > 0 && <Row label="Cash on delivery fee" value={formatINR(quote.codFeePaise)} />}
      <div className="mt-3 flex justify-between border-t border-line-strong pt-4 text-base font-semibold">
        <dt>Total</dt>
        <dd>{formatINR(quote.totalPaise)}</dd>
      </div>
      <p className="mt-1 text-xs text-muted">Includes GST of {formatINR(quote.taxPaise)}{shippingNote && quote.shippingPaise > 0 ? ` · ${shippingNote}` : ''}</p>
    </dl>
  );
}
