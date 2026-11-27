import { useState } from 'react';
import { ADJUSTMENT_REASONS } from '@shared/inventory';
import { can } from '@shared/roles';
import { formatDateIST } from '@shared/settings';
import type { AdminRole } from '@shared/types';
import { adminCall, Badge, Button, ErrorNote, Field, Loading, Modal, PageHeader, Select, Table, TextInput, useAdmin } from './ui';

export default function Inventory({ role }: { role: AdminRole }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'low' | 'out'>('all');
  const { value, error, loading, reload } = useAdmin('listInventory', { search, filter });
  const [adjust, setAdjust] = useState<{ variantId: string; sku: string; current: number } | null>(null);
  const [history, setHistory] = useState<{ variantId: string; sku: string } | null>(null);
  const writable = can(role, 'inventory:write');

  return (
    <div>
      <PageHeader title="Inventory" description="SKU-level stock. Available = on hand and not yet shipped; reserved = held for unpaid checkouts." />
      <div className="mb-4 flex flex-wrap gap-3">
        <TextInput placeholder="Search SKU or product" value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-xs" aria-label="Search inventory" />
        <Select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} className="w-44" aria-label="Stock filter"><option value="all">All variants</option><option value="low">Low stock</option><option value="out">Out of stock</option></Select>
        <Button variant="outline" onClick={() => setHistory({ variantId: '', sku: 'all SKUs' })}>Movement history</Button>
      </div>
      {error && <ErrorNote message={error} />}
      {loading && !value ? <Loading /> : (
        <Table head={['SKU', 'Product', 'Colour / size', 'Available', 'Reserved', 'Sellable', 'Status', '']} empty={value?.length === 0}>
          {value?.map((v) => (
            <tr key={v.id}>
              <td className="px-4 py-2 font-mono text-xs">{v.sku}</td>
              <td className="px-4 py-2">{v.productName}</td>
              <td className="px-4 py-2">{v.colour} · {v.size}</td>
              <td className="px-4 py-2 tabular-nums">{v.availableStock}</td>
              <td className="px-4 py-2 tabular-nums">{v.reservedStock}</td>
              <td className="px-4 py-2 tabular-nums">{v.sellable <= 0 ? <Badge tone="bad">Out</Badge> : v.sellable <= v.lowStockThreshold ? <Badge tone="warn">{v.sellable} low</Badge> : v.sellable}</td>
              <td className="px-4 py-2"><Badge tone={v.status === 'active' ? 'good' : 'neutral'}>{v.status}</Badge></td>
              <td className="whitespace-nowrap px-4 py-2">
                {writable && <Button size="sm" variant="outline" onClick={() => setAdjust({ variantId: v.id, sku: v.sku, current: v.availableStock })}>Adjust</Button>}
                <Button size="sm" variant="ghost" onClick={() => setHistory({ variantId: v.id, sku: v.sku })}>History</Button>
              </td>
            </tr>
          ))}
        </Table>
      )}
      {adjust && <AdjustModal {...adjust} onClose={() => setAdjust(null)} onDone={() => { setAdjust(null); void reload(); }} />}
      {history && <HistoryModal {...history} onClose={() => setHistory(null)} />}
    </div>
  );
}

function AdjustModal({ variantId, sku, current, onClose, onDone }: { variantId: string; sku: string; current: number; onClose: () => void; onDone: () => void }) {
  const [delta, setDelta] = useState(0);
  const [reason, setReason] = useState<(typeof ADJUSTMENT_REASONS)[number]>('received_stock');
  const [note, setNote] = useState('');
  return (
    <Modal title={`Adjust stock · ${sku}`} onClose={onClose}>
      <p className="mb-4 text-sm">Current available: <strong>{current}</strong> → after: <strong>{current + delta}</strong></p>
      <div className="grid gap-4">
        <Field label="Change (use negative numbers to reduce)"><TextInput type="number" value={delta} onChange={(e) => setDelta(Math.trunc(Number(e.target.value) || 0))} /></Field>
        <Field label="Reason"><Select value={reason} onChange={(e) => setReason(e.target.value as typeof reason)}>{ADJUSTMENT_REASONS.map((r) => <option key={r} value={r}>{r.replace(/_/g, ' ')}</option>)}</Select></Field>
        <Field label="Note (optional)"><TextInput value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} /></Field>
      </div>
      <div className="mt-5 flex gap-2">
        <Button disabled={delta === 0} onClick={async () => { const r = await adminCall('adjustStock', { variantId, delta, reason, note }, 'Stock updated'); if (r) onDone(); }}>Save adjustment</Button>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
      </div>
    </Modal>
  );
}

function HistoryModal({ variantId, sku, onClose }: { variantId: string; sku: string; onClose: () => void }) {
  const { value, loading } = useAdmin('listMovements', variantId ? { variantId } : {});
  return (
    <Modal title={`Inventory movements · ${sku}`} onClose={onClose} wide>
      {loading ? <Loading /> : (
        <Table head={['When (IST)', 'SKU', 'Action', 'Change', 'Reason', 'Order', 'By']} empty={!value?.length}>
          {value?.map((m) => (
            <tr key={String(m.id)}>
              <td className="px-4 py-2 text-xs">{formatDateIST(Number(m.at), true)}</td>
              <td className="px-4 py-2 font-mono text-xs">{String(m.sku ?? '')}</td>
              <td className="px-4 py-2">{String(m.action)}</td>
              <td className="px-4 py-2 tabular-nums">{Number(m.delta) > 0 ? `+${String(m.delta)}` : String(m.delta ?? 0)}{m.action === 'reserve' || m.action === 'release' ? ` (${String(m.action)} ${String(m.quantity)})` : ''}</td>
              <td className="px-4 py-2 text-xs">{String(m.reason ?? '').replace(/_/g, ' ')}{m.note ? ` — ${String(m.note)}` : ''}</td>
              <td className="px-4 py-2 font-mono text-xs">{m.orderId ? String(m.orderId).slice(0, 10) : ''}</td>
              <td className="px-4 py-2 text-xs">{String(m.actor ?? '')}</td>
            </tr>
          ))}
        </Table>
      )}
    </Modal>
  );
}
