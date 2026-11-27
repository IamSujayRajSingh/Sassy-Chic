import { useState } from 'react';
import { ADMIN_ROLES } from '@shared/roles';
import { formatDateIST } from '@shared/settings';
import { adminCall, Button, Card, Field, Loading, PageHeader, Select, Table, TextInput, useAdmin } from './ui';

export default function Team() {
  const team = useAdmin('listTeam');
  const log = useAdmin('auditLog');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('store_manager');
  return (
    <div className="space-y-6">
      <PageHeader title="Team & audit log" description="Roles are Firebase custom claims set by the server. Users must have a verified email before receiving a role." />
      <Card title="Grant or change a role">
        <div className="grid gap-3 sm:grid-cols-[1fr_220px_auto] sm:items-end">
          <Field label="Account email"><TextInput type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label="Role"><Select value={role} onChange={(e) => setRole(e.target.value)}>{ADMIN_ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}<option value="">Remove access</option></Select></Field>
          <Button onClick={async () => { if (await adminCall('setRole', { email, role: role || null }, 'Role updated')) { setEmail(''); void team.reload(); void log.reload(); } }}>Apply</Button>
        </div>
        <ul className="mt-4 grid gap-1 text-xs text-muted sm:grid-cols-2">{ADMIN_ROLES.map((r) => <li key={r.value}><strong className="text-ink">{r.label}:</strong> {r.description}</li>)}</ul>
      </Card>
      <Card title="Administrators">
        {team.loading && !team.value ? <Loading /> : (
          <Table head={['Email', 'Role', 'Updated', 'By']} empty={team.value?.length === 0}>
            {team.value?.map((m) => <tr key={m.uid}><td className="px-4 py-2">{m.email}</td><td className="px-4 py-2">{ADMIN_ROLES.find((r) => r.value === m.role)?.label ?? m.role}</td><td className="px-4 py-2 text-xs">{formatDateIST(m.updatedAt, true)}</td><td className="px-4 py-2 text-xs">{m.updatedBy}</td></tr>)}
          </Table>
        )}
      </Card>
      <Card title="Audit log (latest 200)">
        {log.loading && !log.value ? <Loading /> : (
          <Table head={['When (IST)', 'Who', 'Action', 'Target', 'Details']} empty={log.value?.length === 0}>
            {log.value?.map((e) => <tr key={String(e.id)}><td className="whitespace-nowrap px-4 py-2 text-xs">{formatDateIST(Number(e.at), true)}</td><td className="px-4 py-2 text-xs">{String(e.actorEmail ?? e.actorUid)}</td><td className="px-4 py-2 font-mono text-xs">{String(e.action)}</td><td className="px-4 py-2 font-mono text-xs">{String(e.target).slice(0, 24)}</td><td className="max-w-xs truncate px-4 py-2 text-xs text-muted">{JSON.stringify(e.details)}</td></tr>)}
          </Table>
        )}
      </Card>
    </div>
  );
}
