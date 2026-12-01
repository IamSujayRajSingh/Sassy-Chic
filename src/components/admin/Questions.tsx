import { Mail, MessageCircle } from 'lucide-react';
import { useState } from 'react';
import { can } from '@shared/roles';
import { formatDateIST } from '@shared/settings';
import type { AdminRole, ProductQuestion } from '@shared/types';
import { adminCall, Badge, Button, Card, ErrorNote, Field, Loading, Modal, PageHeader, Select, TextArea, useAdmin } from './ui';

/**
 * Customer questions (revision 3): "Ask a question" from product pages and messages sent through the
 * support assistant. Contact details are personal data — reply from the store's own email/WhatsApp only.
 */
export default function Questions({ role }: { role: AdminRole }) {
  const [status, setStatus] = useState<'' | 'open' | 'resolved'>('open');
  const { value, error, loading, reload } = useAdmin('listQuestions', { status });
  const [open, setOpen] = useState<ProductQuestion | null>(null);
  const writable = can(role, 'customers:write');
  return (
    <div className="space-y-6">
      <PageHeader title="Customer questions" description="Product questions and support messages. Reply by email or WhatsApp, then mark the question resolved." />
      <div className="flex gap-3">
        <Select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="w-44" aria-label="Status"><option value="open">Open</option><option value="resolved">Resolved</option><option value="">All</option></Select>
      </div>
      {error && <ErrorNote message={error} />}
      {loading && !value ? <Loading /> : (
        <Card>
          {!value?.length ? <p className="text-sm text-muted">No {status || ''} questions.</p> : (
            <ul className="divide-y divide-line">
              {value.map((q) => (
                <li key={q.id}>
                  <button type="button" className="flex w-full flex-wrap items-start gap-3 py-3 text-left hover:bg-canvas" onClick={() => setOpen(q)}>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{q.productName || 'General message'}{q.variantLabel ? <span className="font-normal text-muted"> · {q.variantLabel}</span> : null}</span>
                      <span className="line-clamp-2 block text-sm text-ink-soft">{q.question}</span>
                      <span className="text-xs text-muted">{q.name} · {formatDateIST(q.createdAt, true)} · {q.source === 'assistant' ? 'Support assistant' : 'Product page'}</span>
                    </span>
                    <Badge tone={q.status === 'open' ? 'warn' : 'good'}>{q.status}</Badge>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
      {open && <QuestionModal q={open} writable={writable} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); void reload(); }} />}
    </div>
  );
}

function QuestionModal({ q, writable, onClose, onSaved }: { q: ProductQuestion; writable: boolean; onClose: () => void; onSaved: () => void }) {
  const [note, setNote] = useState(q.note);
  const subject = encodeURIComponent(`Re: your question${q.productName ? ` about ${q.productName}` : ''} — Sassy Chic`);
  const wa = q.phone.replace(/[^0-9]/g, '');
  return (
    <Modal title={q.productName || 'General message'} onClose={onClose}>
      <div className="space-y-4 text-sm">
        {q.productSlug && <p><a className="underline" href={`/products/${q.productSlug}`} target="_blank" rel="noreferrer">View product</a>{q.variantLabel ? ` · ${q.variantLabel}` : ''}</p>}
        <blockquote className="whitespace-pre-line border-l-2 border-line-strong pl-3">{q.question}</blockquote>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          <dt className="text-muted">Name</dt><dd>{q.name}</dd>
          <dt className="text-muted">Email</dt><dd>{q.email}</dd>
          {q.phone && <><dt className="text-muted">Mobile</dt><dd>{q.phone}</dd></>}
          <dt className="text-muted">Received</dt><dd>{formatDateIST(q.createdAt, true)}</dd>
          {q.resolvedAt && <><dt className="text-muted">Resolved</dt><dd>{formatDateIST(q.resolvedAt, true)}{q.resolvedBy ? ` by ${q.resolvedBy}` : ''}</dd></>}
        </dl>
        <div className="flex flex-wrap gap-2">
          <a className="inline-flex h-9 items-center gap-2 border border-line-strong px-3" href={`mailto:${q.email}?subject=${subject}`}><Mail className="size-4" /> Reply by email</a>
          {wa && <a className="inline-flex h-9 items-center gap-2 border border-line-strong px-3" href={`https://wa.me/${wa.length === 10 ? `91${wa}` : wa}`} target="_blank" rel="noopener noreferrer"><MessageCircle className="size-4" /> WhatsApp</a>}
        </div>
        {writable && <Field label="Internal note (staff only)"><TextArea rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} /></Field>}
      </div>
      {writable && (
        <div className="mt-5 flex gap-2">
          {q.status === 'open'
            ? <Button onClick={async () => { if (await adminCall('updateQuestion', { id: q.id, status: 'resolved', note }, 'Marked resolved')) onSaved(); }}>Mark resolved</Button>
            : <Button variant="outline" onClick={async () => { if (await adminCall('updateQuestion', { id: q.id, status: 'open', note }, 'Reopened')) onSaved(); }}>Reopen</Button>}
          <Button variant="outline" onClick={async () => { if (await adminCall('updateQuestion', { id: q.id, status: q.status, note }, 'Note saved')) onSaved(); }}>Save note</Button>
        </div>
      )}
    </Modal>
  );
}
