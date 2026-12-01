import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { SupportSettings } from '@shared/types';
import MediaManager from './MediaManager';
import { adminCall, Button, Card, Field, inputCls, Loading, PageHeader, TextArea, TextInput, useAdmin } from './ui';

/**
 * Support assistant settings (revision 3): name, logo, welcome message, quick actions, FAQs and the
 * human-support channels. Answers come only from what is entered here, the Contact & FAQs page and live
 * store settings — the assistant does not generate text.
 */
export default function SupportAdmin() {
  const { value, loading, reload } = useAdmin('getSupport');
  const [s, setS] = useState<SupportSettings | null>(null);
  useEffect(() => {
    if (value) setS(value);
  }, [value]);
  if (loading && !value) return <Loading />;
  if (!s) return null;
  const set = <K extends keyof SupportSettings>(k: K, v: SupportSettings[K]) => setS({ ...s, [k]: v });
  const moveAction = (i: number, d: -1 | 1) => {
    const next = [...s.quickActions];
    const [m] = next.splice(i, 1);
    if (m) next.splice(i + d, 0, m);
    set('quickActions', next);
  };
  return (
    <div className="space-y-6">
      <PageHeader title="Support assistant" description="The floating Sassy Chic Concierge on every storefront page (not checkout or admin)." actions={<Button onClick={async () => { if (await adminCall('saveSupport', s, 'Support assistant saved')) void reload(); }}>Save</Button>} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Assistant">
          <div className="space-y-3">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={s.enabled} onChange={(e) => set('enabled', e.target.checked)} /> Show the assistant on the storefront</label>
            <Field label="Assistant name"><TextInput value={s.name} maxLength={40} onChange={(e) => set('name', e.target.value)} /></Field>
            <Field label="Welcome message"><TextInput value={s.welcomeMessage} maxLength={200} onChange={(e) => set('welcomeMessage', e.target.value)} /></Field>
            <div><p className="mb-1 text-xs font-medium text-ink-soft">Launcher logo (blank = Sassy Chic monogram)</p><MediaManager value={s.logoUrl ? [{ url: s.logoUrl, alt: 'Assistant logo' }] : []} onChange={(m) => set('logoUrl', m[0]?.url ?? '')} folder="brand" max={1} kinds={['campaign']} /></div>
          </div>
        </Card>
        <Card title="Human support">
          <p className="mb-3 text-xs text-muted">Leave blank to use Settings → Contact. Questions the assistant cannot answer show these channels and a message form (messages arrive in Customer questions).</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Support email"><TextInput value={s.email} onChange={(e) => set('email', e.target.value)} /></Field>
            <Field label="Phone"><TextInput value={s.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
            <Field label="WhatsApp (with country code)"><TextInput value={s.whatsapp} placeholder="+91 …" onChange={(e) => set('whatsapp', e.target.value)} /></Field>
            <Field label="Support hours"><TextInput value={s.hours} placeholder="Mon–Sat, 10am–6pm IST" onChange={(e) => set('hours', e.target.value)} /></Field>
            <div className="sm:col-span-2"><Field label="Human support page (optional)" hint="https:// or /path, e.g. /contact"><TextInput value={s.escalationUrl} onChange={(e) => set('escalationUrl', e.target.value)} /></Field></div>
          </div>
        </Card>
        <Card title="Quick actions">
          <ul className="space-y-2">
            {s.quickActions.map((a, i) => (
              <li key={a.id} className="grid grid-cols-[auto_1fr_auto] items-center gap-2">
                <input type="checkbox" aria-label={`Show ${a.label}`} checked={a.enabled} onChange={(e) => set('quickActions', s.quickActions.map((x, j) => (j === i ? { ...x, enabled: e.target.checked } : x)))} />
                <input className={`${inputCls} py-1.5`} value={a.label} maxLength={40} aria-label="Label" onChange={(e) => set('quickActions', s.quickActions.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
                <span className="flex">
                  <button type="button" disabled={i === 0} onClick={() => moveAction(i, -1)} aria-label="Move up" className="p-1 disabled:opacity-20"><ArrowUp className="size-3.5" /></button>
                  <button type="button" disabled={i === s.quickActions.length - 1} onClick={() => moveAction(i, 1)} aria-label="Move down" className="p-1 disabled:opacity-20"><ArrowDown className="size-3.5" /></button>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">Each action uses existing site features: secure order tracking (order number + email/phone), live return/exchange and shipping policies, Find Your Fit, Ask a question, and your contact channels.</p>
        </Card>
        <Card title={`FAQs (${s.faqs.length})`} actions={s.faqs.length < 40 && <Button size="sm" variant="outline" onClick={() => set('faqs', [...s.faqs, { id: `faq-${Date.now().toString(36)}`, question: '', answer: '', keywords: [], enabled: true }])}><Plus className="size-4" /> Add FAQ</Button>}>
          <p className="mb-3 text-xs text-muted">Questions on the Contact &amp; FAQs page are searched too. Only write answers that are true today.</p>
          <div className="space-y-3">
            {s.faqs.map((f, i) => (
              <div key={f.id} className="space-y-2 border border-line p-3">
                <div className="flex items-center gap-2">
                  <input type="checkbox" checked={f.enabled} aria-label="Enabled" onChange={(e) => set('faqs', s.faqs.map((x, j) => (j === i ? { ...x, enabled: e.target.checked } : x)))} />
                  <input className={`${inputCls} py-1.5`} placeholder="Question" value={f.question} maxLength={160} aria-label="Question" onChange={(e) => set('faqs', s.faqs.map((x, j) => (j === i ? { ...x, question: e.target.value } : x)))} />
                  <button type="button" aria-label="Remove FAQ" className="p-1 text-error" onClick={() => set('faqs', s.faqs.filter((_, j) => j !== i))}><Trash2 className="size-3.5" /></button>
                </div>
                <TextArea rows={3} placeholder="Answer" value={f.answer} maxLength={1200} aria-label="Answer" onChange={(e) => set('faqs', s.faqs.map((x, j) => (j === i ? { ...x, answer: e.target.value } : x)))} />
                <div className="grid gap-2 sm:grid-cols-2">
                  <input className={`${inputCls} py-1.5 text-xs`} placeholder="Keywords, comma separated" value={f.keywords.join(', ')} aria-label="Keywords" onChange={(e) => set('faqs', s.faqs.map((x, j) => (j === i ? { ...x, keywords: e.target.value.split(',').map((k) => k.trim()).filter(Boolean).slice(0, 12) } : x)))} />
                  <input className={`${inputCls} py-1.5 text-xs`} placeholder="Link (optional) /policies/…" value={f.href ?? ''} aria-label="Link" onChange={(e) => set('faqs', s.faqs.map((x, j) => (j === i ? { ...x, href: e.target.value || undefined } : x)))} />
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
