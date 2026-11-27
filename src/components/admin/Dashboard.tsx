import { useMemo, useState } from 'react';
import { formatINR } from '@shared/money';
import { startOfBusinessDay } from '@shared/settings';
import { Badge, Card, ErrorNote, Loading, PageHeader, Select, Table, useAdmin } from './ui';

const RANGES = [
  { value: 'today', label: 'Today', days: 0 },
  { value: '7', label: 'Last 7 days', days: 6 },
  { value: '30', label: 'Last 30 days', days: 29 },
  { value: '90', label: 'Last 90 days', days: 89 },
  { value: '365', label: 'Last 12 months', days: 364 },
];

/** Metrics are computed server-side from real orders only. Business days are Asia/Kolkata. */
export default function Dashboard() {
  const [range, setRange] = useState('30');
  const params = useMemo(() => {
    const days = RANGES.find((r) => r.value === range)?.days ?? 29;
    const now = Date.now();
    return { from: startOfBusinessDay(now) - days * 86_400_000, to: now };
  }, [range]);
  const { value: d, error, loading } = useAdmin('dashboard', params);

  const Stat = ({ label, value, hint }: { label: string; value: string; hint?: string }) => (
    <div className="border border-line bg-white p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
      {hint && <p className="mt-0.5 text-[0.6875rem] text-muted">{hint}</p>}
    </div>
  );

  return (
    <div>
      <PageHeader
        title="Overview"
        description={d ? `${d.range.fromDate} → ${d.range.toDate} (Asia/Kolkata)` : 'Store performance from verified order data'}
        actions={<Select aria-label="Date range" value={range} onChange={(e) => setRange(e.target.value)} className="w-44">{RANGES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</Select>}
      />
      {error && <ErrorNote message={error} />}
      {loading && !d && <Loading />}
      {d && (
        <div className="space-y-6">
          {d.devData && <p className="border border-warning/40 bg-warning/10 p-3 text-xs text-warning">Includes development/test orders. Figures are not business results.</p>}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Gross sales" value={formatINR(d.grossSalesPaise)} hint="Non-cancelled orders, incl. GST & shipping" />
            <Stat label="Collected" value={formatINR(d.collectedPaise)} hint="Paid online + COD collected" />
            <Stat label="Refunds" value={formatINR(d.refundsPaise)} />
            <Stat label="Net sales" value={formatINR(d.netSalesPaise)} hint="Gross − refunds" />
            <Stat label="Orders" value={String(d.totalOrders)} />
            <Stat label="Average order value" value={formatINR(d.averageOrderValuePaise)} />
            <Stat label="Awaiting fulfilment" value={String(d.pendingOrders)} hint="Placed + confirmed" />
            <Stat label="Processing" value={String(d.processingOrders)} />
            <Stat label="Shipped" value={String(d.shippedOrders)} />
            <Stat label="Delivered" value={String(d.deliveredOrders)} />
            <Stat label="Cancelled" value={String(d.cancelledOrders)} />
            <Stat label="Returns / RTO" value={`${d.returnRequests} / ${d.rtoOrders}`} />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="Daily sales">
              {d.daily.length === 0 ? <p className="text-sm text-muted">No orders in this period.</p> : (
                <div className="flex h-40 items-end gap-1" role="img" aria-label="Daily gross sales chart">
                  {d.daily.map((day) => {
                    const max = Math.max(...d.daily.map((x) => x.paise), 1);
                    return <div key={day.date} title={`${day.date}: ${formatINR(day.paise)} · ${day.orders} orders`} className="flex-1 bg-ink/80 hover:bg-ink" style={{ height: `${Math.max(4, (day.paise / max) * 100)}%` }} />;
                  })}
                </div>
              )}
            </Card>
            <Card title="Payment methods">
              <dl className="space-y-3 text-sm">
                {(['razorpay', 'cod'] as const).map((m) => (
                  <div key={m} className="flex justify-between"><dt>{m === 'razorpay' ? 'Online (Razorpay)' : 'Cash on delivery'}</dt><dd className="tabular-nums">{d.paymentMethods[m].count} · {formatINR(d.paymentMethods[m].paise)}</dd></div>
                ))}
              </dl>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="Bestselling products">
              {d.bestsellers.length === 0 ? <p className="text-sm text-muted">No sales yet.</p> : (
                <ol className="space-y-2 text-sm">{d.bestsellers.map((b, i) => <li key={b.id} className="flex justify-between gap-3"><span>{i + 1}. {b.name}</span><span className="tabular-nums text-muted">{b.units} sold · {formatINR(b.paise)}</span></li>)}</ol>
              )}
            </Card>
            <Card title="Low stock" actions={<a href="#/inventory" className="text-xs underline">Inventory</a>}>
              {d.lowStock.length === 0 ? <p className="text-sm text-muted">All variants above their thresholds.</p> : (
                <Table head={['SKU', 'Product', 'Sellable']}>
                  {d.lowStock.map((v) => <tr key={v.id}><td className="px-4 py-2 font-mono text-xs">{v.sku}</td><td className="px-4 py-2">{v.productName}</td><td className="px-4 py-2">{v.sellable <= 0 ? <Badge tone="bad">Out</Badge> : <Badge tone="warn">{v.sellable}</Badge>}</td></tr>)}
                </Table>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
