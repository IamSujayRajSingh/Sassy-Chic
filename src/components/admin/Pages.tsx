import { useState } from 'react';
import { PAGE_DRAFTS, PAGES } from '@shared/sample-data';
import type { FooterLinkGroup, SizeGuide } from '@shared/types';
import { adminCall, Badge, Button, Card, Field, Loading, Modal, PageHeader, Select, TextInput, useAdmin } from './ui';
import PageEditor, { type EditablePage } from './PageEditor';

export default function Pages() {
  const { value, loading, reload } = useAdmin('getContent');
  const [page, setPage] = useState<{ page: EditablePage; hasDraft: boolean } | null>(null);
  const [guide, setGuide] = useState<SizeGuide | null>(null);
  const [footer, setFooter] = useState<FooterLinkGroup[] | null>(null);
  if (loading && !value) return <Loading />;
  if (!value) return null;
  const groups = footer ?? value.footer;
  return (
    <div className="space-y-6">
      <PageHeader title="Pages & size guides" description="About Us, policies, contact/FAQ, lookbook copy, size charts and footer links. Text uses simple formatting: ## Heading, - list, 1. steps, | table |, > notice, **bold**, [link](/path)." />
      <Card title="Pages">
        <p className="mb-3 text-xs text-muted">Edits are saved as drafts first. <strong>Publish</strong> puts them live; every publication is kept in the page’s history. Publishing a policy (Terms, Shipping &amp; Returns, Privacy) needs a Super Admin.</p>
        <ul className="divide-y divide-line">
          {[...new Set([...value.pages.map((p) => p.slug), ...value.pageDrafts.map((d) => d.slug), ...PAGES.map((d) => d.slug), ...PAGE_DRAFTS.map((d) => d.slug)])].sort().map((slug) => {
            const published = value.pages.find((p) => p.slug === slug);
            const draft = value.pageDrafts.find((d) => d.slug === slug);
            const fallback = PAGES.find((d) => d.slug === slug);
            const seed = PAGE_DRAFTS.find((d) => d.slug === slug);
            const base = draft ?? published ?? fallback ?? seed;
            if (!base) return null;
            return (
              <li key={slug} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span className="flex flex-wrap items-center gap-2">{base.title} <span className="text-xs text-muted">/{slug}</span>
                  {published ? <Badge tone="good">Published</Badge> : fallback ? <Badge>Default copy</Badge> : <Badge tone="bad">Not published</Badge>}
                  {(draft || (!published && !fallback && seed)) && <Badge tone="warn">Draft</Badge>}
                </span>
                <Button size="sm" variant="ghost" onClick={() => setPage({ page: { ...base }, hasDraft: !!draft })}>Edit</Button>
              </li>
            );
          })}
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

      {page && <PageEditor initial={page.page} hasDraft={page.hasDraft} settings={value.settings} onClose={() => setPage(null)} onSaved={() => { setPage(null); void reload(); }} />}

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
