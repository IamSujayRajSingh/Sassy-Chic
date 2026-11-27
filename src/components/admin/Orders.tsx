import { Download, FileText } from 'lucide-react';
import { useState } from 'react';
import { formatINR, paiseToRupeesString } from '@shared/money';
import { FULFILMENT_STATUS_LABEL, FULFILMENT_TRANSITIONS, ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL } from '@shared/order-state';
import { can } from '@shared/roles';
import { formatDateIST } from '@shared/settings';
import { escapeHtml } from '@shared/markdown';
import type { AdminRole, CustomerOrder, FulfilmentStatus } from '@shared/types';
import { go } from './AdminApp';
import { adminCall, Badge, Button, Card, downloadCsv, ErrorNote, Field, Loading, Modal, PageHeader, Select, Table, TextArea, TextInput, useAdmin, MoneyInput } from './ui';

const tone = (s: string) => (['delivered', 'paid', 'cod_collected'].includes(s) ? 'good' : ['cancelled', 'expired', 'failed', 'returned', 'refunded'].includes(s) ? 'bad' : ['pending_payment', 'refund_pending', 'ndr', 'rto_initiated'].includes(s) ? 'warn' : 'neutral') as 'good' | 'bad' | 'warn' | 'neutral';

export default function Orders({ id, role }: { id?: string; role: AdminRole }) {
  return id ? <OrderDetail id={id} role={role} /> : <OrderList role={role} />;
}

