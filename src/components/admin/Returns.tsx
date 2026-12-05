import { useState } from 'react';
import { RETURN_TRANSITIONS } from '@shared/order-state';
import { can } from '@shared/roles';
import { formatDateIST } from '@shared/settings';
import type { AdminRole, ReturnRequest, ReturnStatus } from '@shared/types';
import { adminCall, Badge, Button, ErrorNote, Field, Loading, Modal, MoneyInput, PageHeader, Table, TextInput, useAdmin } from './ui';

export default function Returns({ role }: { role: AdminRole }) {
  const { value, error, loading, reload } = useAdmin('listReturns');
  const [editing, setEditing] = useState<{ r: ReturnRequest; to: ReturnStatus } | null>(null);
  const write = can(role, 'returns:write');
  return (
    <div>
      <PageHeader title="Returns & exchanges" description="Approve, track pickup, receive (restocks automatically) and refund or exchange." />
      {error && <ErrorNote message={error} />}
      {loading && !value ? <Loading /> : (
        <Table head={['Requested', 'Order', 'Type', 'Items', 'Status', 'Actions']} empty={value?.length === 0}>
          {value?.map((r) => (
            <tr key={r.id}>
              <td className="px-4 py-2 text-xs">{formatDateIST(r.createdAt, true)}</td>
              <td className="px-4 py-2"><a href={`#/orders/${r.orderId}`} className="underline">{r.orderNumber}</a></td>
              <td className="px-4 py-2 capitalize">{r.type === 'issue' ? 'Damaged / defective / incorrect' : r.type}</td>
              <td className="px-4 py-2 text-xs">{r.lines.map((l) => `${l.quantity}× ${l.variantId.toUpperCase()} (${l.reason})`).join('; ')}</td>
              <td className="px-4 py-2"><Badge tone={r.status === 'rejected' ? 'bad' : ['refunded', 'exchanged', 'closed'].includes(r.status) ? 'good' : 'warn'}>{r.status.replace(/_/g, ' ')}</Badge></td>
              <td className="px-4 py-2">
                {write && <div className="flex flex-wrap gap-1">{RETURN_TRANSITIONS[r.status].map((to) => <Button key={to} size="sm" variant={to === 'rejected' ? 'danger' : 'outline'} onClick={() => setEditing({ r, to })}>{to.replace(/_/g, ' ')}</Button>)}</div>}
              </td>
            </tr>
          ))}
        </Table>
      )}
      {editing && <UpdateModal {...editing} onClose={() => setEditing(null)} onDone={() => { setEditing(null); void reload(); }} />}
    </div>
  );
}

function UpdateModal({ r, to, onClose, onDone }: { r: ReturnRequest; to: ReturnStatus; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState('');
  const [refund, setRefund] = useState<number | null>(null);
  return (
    <Modal title={`Mark ${to.replace(/_/g, ' ')}`} onClose={onClose}>
      {to === 'received' && <p className="mb-3 text-sm text-ink-soft">Returned items are added back to available stock (audited movement).</p>}
      {to === 'refunded' && <div className="mb-3"><Field label="Refund amount"><MoneyInput value={refund} onChange={setRefund} /></Field></div>}
      <Field label="Note (shared with customer)"><TextInput value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      <div className="mt-4 flex gap-2">
        <Button disabled={to === 'refunded' && !refund} onClick={async () => { const res = await adminCall('updateReturn', { returnId: r.id, status: to, note, ...(refund ? { refundPaise: refund } : {}) }, 'Return updated'); if (res) onDone(); }}>Confirm</Button>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
      </div>
    </Modal>
  );
}
