import { useState } from 'react';
import { renderMarkdown } from '@shared/markdown';
import { PAGES } from '@shared/sample-data';
import type { ContentPage, FooterLinkGroup, SizeGuide } from '@shared/types';
import { adminCall, Button, Card, Field, Loading, Modal, PageHeader, Select, TextArea, TextInput, useAdmin } from './ui';

export default function Pages() {
  const { value, loading, reload } = useAdmin('getContent');
  const [page, setPage] = useState<Pick<ContentPage, 'slug' | 'title' | 'body' | 'seoDescription'> | null>(null);
  const [guide, setGuide] = useState<SizeGuide | null>(null);
  const [footer, setFooter] = useState<FooterLinkGroup[] | null>(null);
  if (loading && !value) return <Loading />;
  if (!value) return null;
  const groups = footer ?? value.footer;
  return (
    <div className="space-y-6">
      <PageHeader title="Pages & size guides" description="About, contact/FAQ, policies, lookbook copy, size charts and footer links. Text uses simple formatting: ## Heading, - list, **bold**, [link](/path)." />
      <Card title="Pages">
        <ul className="divide-y divide-line">
          {value.pages.map((p) => <li key={p.slug} className="flex items-center justify-between py-2 text-sm"><span>{p.title} <span className="text-xs text-muted">/{p.slug}</span></span><Button size="sm" variant="ghost" onClick={() => setPage(p)}>Edit</Button></li>)}
          {/* Standard pages not yet saved (e.g. Careers from revision 3) show their default copy on the site until created here. */}
          {PAGES.filter((d) => !value.pages.some((p) => p.slug === d.slug)).map((d) => <li key={d.slug} className="flex items-center justify-between py-2 text-sm"><span>{d.title} <span className="text-xs text-muted">/{d.slug} · showing default copy</span></span><Button size="sm" variant="outline" onClick={() => setPage({ slug: d.slug, title: d.title, body: d.body, seoDescription: d.seoDescription })}>Create</Button></li>)}
        </ul>
      </Card>
      <Card title="Size guides" actions={<Button size="sm" variant="outline" onClick={() => setGuide({ id: '', name: '', unit: 'in', columns: ['Bust', 'Waist', 'Hip'], rows: ['XS', 'S', 'M', 'L', 'XL'].map((s) => ({ size: s, values: ['', '', ''] })) })}>Add size guide</Button>}>
        <ul className="divide-y divide-line">{value.sizeGuides.map((g) => <li key={g.id} className="flex items-center justify-between py-2 text-sm"><span>{g.name}</span><Button size="sm" variant="ghost" onClick={() => setGuide(g)}>Edit</Button></li>)}</ul>
      </Card>
      <Card title="Footer links" actions={<Button size="sm" onClick={async () => { if (await adminCall('saveFooter', groups, 'Footer saved')) { setFooter(null); void reload(); } }}>Save footer</Button>}>
        <div className="grid gap-4 lg:grid-cols-3">
          {groups.map((g, gi) => (
            <div key={gi} className="border border-line p-3">
              <TextInput value={g.title} aria-label="Column title" onChange={(e) => setFooter(groups.map((x, j) => (j === gi ? { ...x, title: e.target.value } : x)))} className="mb-2 font-semibold" />
              {g.links.map((l, li) => (
                <div key={li} className="mb-1 grid grid-cols-[1fr_1fr_auto] gap-1">
                  <TextInput value={l.label} aria-label="Link label" className="py-1 text-xs" onChange={(e) => setFooter(groups.map((x, j) => (j === gi ? { ...x, links: x.links.map((y, k) => (k === li ? { ...y, label: e.target.value } : y)) } : x)))} />
                  <TextInput value={l.href} aria-label="Link URL" className="py-1 text-xs" onChange={(e) => setFooter(groups.map((x, j) => (j === gi ? { ...x, links: x.links.map((y, k) => (k === li ? { ...y, href: e.target.value } : y)) } : x)))} />
                  <button type="button" className="text-xs text-error" onClick={() => setFooter(groups.map((x, j) => (j === gi ? { ...x, links: x.links.filter((_, k) => k !== li) } : x)))}>×</button>
                </div>
              ))}
              <button type="button" className="mt-1 text-xs underline" onClick={() => setFooter(groups.map((x, j) => (j === gi ? { ...x, links: [...x.links, { label: 'New link', href: '/' }] } : x)))}>Add link</button>
            </div>
          ))}
        </div>
      </Card>

      {page && (
        <Modal title={`Edit · ${page.title}`} onClose={() => setPage(null)} wide>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-3">
              <Field label="Title"><TextInput value={page.title} onChange={(e) => setPage({ ...page, title: e.target.value })} /></Field>
              <Field label="Meta description"><TextInput value={page.seoDescription ?? ''} maxLength={170} onChange={(e) => setPage({ ...page, seoDescription: e.target.value })} /></Field>
              <Field label="Content"><TextArea rows={18} value={page.body} onChange={(e) => setPage({ ...page, body: e.target.value })} className="font-mono text-xs" /></Field>
            </div>
            <div><p className="mb-1 text-xs font-medium text-ink-soft">Preview</p><div className="prose-sc max-h-[60vh] overflow-auto border border-line p-4 text-sm" dangerouslySetInnerHTML={{ __html: renderMarkdown(page.body) }} /></div>
          </div>
          <div className="mt-5 flex gap-2"><Button onClick={async () => { if (await adminCall('savePage', page, 'Page saved')) { setPage(null); void reload(); } }}>Save page</Button><Button variant="outline" onClick={() => setPage(null)}>Cancel</Button></div>
        </Modal>
      )}

      {guide && (
        <Modal title={guide.id ? `Size guide · ${guide.name}` : 'New size guide'} onClose={() => setGuide(null)} wide>
          <div className="mb-4 grid gap-3 sm:grid-cols-3">
            <Field label="Id"><TextInput value={guide.id} onChange={(e) => setGuide({ ...guide, id: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })} /></Field>
            <Field label="Name"><TextInput value={guide.name} onChange={(e) => setGuide({ ...guide, name: e.target.value })} /></Field>
            <Field label="Unit"><Select value={guide.unit} onChange={(e) => setGuide({ ...guide, unit: e.target.value as 'in' | 'cm' })}><option value="in">Inches</option><option value="cm">Centimetres</option></Select></Field>
          </div>
          <table className="w-full text-sm">
            <thead><tr><th className="p-1 text-left">Size</th>{guide.columns.map((c, i) => <th key={i} className="p-1"><TextInput value={c} className="py-1 text-xs" aria-label="Column name" onChange={(e) => setGuide({ ...guide, columns: guide.columns.map((x, j) => (j === i ? e.target.value : x)) })} /></th>)}</tr></thead>
            <tbody>{guide.rows.map((r, ri) => <tr key={ri}><td className="p-1"><TextInput value={r.size} className="w-16 py-1 text-xs" aria-label="Size" onChange={(e) => setGuide({ ...guide, rows: guide.rows.map((x, j) => (j === ri ? { ...x, size: e.target.value } : x)) })} /></td>{guide.columns.map((_, ci) => <td key={ci} className="p-1"><TextInput value={r.values[ci] ?? ''} className="py-1 text-xs" aria-label="Measurement" onChange={(e) => setGuide({ ...guide, rows: guide.rows.map((x, j) => (j === ri ? { ...x, values: guide.columns.map((__, k) => (k === ci ? e.target.value : x.values[k] ?? '')) } : x)) })} /></td>)}</tr>)}</tbody>
          </table>
          <div className="mt-2 flex gap-2 text-xs"><button type="button" className="underline" onClick={() => setGuide({ ...guide, rows: [...guide.rows, { size: '', values: guide.columns.map(() => '') }] })}>Add row</button><button type="button" className="underline" onClick={() => setGuide({ ...guide, columns: [...guide.columns, 'New'] })}>Add column</button></div>
          <div className="mt-3"><Field label="Notes"><TextInput value={guide.notes ?? ''} onChange={(e) => setGuide({ ...guide, notes: e.target.value })} /></Field></div>
          <div className="mt-5 flex gap-2"><Button onClick={async () => { if (await adminCall('saveSizeGuide', guide, 'Size guide saved')) { setGuide(null); void reload(); } }}>Save</Button><Button variant="outline" onClick={() => setGuide(null)}>Cancel</Button></div>
        </Modal>
      )}
    </div>
  );
}
