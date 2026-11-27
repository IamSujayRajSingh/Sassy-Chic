import { useState } from 'react';
import { FULFILMENT_STATUS_LABEL, ORDER_STATUS_LABEL } from '@shared/order-state';
import { formatDateIST } from '@shared/settings';
import type { FulfilmentStatus, OrderStatus } from '@shared/types';
import { getApi, ApiError } from '../../lib/api/client';

interface Tracking {
  number: string;
  createdAt: number;
  orderStatus: OrderStatus;
  fulfilmentStatus: FulfilmentStatus;
  shipment: { courier: string; awb: string; trackingUrl: string; estimatedDelivery: string } | null;
  items: { name: string; colour: string; size: string; quantity: number; image: string }[];
  history: { at: number; status: string; note: string }[];
}

export default function TrackOrder() {
  const [orderNumber, setOrderNumber] = useState('');
  const [contact, setContact] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Tracking | null>(null);

  return (
    <div className="mx-auto max-w-2xl">
      <form className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end" onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
          setResult((await (await getApi()).store('trackOrder', { orderNumber, contact })) as Tracking);
        } catch (err) {
          setResult(null);
          setError(err instanceof ApiError ? err.message : 'Could not look up this order.');
        } finally {
          setBusy(false);
        }
      }}>
        <div><label className="field-label" htmlFor="t-num">Order number</label><input id="t-num" className="input uppercase" placeholder="SC-2611K7Q2XD" value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} required /></div>
        <div><label className="field-label" htmlFor="t-contact">Email or mobile</label><input id="t-contact" className="input" autoComplete="email" value={contact} onChange={(e) => setContact(e.target.value)} required /></div>
        <button type="submit" className="btn" disabled={busy}>{busy ? 'Finding…' : 'Track'}</button>
      </form>
      {error && <p className="mt-4 text-sm text-error" role="alert">{error}</p>}
      {result && (
        <div className="mt-10 space-y-6" aria-live="polite">
          <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-line pb-4">
            <p className="text-lg font-semibold">{result.number}</p>
            <p className="text-sm">{ORDER_STATUS_LABEL[result.orderStatus]} · {FULFILMENT_STATUS_LABEL[result.fulfilmentStatus]}</p>
          </div>
          {result.shipment && (
            <p className="bg-canvas p-4 text-sm">{result.shipment.courier} · AWB {result.shipment.awb}{result.shipment.estimatedDelivery ? ` · Estimated ${result.shipment.estimatedDelivery}` : ''} {result.shipment.trackingUrl && <a className="link-inline" href={result.shipment.trackingUrl} target="_blank" rel="noopener noreferrer">Courier tracking</a>}</p>
          )}
          <ol className="space-y-3 border-l border-line pl-5">
            {[...result.history].reverse().map((h, i) => (
              <li key={i} className="text-sm"><span className="font-medium capitalize">{h.status.replace(/_/g, ' ')}</span><span className="block text-xs text-muted">{formatDateIST(h.at, true)}{h.note ? ` · ${h.note}` : ''}</span></li>
            ))}
          </ol>
          <ul className="flex flex-wrap gap-3">{result.items.map((it, i) => <li key={i} className="text-xs text-ink-soft">{it.quantity} × {it.name} ({it.colour}, {it.size})</li>)}</ul>
        </div>
      )}
    </div>
  );
}
