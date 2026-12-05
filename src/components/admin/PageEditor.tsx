import { useState } from 'react';
import { renderPolicy } from '@shared/policy';
import { formatDateIST, publicSettings } from '@shared/settings';
import type { AboutContent, ContentPage, PageRevision, StoreSettings } from '@shared/types';
import { adminCall, Badge, Button, Field, Modal, TextArea, TextInput } from './ui';

export type EditablePage = Omit<ContentPage, 'updatedAt'> & { updatedAt?: number };

/** "Title | text" per line ⇄ list of pairs (keeps the About editor simple and safe). */
const toLines = (items: { title: string; text: string }[]) => items.map((i) => `${i.title} | ${i.text}`).join('\n');
const fromLines = (value: string) => value.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const [title = '', ...rest] = l.split('|'); return { title: title.trim(), text: rest.join('|').trim() }; });
const glanceToLines = (g: ContentPage['glance']) => (g ?? []).map((x) => `${x.label} | ${x.value}`).join('\n');
const linesToGlance = (v: string) => fromLines(v).map((x) => ({ label: x.title, value: x.text }));
const catsToLines = (c: AboutContent['everyday']['categories']) => c.map((x) => `${x.label} | ${x.href}`).join('\n');
const linesToCats = (v: string) => fromLines(v).map((x) => ({ label: x.title, href: x.text }));

const PREVIEW_WIDGETS = {
  'grievance-officer': '<p><em>[Grievance Officer details from Settings]</em></p>',
  'support-contact': '<p><em>[Customer support card from Settings]</em></p>',
};

/**
 * Page editor with draft → publish workflow. Policies are legal documents: drafts can be prepared by content
 * managers; publishing a policy needs the settings permission and is recorded in the revision history.
 */