function OrderList({ role }: { role: AdminRole }) {
  const [q, setQ] = useState({ search: '', orderStatus: '', paymentStatus: '', fulfilmentStatus: '' });
  const { value, error, loading } = useAdmin('listOrders', q);
  return (
    <div>
      <PageHeader title="Orders" description="Order, payment and fulfilment statuses are tracked independently." actions={can(role, 'orders:export') && <Button variant="outline" onClick={async () => { const rows = await adminCall('exportOrders', q); if (rows) downloadCsv(`orders-${Date.now()}.csv`, rows); }}><Download className="size-4" /> Export CSV</Button>} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <TextInput placeholder="Order no., name, email, phone" value={q.search} onChange={(e) => setQ({ ...q, search: e.target.value })} aria-label="Search orders" />
        <Select value={q.orderStatus} onChange={(e) => setQ({ ...q, orderStatus: e.target.value })} aria-label="Order status"><option value="">Any order status</option>{Object.entries(ORDER_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        <Select value={q.paymentStatus} onChange={(e) => setQ({ ...q, paymentStatus: e.target.value })} aria-label="Payment status"><option value="">Any payment status</option>{Object.entries(PAYMENT_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        <Select value={q.fulfilmentStatus} onChange={(e) => setQ({ ...q, fulfilmentStatus: e.target.value })} aria-label="Fulfilment status"><option value="">Any fulfilment status</option>{Object.entries(FULFILMENT_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
      </div>
      {error && <ErrorNote message={error} />}
      {loading && !value ? <Loading /> : (
        <Table head={['Order', 'Date (IST)', 'Customer', 'Items', 'Total', 'Method', 'Order', 'Payment', 'Fulfilment']} empty={value?.length === 0}>
          {value?.map((o) => (
            <tr key={o.id} className="cursor-pointer hover:bg-canvas" onClick={() => go(`orders/${o.id}`)}>
              <td className="px-4 py-2 font-medium"><a href={`#/orders/${o.id}`}>{o.number}</a>{o.devData && <span className="block text-[0.625rem] text-muted">test</span>}</td>
              <td className="whitespace-nowrap px-4 py-2 text-xs">{formatDateIST(o.createdAt, true)}</td>
              <td className="px-4 py-2">{o.customerName}<span className="block text-xs text-muted">{o.customerEmail}</span></td>
              <td className="px-4 py-2">{o.items}</td>
              <td className="px-4 py-2 tabular-nums">{formatINR(o.totalPaise)}</td>
              <td className="px-4 py-2 text-xs uppercase">{o.paymentMethod === 'cod' ? 'COD' : 'Online'}</td>
              <td className="px-4 py-2"><Badge tone={tone(o.orderStatus)}>{ORDER_STATUS_LABEL[o.orderStatus]}</Badge></td>
              <td className="px-4 py-2"><Badge tone={tone(o.paymentStatus)}>{PAYMENT_STATUS_LABEL[o.paymentStatus]}</Badge></td>
              <td className="px-4 py-2"><Badge tone={tone(o.fulfilmentStatus)}>{FULFILMENT_STATUS_LABEL[o.fulfilmentStatus]}</Badge></td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}

type AdminOrder = CustomerOrder & { notes: { at: number; by: string; text: string }[]; attribution: Record<string, string>; razorpayOrderId: string | null; paymentId: string | null };

function OrderDetail({ id, role }: { id: string; role: AdminRole }) {
  const { value, error, loading, reload } = useAdmin('getOrder', { id });
  const settings = useAdmin('getContent');
  const [modal, setModal] = useState<'cancel' | 'refund' | 'ship' | null>(null);
  const [note, setNote] = useState('');
  if (error) return <ErrorNote message={error} />;
  if (loading && !value) return <Loading />;
  if (!value) return null;
  const o = value.order as unknown as AdminOrder;
  const write = can(role, 'orders:write');
  const act = async (data: Record<string, unknown>, msg: string) => {
    const r = await adminCall('orderAction', { orderId: o.id, ...data }, msg);
    if (r) void reload();
    return r;
  };
  const nextFulfilment = (FULFILMENT_TRANSITIONS[o.fulfilmentStatus] ?? []).filter((s) => !['cancelled', 'shipment_created', 'unfulfilled'].includes(s)) as FulfilmentStatus[];

  return (
    <div>
      <PageHeader
        title={`Order ${o.number}`}
        description={`Placed ${formatDateIST(o.createdAt, true)} IST`}
        actions={<>
          <Button variant="ghost" onClick={() => go('orders')}>← Orders</Button>
          <Button variant="outline" onClick={() => printInvoice(o, settings.value?.settings.gstin ?? '')}><FileText className="size-4" /> Invoice</Button>
          {write && o.orderStatus === 'placed' && <Button onClick={() => act({ action: 'confirm' }, 'Order confirmed')}>{o.paymentMethod === 'cod' ? 'Verify & confirm COD' : 'Confirm order'}</Button>}
          {write && ['confirmed', 'processing', 'placed'].includes(o.orderStatus) && ['unfulfilled', 'packed'].includes(o.fulfilmentStatus) && <Button variant="outline" onClick={() => setModal('ship')}>Create shipment</Button>}
          {write && ['pending_payment', 'placed', 'confirmed', 'processing'].includes(o.orderStatus) && ['unfulfilled', 'packed'].includes(o.fulfilmentStatus) && <Button variant="danger" onClick={() => setModal('cancel')}>Cancel</Button>}
          {can(role, 'orders:refund') && ['paid', 'refund_pending', 'partially_refunded', 'cod_collected'].includes(o.paymentStatus) && <Button variant="outline" onClick={() => setModal('refund')}>Refund</Button>}
        </>}
      />
      <div className="mb-6 flex flex-wrap gap-2">
        <Badge tone={tone(o.orderStatus)}>Order: {ORDER_STATUS_LABEL[o.orderStatus]}</Badge>
        <Badge tone={tone(o.paymentStatus)}>Payment: {PAYMENT_STATUS_LABEL[o.paymentStatus]}</Badge>
        <Badge tone={tone(o.fulfilmentStatus)}>Fulfilment: {FULFILMENT_STATUS_LABEL[o.fulfilmentStatus]}</Badge>
      </div>
      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <Card title="Items">
            <Table head={['Item', 'SKU', 'Qty', 'Unit', 'Discount', 'GST', 'Line total']}>
              {o.lines.map((l) => (
                <tr key={l.variantId}>
                  <td className="px-4 py-2">{l.name}<span className="block text-xs text-muted">{l.colour} · {l.size}</span></td>
                  <td className="px-4 py-2 font-mono text-xs">{l.sku}</td>
                  <td className="px-4 py-2">{l.quantity}</td>
                  <td className="px-4 py-2 tabular-nums">{formatINR(l.unitPricePaise)}</td>
                  <td className="px-4 py-2 tabular-nums">{l.discountPaise ? `−${formatINR(l.discountPaise)}` : '—'}</td>
                  <td className="px-4 py-2 text-xs">{l.taxRatePercent}% · {formatINR(l.taxPaise)}</td>
                  <td className="px-4 py-2 tabular-nums">{formatINR(l.lineTotalPaise - l.discountPaise)}</td>
                </tr>
              ))}
            </Table>
            <dl className="ml-auto mt-4 max-w-xs space-y-1 text-sm">
              <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatINR(o.subtotalPaise)}</dd></div>
              {o.coupon && <div className="flex justify-between"><dt>Coupon {o.coupon.code}</dt><dd>−{formatINR(o.coupon.discountPaise)}</dd></div>}
              <div className="flex justify-between"><dt>Shipping</dt><dd>{formatINR(o.shippingPaise)}</dd></div>
              {o.codFeePaise > 0 && <div className="flex justify-between"><dt>COD fee</dt><dd>{formatINR(o.codFeePaise)}</dd></div>}
              <div className="flex justify-between border-t border-line pt-1 font-semibold"><dt>Total</dt><dd>{formatINR(o.totalPaise)}</dd></div>
              <div className="flex justify-between text-xs text-muted"><dt>GST included</dt><dd>{formatINR(o.taxPaise)}</dd></div>
              {o.refundedPaise > 0 && <div className="flex justify-between text-error"><dt>Refunded</dt><dd>−{formatINR(o.refundedPaise)}</dd></div>}
            </dl>
            <p className="mt-3 text-xs text-muted">Totals are snapshotted at order time and cannot be edited; use refunds for financial adjustments (audited).</p>
          </Card>

          {write && nextFulfilment.length > 0 && o.fulfilmentStatus !== 'unfulfilled' && (
            <Card title="Update fulfilment">
              <div className="flex flex-wrap gap-2">
                {nextFulfilment.map((s) => <Button key={s} size="sm" variant="outline" onClick={() => act({ action: 'fulfilment', status: s, note: '' }, `Marked ${FULFILMENT_STATUS_LABEL[s]}`)}>{FULFILMENT_STATUS_LABEL[s]}</Button>)}
                {o.paymentMethod === 'cod' && o.paymentStatus === 'cod_pending' && o.fulfilmentStatus === 'delivered' && <Button size="sm" onClick={() => act({ action: 'cod_collected' }, 'COD marked collected')}>Mark COD collected</Button>}
              </div>
              <p className="mt-2 text-xs text-muted">Courier webhooks update these automatically when a logistics provider is connected.</p>
            </Card>
          )}
          {write && o.fulfilmentStatus === 'unfulfilled' && ['confirmed', 'processing'].includes(o.orderStatus) && (
            <Card title="Fulfilment"><Button size="sm" variant="outline" onClick={() => act({ action: 'fulfilment', status: 'packed', note: '' }, 'Marked packed')}>Mark packed</Button></Card>
          )}

          <Card title="Timeline">
            <ol className="space-y-2 border-l border-line pl-4 text-sm">
              {[...o.history].reverse().map((h, i) => <li key={i}><span className="font-medium capitalize">{h.type}: {h.status.replace(/_/g, ' ')}</span>{h.note && <span className="text-ink-soft"> — {h.note}</span>}<span className="block text-xs text-muted">{formatDateIST(h.at, true)} · {h.actor}</span></li>)}
            </ol>
          </Card>

          <Card title="Internal notes">
            <ul className="mb-3 space-y-2 text-sm">{o.notes.map((n, i) => <li key={i} className="bg-canvas p-2">{n.text}<span className="block text-xs text-muted">{n.by} · {formatDateIST(n.at, true)}</span></li>)}</ul>
            <div className="flex gap-2"><TextInput value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note for the team" aria-label="Note" /><Button disabled={!note.trim()} onClick={async () => { if (await act({ action: 'note', text: note }, 'Note added')) setNote(''); }}>Add</Button></div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Customer">
            <p className="text-sm font-medium">{o.customer.name}</p>
            <p className="text-sm text-ink-soft">{o.customer.email}<br />{o.customer.phone}</p>
            <p className="mt-2 text-xs text-muted">{o.uid ? 'Registered customer' : 'Guest checkout'}</p>
          </Card>
          <Card title="Shipping address"><Address a={o.shippingAddress} /></Card>
          <Card title="Billing address"><Address a={o.billingAddress} /></Card>
          <Card title="Payment">
            <dl className="space-y-1 text-sm">
              <div className="flex justify-between"><dt>Method</dt><dd>{o.paymentMethod === 'cod' ? 'Cash on delivery' : 'Razorpay'}</dd></div>
              {o.razorpayOrderId && <div className="flex justify-between gap-2"><dt>Gateway order</dt><dd className="font-mono text-xs">{o.razorpayOrderId}</dd></div>}
              {o.paymentId && <div className="flex justify-between gap-2"><dt>Payment ID</dt><dd className="font-mono text-xs">{o.paymentId}</dd></div>}
            </dl>
            {value.refunds.length > 0 && <ul className="mt-3 space-y-1 text-xs">{value.refunds.map((r) => <li key={String(r.id)}>Refund {formatINR(Number(r.amountPaise))} · {String(r.status)} · {String(r.reason)}</li>)}</ul>}
          </Card>
          {o.shipment && (
            <Card title="Shipment">
              <p className="text-sm">{o.shipment.courier} · AWB <span className="font-mono">{o.shipment.awb}</span></p>
              {o.shipment.trackingUrl && <a href={o.shipment.trackingUrl} target="_blank" rel="noreferrer" className="text-xs underline">Tracking</a>}
              {o.shipment.labelUrl && <a href={o.shipment.labelUrl} target="_blank" rel="noreferrer" className="ml-3 text-xs underline">Shipping label</a>}
            </Card>
          )}
          {Object.keys(o.attribution ?? {}).length > 0 && (
            <Card title="Attribution"><dl className="text-xs">{Object.entries(o.attribution).filter(([k]) => k.startsWith('utm_')).map(([k, v]) => <div key={k} className="flex justify-between"><dt>{k}</dt><dd>{v}</dd></div>)}</dl></Card>
          )}
          {value.returns.length > 0 && <Card title="Returns"><ul className="text-sm">{value.returns.map((r) => <li key={r.id}>{r.type} · {r.status} <a href="#/returns" className="text-xs underline">Manage</a></li>)}</ul></Card>}
        </div>
      </div>

      {modal === 'cancel' && <ReasonModal title="Cancel order" label="Reason (shared with the customer)" action="Cancel order" onClose={() => setModal(null)} onSubmit={async (reason) => { if (await act({ action: 'cancel', reason }, 'Order cancelled')) setModal(null); }} note={o.paymentStatus === 'paid' ? 'Stock is restocked and the payment is marked “refund pending”. Issue the refund afterwards.' : 'Reserved or committed stock is returned to inventory.'} />}
      {modal === 'refund' && <RefundModal max={o.totalPaise - o.refundedPaise} onClose={() => setModal(null)} onSubmit={async (amountPaise, reason) => { if (await act({ action: 'refund', amountPaise, reason }, 'Refund initiated')) setModal(null); }} cod={o.paymentMethod === 'cod'} />}
      {modal === 'ship' && <ShipModal onClose={() => setModal(null)} onSubmit={async (manual) => { if (await act({ action: 'create_shipment', ...(manual ? { manual } : {}) }, 'Shipment created')) setModal(null); }} />}
    </div>
  );
}

function Address({ a }: { a: CustomerOrder['shippingAddress'] }) {
  return <p className="text-sm text-ink-soft">{a.name}<br />{a.line1}{a.line2 ? `, ${a.line2}` : ''}{a.landmark ? `, ${a.landmark}` : ''}<br />{a.city}, {a.state} {a.pin}<br />{a.phone}</p>;
}

function ReasonModal({ title, label, action, note, onClose, onSubmit }: { title: string; label: string; action: string; note?: string; onClose: () => void; onSubmit: (reason: string) => void }) {
  const [reason, setReason] = useState('');
  return (
    <Modal title={title} onClose={onClose}>
      {note && <p className="mb-3 text-sm text-ink-soft">{note}</p>}
      <Field label={label}><TextArea value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      <div className="mt-4 flex gap-2"><Button variant="danger" disabled={reason.trim().length < 3} onClick={() => onSubmit(reason)}>{action}</Button><Button variant="outline" onClick={onClose}>Back</Button></div>
    </Modal>
  );
}

function RefundModal({ max, cod, onClose, onSubmit }: { max: number; cod: boolean; onClose: () => void; onSubmit: (amount: number, reason: string) => void }) {
  const [amount, setAmount] = useState<number | null>(max);
  const [reason, setReason] = useState('');
  return (
    <Modal title="Refund" onClose={onClose}>
      <p className="mb-3 text-sm text-ink-soft">{cod ? 'COD refunds are paid manually (bank transfer/UPI). This records the refund against the order.' : 'The refund is issued through Razorpay to the original payment method.'} Maximum refundable: <strong>{formatINR(max)}</strong>.</p>
      <div className="space-y-3">
        <Field label="Amount"><MoneyInput value={amount} onChange={setAmount} /></Field>
        <Field label="Reason"><TextInput value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      </div>
      <div className="mt-4 flex gap-2"><Button disabled={!amount || amount > max || reason.trim().length < 3} onClick={() => amount && onSubmit(amount, reason)}>Issue refund</Button><Button variant="outline" onClick={onClose}>Cancel</Button></div>
    </Modal>
  );
}

function ShipModal({ onClose, onSubmit }: { onClose: () => void; onSubmit: (manual?: { courier: string; awb: string; trackingUrl: string }) => void }) {
  const [mode, setMode] = useState<'provider' | 'manual'>('manual');
  const [m, setM] = useState({ courier: '', awb: '', trackingUrl: '' });
  return (
    <Modal title="Create shipment" onClose={onClose}>
      <div className="mb-4 flex gap-4 text-sm">
        <label className="flex items-center gap-2"><input type="radio" checked={mode === 'provider'} onChange={() => setMode('provider')} /> Logistics provider (Shiprocket)</label>
        <label className="flex items-center gap-2"><input type="radio" checked={mode === 'manual'} onChange={() => setMode('manual')} /> Manual</label>
      </div>
      {mode === 'manual' ? (
        <div className="space-y-3">
          <Field label="Courier"><TextInput value={m.courier} onChange={(e) => setM({ ...m, courier: e.target.value })} /></Field>
          <Field label="AWB / tracking number"><TextInput value={m.awb} onChange={(e) => setM({ ...m, awb: e.target.value })} /></Field>
          <Field label="Tracking URL (optional)"><TextInput value={m.trackingUrl} onChange={(e) => setM({ ...m, trackingUrl: e.target.value })} placeholder="https://" /></Field>
        </div>
      ) : <p className="text-sm text-ink-soft">Creates the shipment and assigns an AWB through the configured provider. Fails with a clear message if no provider credentials are configured.</p>}
      <div className="mt-4 flex gap-2"><Button onClick={() => onSubmit(mode === 'manual' ? m : undefined)} disabled={mode === 'manual' && (m.courier.length < 2 || m.awb.length < 4)}>Create shipment</Button><Button variant="outline" onClick={onClose}>Cancel</Button></div>
    </Modal>
  );
}

/** Printable tax invoice (opens the browser print dialog — save as PDF). */
function printInvoice(o: AdminOrder, gstin: string) {
  const e = escapeHtml;
  const rows = o.lines.map((l) => `<tr><td>${e(l.name)}<br><small>${e(l.colour)} · ${e(l.size)} · SKU ${e(l.sku)}${l.hsnCode ? ` · HSN ${e(l.hsnCode)}` : ''}</small></td><td>${l.quantity}</td><td>₹${paiseToRupeesString(l.unitPricePaise)}</td><td>₹${paiseToRupeesString(l.discountPaise)}</td><td>${l.taxRatePercent}%</td><td>₹${paiseToRupeesString(l.taxPaise)}</td><td>₹${paiseToRupeesString(l.lineTotalPaise - l.discountPaise)}</td></tr>`).join('');
  const a = o.billingAddress;
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Invoice ${e(o.number)}</title><style>body{font:13px/1.5 system-ui,sans-serif;margin:40px;color:#12151f}h1{font:500 22px Georgia,serif;letter-spacing:.2em;text-transform:uppercase}table{width:100%;border-collapse:collapse;margin:20px 0}td,th{border-bottom:1px solid #ddd;padding:6px;text-align:left;vertical-align:top}small{color:#666}.r{text-align:right}</style></head><body>
  <h1>Sassy · Chic</h1><p><strong>Tax invoice</strong> · ${e(o.number)} · ${e(formatDateIST(o.createdAt))}${gstin ? ` · GSTIN ${e(gstin)}` : ' · <em>GSTIN not configured</em>'}</p>
  <p><strong>Bill to</strong><br>${e(a.name)}<br>${e(a.line1)} ${e(a.line2 ?? '')}<br>${e(a.city)}, ${e(a.state)} ${e(a.pin)}<br>${e(o.customer.email)} · ${e(o.customer.phone)}</p>
  <table><thead><tr><th>Item</th><th>Qty</th><th>Unit (incl. GST)</th><th>Discount</th><th>GST rate</th><th>GST</th><th>Amount</th></tr></thead><tbody>${rows}</tbody></table>
  <p class="r">Shipping ₹${paiseToRupeesString(o.shippingPaise)}${o.codFeePaise ? ` · COD fee ₹${paiseToRupeesString(o.codFeePaise)}` : ''}<br><strong>Total ₹${paiseToRupeesString(o.totalPaise)}</strong> (includes GST ₹${paiseToRupeesString(o.taxPaise)})<br>Payment: ${o.paymentMethod === 'cod' ? 'Cash on delivery' : 'Online'} · ${e(PAYMENT_STATUS_LABEL[o.paymentStatus])}</p>
  <p><small>Invoice format is provisional — confirm GST invoice requirements (place of supply, CGST/SGST/IGST split) with the client's accountant.</small></p>
  <script>print()</script></body></html>`;
  const w = window.open('', '_blank', 'noopener=no');
  if (w) {
    w.document.write(html);
    w.document.close();
  }
}
