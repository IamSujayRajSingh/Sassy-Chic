import { useState } from 'react';
import { formatINR } from '@shared/money';
import { ORDER_STATUS_LABEL } from '@shared/order-state';
import { can } from '@shared/roles';
import { formatDateIST } from '@shared/settings';
import type { AdminRole } from '@shared/types';
import { go } from './AdminApp';
import { adminCall, Badge, Button, Card, ErrorNote, Loading, PageHeader, Table, TextInput, useAdmin } from './ui';

export default function Customers({ id, role }: { id?: string; role: AdminRole }) {
  return id ? <CustomerDetail customerKey={id} role={role} /> : <CustomerList />;
}

function CustomerList() {
  const [search, setSearch] = useState('');
  const { value, error, loading } = useAdmin('listCustomers', { search });
  return (
    <div>
      <PageHeader title="Customers" description="Built from real orders. Segments: first-time, repeat, loyal (3+ orders). Personal data export is restricted to Super Admins." />
      <TextInput placeholder="Search name, email or phone" value={search} onChange={(e) => setSearch(e.target.value)} className="mb-4 max-w-xs" aria-label="Search customers" />
      {error && <ErrorNote message={error} />}
      {loading && !value ? <Loading /> : (
        <Table head={['Customer', 'Segment', 'Orders', 'Lifetime sales', 'Returns', 'Last order']} empty={value?.length === 0}>
          {value?.map((c) => (
            <tr key={c.key} className="cursor-pointer hover:bg-canvas" onClick={() => go(`customers/${encodeURIComponent(c.key)}`)}>
              <td className="px-4 py-2">{c.name}<span className="block text-xs text-muted">{c.email} · {c.uid ? 'Account' : 'Guest'}</span></td>
              <td className="px-4 py-2"><Badge tone={c.orders >= 3 ? 'good' : 'neutral'}>{c.segment}</Badge></td>
              <td className="px-4 py-2">{c.orders}</td>
              <td className="px-4 py-2 tabular-nums">{formatINR(c.salesPaise)}</td>
              <td className="px-4 py-2">{c.returns}</td>
              <td className="px-4 py-2 text-xs">{formatDateIST(c.lastOrderAt)}</td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}

function CustomerDetail({ customerKey, role }: { customerKey: string; role: AdminRole }) {
  const { value, error, loading, reload } = useAdmin('getCustomer', { key: customerKey });
  const [note, setNote] = useState('');
  if (error) return <ErrorNote message={error} />;
  if (loading && !value) return <Loading />;
  if (!value) return null;
  const first = value.orders[0];
  return (
    <div>
      <PageHeader title={first?.customer.name ?? 'Customer'} description={first ? `${first.customer.email} · ${first.customer.phone}` : ''} actions={<Button variant="ghost" onClick={() => go('customers')}>← Customers</Button>} />
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <Card title={`Orders (${value.orders.length})`}>
          <Table head={['Order', 'Date', 'Status', 'Total']}>
            {value.orders.map((o) => <tr key={o.id} className="cursor-pointer hover:bg-canvas" onClick={() => go(`orders/${o.id}`)}><td className="px-4 py-2">{o.number}</td><td className="px-4 py-2 text-xs">{formatDateIST(o.createdAt)}</td><td className="px-4 py-2">{ORDER_STATUS_LABEL[o.orderStatus]}</td><td className="px-4 py-2 tabular-nums">{formatINR(o.totalPaise)}</td></tr>)}
          </Table>
        </Card>
        <div className="space-y-6">
          <Card title="Lifetime">
            <p className="text-sm">Orders: {value.stats?.orderCount ?? 0}</p>
            <p className="text-sm">Sales: {formatINR(value.stats?.lifetimePaise ?? 0)}</p>
          </Card>
          <Card title="Notes">
            <ul className="mb-3 space-y-2 text-sm">{value.notes.map((n) => <li key={n.at} className="bg-canvas p-2">{n.text}<span className="block text-xs text-muted">{n.by} · {formatDateIST(n.at, true)}</span></li>)}</ul>
            {can(role, 'customers:write') && <div className="flex gap-2"><TextInput value={note} onChange={(e) => setNote(e.target.value)} aria-label="Customer note" /><Button disabled={!note.trim()} onClick={async () => { if (await adminCall('addCustomerNote', { key: customerKey, text: note }, 'Note saved')) { setNote(''); void reload(); } }}>Add</Button></div>}
          </Card>
        </div>
      </div>
    </div>
  );
}