export default function PageEditor({ initial, settings, hasDraft, onClose, onSaved }: { initial: EditablePage; settings: StoreSettings; hasDraft: boolean; onClose: () => void; onSaved: () => void }) {
  const [page, setPage] = useState<EditablePage>(initial);
  const [history, setHistory] = useState<PageRevision[] | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof EditablePage>(k: K, v: EditablePage[K]) => setPage({ ...page, [k]: v });
  const about = page.about;
  const setAbout = (next: Partial<AboutContent>) => about && set('about', { ...about, ...next });
  const policy = page.layout === 'policy';

  const save = async (publish: boolean) => {
    if (publish && !confirm(policy ? 'Publish this policy to the live website? Customers will see it immediately. Make sure the wording has been approved.' : 'Publish this page to the live website?')) return;
    setBusy(true);
    const { updatedAt: _u, ...data } = page as EditablePage & { savedBy?: string };
    void _u;
    delete (data as { savedBy?: string }).savedBy;
    const r = await adminCall('savePage', { ...data, publish }, publish ? 'Published' : 'Draft saved');
    setBusy(false);
    if (r) onSaved();
  };

  const preview = (() => {
    if (page.layout === 'about') return '';
    const { introHtml, sections } = renderPolicy(page.body, publicSettings(settings), { widgets: PREVIEW_WIDGETS });
    return introHtml + sections.map((s) => `<h2>${s.number}. ${s.title}</h2>${s.html}`).join('');
  })();

  return (
    <Modal title={`Edit · ${page.title}`} onClose={onClose} wide>
      <div className="mb-4 flex flex-wrap items-center gap-2 text-xs">
        {hasDraft ? <Badge tone="warn">Editing unpublished draft</Badge> : <Badge>Editing published version</Badge>}
        <span className="text-muted">/{page.slug}</span>
        <Button size="sm" variant="ghost" onClick={async () => setHistory(((await adminCall('listPageRevisions', { slug: page.slug })) as PageRevision[] | null) ?? [])}>Publication history</Button>
      </div>
      {history && (
        <div className="mb-4 max-h-48 overflow-auto border border-line p-3 text-xs">
          {history.length === 0 ? <p className="text-muted">Not published from the dashboard yet.</p> : (
            <ul className="divide-y divide-line">
              {history.map((h) => <li key={h.id} className="flex items-center justify-between gap-2 py-1.5"><span>{formatDateIST(h.publishedAt, true)} · {h.publishedBy}{h.page.effectiveDate ? ` · effective ${h.page.effectiveDate}` : ''}</span><Button size="sm" variant="ghost" onClick={() => setPage({ ...h.page })}>Load into editor</Button></li>)}
            </ul>
          )}
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <Field label="Title"><TextInput value={page.title} onChange={(e) => set('title', e.target.value)} /></Field>
          <Field label="Meta description"><TextInput value={page.seoDescription ?? ''} maxLength={170} onChange={(e) => set('seoDescription', e.target.value)} /></Field>
          {policy && (
            <>
              <Field label="Introduction"><TextArea rows={2} value={page.intro ?? ''} onChange={(e) => set('intro', e.target.value)} /></Field>
              <Field label="Last updated (YYYY-MM-DD)" hint="Change this whenever the wording changes"><TextInput value={page.effectiveDate ?? ''} placeholder="2026-12-01" onChange={(e) => set('effectiveDate', e.target.value)} /></Field>
              <Field label="At a glance (one per line: Label | Value)"><TextArea rows={4} value={glanceToLines(page.glance)} onChange={(e) => set('glance', linesToGlance(e.target.value))} className="font-mono text-xs" /></Field>
              <Field label="Policy text" hint="## Heading = numbered section · ### Sub-heading · - list · 1. steps · | a | b | table · > notice · {returnDays} {exchangeDays} {processingTime} {metroDelivery} {otherDelivery} {supportEmail} · {{grievance-officer}} {{support-contact}}">
                <TextArea rows={18} value={page.body} onChange={(e) => set('body', e.target.value)} className="font-mono text-xs" />
              </Field>
              <Field label="Closing band: eyebrow / title"><div className="grid grid-cols-2 gap-2"><TextInput value={page.closing?.eyebrow ?? ''} onChange={(e) => set('closing', { text: '', ...page.closing, eyebrow: e.target.value })} /><TextInput value={page.closing?.title ?? ''} onChange={(e) => set('closing', { text: '', ...page.closing, title: e.target.value })} /></div></Field>
              <Field label="Closing band: text"><TextArea rows={2} value={page.closing?.text ?? ''} onChange={(e) => set('closing', { ...page.closing, text: e.target.value })} /></Field>
              <Field label="Closing band: sign-off"><TextInput value={page.closing?.signoff ?? ''} onChange={(e) => set('closing', { text: '', ...page.closing, signoff: e.target.value })} /></Field>
            </>
          )}
          {page.layout === 'about' && about && (
            <>
              <Field label="Hero eyebrow / headline"><div className="grid gap-2"><TextInput value={about.hero.eyebrow} onChange={(e) => setAbout({ hero: { ...about.hero, eyebrow: e.target.value } })} /><TextInput value={about.hero.title} onChange={(e) => setAbout({ hero: { ...about.hero, title: e.target.value } })} /></div></Field>
              <Field label="Hero description"><TextArea rows={3} value={about.hero.lead} onChange={(e) => setAbout({ hero: { ...about.hero, lead: e.target.value } })} /></Field>
              <Field label="Our story: eyebrow / heading"><div className="grid grid-cols-2 gap-2"><TextInput value={about.story.eyebrow} onChange={(e) => setAbout({ story: { ...about.story, eyebrow: e.target.value } })} /><TextInput value={about.story.title} onChange={(e) => setAbout({ story: { ...about.story, title: e.target.value } })} /></div></Field>
              <Field label="Our story (blank line between paragraphs)"><TextArea rows={6} value={about.story.paragraphs.join('\n\n')} onChange={(e) => setAbout({ story: { ...about.story, paragraphs: e.target.value.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean) } })} /></Field>
              <Field label="Values heading / subheading"><div className="grid grid-cols-2 gap-2"><TextInput value={about.values.title} onChange={(e) => setAbout({ values: { ...about.values, title: e.target.value } })} /><TextInput value={about.values.subtitle} onChange={(e) => setAbout({ values: { ...about.values, subtitle: e.target.value } })} /></div></Field>
              <Field label="Values (Title | description per line)"><TextArea rows={4} value={toLines(about.values.items)} onChange={(e) => setAbout({ values: { ...about.values, items: fromLines(e.target.value) } })} className="font-mono text-xs" /></Field>
              <Field label="Everyday heading / subheading"><div className="grid grid-cols-2 gap-2"><TextInput value={about.everyday.title} onChange={(e) => setAbout({ everyday: { ...about.everyday, title: e.target.value } })} /><TextInput value={about.everyday.subtitle} onChange={(e) => setAbout({ everyday: { ...about.everyday, subtitle: e.target.value } })} /></div></Field>
              <Field label="Categories (Label | /collections/… link per line)" hint="Links to collections that don’t exist are shown as plain text"><TextArea rows={6} value={catsToLines(about.everyday.categories)} onChange={(e) => setAbout({ everyday: { ...about.everyday, categories: linesToCats(e.target.value) } })} className="font-mono text-xs" /></Field>
              <Field label="Who we dress (Title | description per line)"><TextArea rows={3} value={toLines(about.everyday.audiences)} onChange={(e) => setAbout({ everyday: { ...about.everyday, audiences: fromLines(e.target.value) } })} className="font-mono text-xs" /></Field>
              <Field label="Quality heading / subheading"><div className="grid grid-cols-2 gap-2"><TextInput value={about.quality.title} onChange={(e) => setAbout({ quality: { ...about.quality, title: e.target.value } })} /><TextInput value={about.quality.subtitle} onChange={(e) => setAbout({ quality: { ...about.quality, subtitle: e.target.value } })} /></div></Field>
              <Field label="Quality principles (Title | description per line)"><TextArea rows={4} value={toLines(about.quality.items)} onChange={(e) => setAbout({ quality: { ...about.quality, items: fromLines(e.target.value) } })} className="font-mono text-xs" /></Field>
              <Field label="What's next: eyebrow / heading"><div className="grid grid-cols-2 gap-2"><TextInput value={about.next.eyebrow} onChange={(e) => setAbout({ next: { ...about.next, eyebrow: e.target.value } })} /><TextInput value={about.next.title} onChange={(e) => setAbout({ next: { ...about.next, title: e.target.value } })} /></div></Field>
              <Field label="What's next: text"><TextArea rows={3} value={about.next.text} onChange={(e) => setAbout({ next: { ...about.next, text: e.target.value } })} /></Field>
              <Field label="Tagline"><TextInput value={about.next.tagline} onChange={(e) => setAbout({ next: { ...about.next, tagline: e.target.value } })} /></Field>
              <Field label="Button label / link"><div className="grid grid-cols-2 gap-2"><TextInput value={about.next.ctaLabel} onChange={(e) => setAbout({ next: { ...about.next, ctaLabel: e.target.value } })} /><TextInput value={about.next.ctaHref} onChange={(e) => setAbout({ next: { ...about.next, ctaHref: e.target.value } })} /></div></Field>
              <Field label="Contact heading" hint="Email and WhatsApp come from Settings → Contact"><TextInput value={about.contactTitle} onChange={(e) => setAbout({ contactTitle: e.target.value })} /></Field>
            </>
          )}
          {!page.layout && <Field label="Content"><TextArea rows={18} value={page.body} onChange={(e) => set('body', e.target.value)} className="font-mono text-xs" /></Field>}
        </div>
        <div>
          <p className="mb-1 text-xs font-medium text-ink-soft">Preview</p>
          {page.layout === 'about' ? <p className="border border-line p-4 text-sm text-muted">Save a draft and open the page on the storefront preview to review the About layout.</p> : <div className="prose-sc policy-prose max-h-[70vh] overflow-auto border border-line p-4 text-sm" dangerouslySetInnerHTML={{ __html: preview }} />}
        </div>
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        <Button disabled={busy} variant="outline" onClick={() => save(false)}>Save draft</Button>
        <Button disabled={busy} onClick={() => save(true)}>Publish</Button>
        {hasDraft && <Button disabled={busy} variant="danger" onClick={async () => { if (confirm('Discard this draft? The published page stays as it is.') && (await adminCall('discardPageDraft', { slug: page.slug }, 'Draft discarded'))) onSaved(); }}>Discard draft</Button>}
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
      </div>
    </Modal>
  );
}
