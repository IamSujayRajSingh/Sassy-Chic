import { Plus } from 'lucide-react';
import { useState } from 'react';
import { formatINR } from '@shared/money';
import type { Coupon } from '@shared/types';
import { adminCall, Badge, Button, ErrorNote, Field, Loading, Modal, MoneyInput, PageHeader, Select, Table, TextInput, useAdmin } from './ui';

const blank: Omit<Coupon, 'usedCount'> = { code: '', description: '', type: 'percent', value: 10, maxDiscountPaise: null, minOrderPaise: 0, productIds: [], collectionIds: [], categoryIds: [], firstOrderOnly: false, usageLimit: null, perCustomerLimit: 1, startsAt: null, endsAt: null, active: true };
const toLocal = (ms: number | null) => (ms ? new Date(ms - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');

export default function Coupons() {
  const { value, error, loading, reload } = useAdmin('listCoupons');
  const content = useAdmin('getContent');
  const [editing, setEditing] = useState<Omit<Coupon, 'usedCount'> | null>(null);
  return (
    <div>
      <PageHeader title="Coupons" description="Eligibility, limits and discounts are validated on the server at quote and order time." actions={<Button onClick={() => setEditing({ ...blank })}><Plus className="size-4" /> New coupon</Button>} />
      {error && <ErrorNote message={error} />}
      {loading && !value ? <Loading /> : (
        <Table head={['Code', 'Discount', 'Conditions', 'Used', 'Validity', 'Status', '']} empty={value?.length === 0}>
          {value?.map((c) => (
            <tr key={c.code}>
              <td className="px-4 py-2 font-mono font-semibold">{c.code}<span className="block font-sans text-xs font-normal text-muted">{c.description}</span></td>
              <td className="px-4 py-2">{c.type === 'percent' ? `${c.value}%` : formatINR(c.value)}{c.maxDiscountPaise ? ` (max ${formatINR(c.maxDiscountPaise)})` : ''}</td>
              <td className="px-4 py-2 text-xs">{[c.minOrderPaise ? `Min ${formatINR(c.minOrderPaise)}` : '', c.firstOrderOnly ? 'First order' : '', c.categoryIds.length ? `${c.categoryIds.length} categories` : '', c.collectionIds.length ? `${c.collectionIds.length} collections` : '', c.productIds.length ? `${c.productIds.length} products` : ''].filter(Boolean).join(' · ') || 'Whole order'}</td>
              <td className="px-4 py-2">{c.usedCount}{c.usageLimit ? ` / ${c.usageLimit}` : ''}</td>
              <td className="px-4 py-2 text-xs">{c.startsAt ? new Date(c.startsAt).toLocaleDateString('en-IN') : 'Now'} → {c.endsAt ? new Date(c.endsAt).toLocaleDateString('en-IN') : 'No expiry'}</td>
              <td className="px-4 py-2"><Badge tone={c.active ? 'good' : 'neutral'}>{c.active ? 'Active' : 'Inactive'}</Badge></td>
              <td className="px-4 py-2"><Button size="sm" variant="ghost" onClick={() => { const { usedCount: _u, ...rest } = c; void _u; setEditing(rest); }}>Edit</Button></td>
            </tr>
          ))}
        </Table>
      )}
      {editing && (
        <Modal title={editing.code ? `Coupon ${editing.code}` : 'New coupon'} onClose={() => setEditing(null)}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Code"><TextInput value={editing.code} onChange={(e) => setEditing({ ...editing, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '') })} /></Field>
            <Field label="Status"><Select value={editing.active ? '1' : '0'} onChange={(e) => setEditing({ ...editing, active: e.target.value === '1' })}><option value="1">Active</option><option value="0">Inactive</option></Select></Field>
            <div className="sm:col-span-2"><Field label="Description (shown to customers)"><TextInput value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} /></Field></div>
            <Field label="Type"><Select value={editing.type} onChange={(e) => setEditing({ ...editing, type: e.target.value as Coupon['type'], value: e.target.value === 'percent' ? 10 : 50000 })}><option value="percent">Percentage</option><option value="fixed">Fixed amount</option></Select></Field>
            {editing.type === 'percent' ? <Field label="Percent off"><TextInput type="number" min={1} max={90} value={editing.value} onChange={(e) => setEditing({ ...editing, value: Number(e.target.value) })} /></Field> : <Field label="Amount off"><MoneyInput value={editing.value} onChange={(v) => setEditing({ ...editing, value: v ?? 0 })} /></Field>}
            <Field label="Maximum discount (optional)"><MoneyInput value={editing.maxDiscountPaise} onChange={(v) => setEditing({ ...editing, maxDiscountPaise: v })} /></Field>
            <Field label="Minimum order"><MoneyInput value={editing.minOrderPaise} onChange={(v) => setEditing({ ...editing, minOrderPaise: v ?? 0 })} /></Field>
            <Field label="Total uses (blank = unlimited)"><TextInput type="number" min={1} value={editing.usageLimit ?? ''} onChange={(e) => setEditing({ ...editing, usageLimit: e.target.value ? Number(e.target.value) : null })} /></Field>
            <Field label="Uses per customer"><TextInput type="number" min={1} value={editing.perCustomerLimit ?? ''} onChange={(e) => setEditing({ ...editing, perCustomerLimit: e.target.value ? Number(e.target.value) : null })} /></Field>
            <Field label="Starts"><TextInput type="datetime-local" value={toLocal(editing.startsAt)} onChange={(e) => setEditing({ ...editing, startsAt: e.target.value ? new Date(e.target.value).getTime() : null })} /></Field>
            <Field label="Expires"><TextInput type="datetime-local" value={toLocal(editing.endsAt)} onChange={(e) => setEditing({ ...editing, endsAt: e.target.value ? new Date(e.target.value).getTime() : null })} /></Field>
            <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={editing.firstOrderOnly} onChange={(e) => setEditing({ ...editing, firstOrderOnly: e.target.checked })} /> First order only</label>
            <fieldset className="sm:col-span-2"><legend className="mb-1 text-xs font-medium text-ink-soft">Limit to categories (optional)</legend>{content.value?.categories.map((c) => <label key={c.id} className="mr-3 inline-flex items-center gap-1.5 text-sm"><input type="checkbox" checked={editing.categoryIds.includes(c.id)} onChange={(e) => setEditing({ ...editing, categoryIds: e.target.checked ? [...editing.categoryIds, c.id] : editing.categoryIds.filter((x) => x !== c.id) })} />{c.name}</label>)}</fieldset>
            <fieldset className="sm:col-span-2"><legend className="mb-1 text-xs font-medium text-ink-soft">Limit to collections (optional)</legend>{content.value?.collections.map((c) => <label key={c.id} className="mr-3 inline-flex items-center gap-1.5 text-sm"><input type="checkbox" checked={editing.collectionIds.includes(c.id)} onChange={(e) => setEditing({ ...editing, collectionIds: e.target.checked ? [...editing.collectionIds, c.id] : editing.collectionIds.filter((x) => x !== c.id) })} />{c.name}</label>)}</fieldset>
            <div className="sm:col-span-2"><Field label="Limit to product ids (comma-separated, optional)"><TextInput value={editing.productIds.join(',')} onChange={(e) => setEditing({ ...editing, productIds: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })} /></Field></div>
          </div>
          <div className="mt-5 flex gap-2"><Button onClick={async () => { if (await adminCall('saveCoupon', editing, 'Coupon saved')) { setEditing(null); void reload(); } }}>Save coupon</Button><Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button></div>
        </Modal>
      )}
    </div>
  );
}
