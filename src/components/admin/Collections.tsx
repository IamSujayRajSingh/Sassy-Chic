import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { Category, Collection, CollectionRule, GridBanner } from '@shared/types';
import MediaManager from './MediaManager';
import { adminCall, Badge, Button, Card, Field, Loading, Modal, PageHeader, Select, TextInput, useAdmin } from './ui';

const RULE_FIELDS: { value: CollectionRule['field']; label: string; hint: string }[] = [
  { value: 'label', label: 'Has label', hint: 'new, bestseller or sale' },
  { value: 'category', label: 'In category', hint: 'category id' },
  { value: 'occasion', label: 'For occasion', hint: 'occasion collection id' },
  { value: 'maxPrice', label: 'Price at most (paise)', hint: 'e.g. 199900 for ₹1,999' },
  { value: 'minDiscount', label: 'Discount at least (%)', hint: 'e.g. 20' },
  { value: 'publishedWithinDays', label: 'Published within days', hint: 'e.g. 30' },
];

export default function Collections() {
  const { value, loading, reload } = useAdmin('getContent');
  const products = useAdmin('listProducts', { search: '', status: '' });
  const [cat, setCat] = useState<Category | null>(null);
  const [col, setCol] = useState<(Collection & { members: string[] }) | null>(null);
  if (loading && !value) return <Loading />;
  if (!value) return null;
  const nameOf = (id: string) => products.value?.find((p) => p.id === id)?.name ?? id;

  return (
    <div className="space-y-6">
      <PageHeader title="Collections & categories" description="Manual collections keep the order you set; rule collections update automatically from product data." />
      <Card title="Categories" actions={<Button size="sm" variant="outline" onClick={() => setCat({ id: '', name: '', description: '', image: null, sortOrder: value.categories.length + 1, visible: true })}><Plus className="size-4" /> Add category</Button>}>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {value.categories.map((c) => (
            <li key={c.id} className="flex items-center gap-3 border border-line p-3">
              {c.image ? <img src={c.image.url} alt="" className="h-16 w-12 object-cover" /> : <span className="h-16 w-12 bg-stone" />}
              <span className="flex-1 text-sm"><span className="block font-medium">{c.name}</span><span className="text-xs text-muted">/{c.id} · {c.visible ? 'visible' : 'hidden'}</span></span>
              <Button size="sm" variant="ghost" onClick={() => setCat(c)}>Edit</Button>
            </li>
          ))}
        </ul>
      </Card>
      <Card title="Collections" actions={<Button size="sm" variant="outline" onClick={() => setCol({ id: '', name: '', description: '', kind: 'manual', group: 'edit', rules: [], strategy: 'curated', banner: null, gridBanners: [], sortOrder: value.collections.length + 1, visible: true, members: [] })}><Plus className="size-4" /> Add collection</Button>}>
        <ul className="divide-y divide-line">
          {value.collections.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
              <span className="flex-1"><span className="font-medium">{c.name}</span>{c.shortName && <span className="ml-1 text-xs text-muted">({c.shortName})</span>} <span className="text-xs text-muted">/{c.id}</span></span>
              <Badge tone="info">{c.group}</Badge>
              <Badge>{c.kind === 'manual' ? 'Manual' : `Rules: ${c.rules.map((r) => `${r.field}=${r.value}`).join(', ') || 'none'}`}</Badge>
              {!c.visible && <Badge tone="warn">Hidden</Badge>}
              <Button size="sm" variant="ghost" onClick={() => setCol({ ...c, members: value.members.filter((m) => m.collectionId === c.id).sort((a, b) => a.position - b.position).map((m) => m.productId) })}>Edit</Button>
            </li>
          ))}
        </ul>
      </Card>

      {cat && (
        <Modal title={cat.id ? `Category · ${cat.name}` : 'New category'} onClose={() => setCat(null)}>
          <div className="space-y-3">
            <Field label="Id (URL)" hint="Lowercase and hyphens; cannot change later"><TextInput value={cat.id} disabled={value.categories.some((c) => c.id === cat.id)} onChange={(e) => setCat({ ...cat, id: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })} /></Field>
            <Field label="Name"><TextInput value={cat.name} onChange={(e) => setCat({ ...cat, name: e.target.value })} /></Field>
            <Field label="Description"><TextInput value={cat.description} onChange={(e) => setCat({ ...cat, description: e.target.value })} /></Field>
            <Field label="Sort order"><TextInput type="number" value={cat.sortOrder} onChange={(e) => setCat({ ...cat, sortOrder: Number(e.target.value) })} /></Field>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={cat.visible} onChange={(e) => setCat({ ...cat, visible: e.target.checked })} /> Visible in navigation</label>
            <MediaManager value={cat.image ? [cat.image] : []} onChange={(m) => setCat({ ...cat, image: m[0] ?? null })} folder="collections" max={1} kinds={['campaign']} />
          </div>
          <div className="mt-5 flex gap-2"><Button onClick={async () => { if (await adminCall('saveCategory', cat, 'Category saved')) { setCat(null); void reload(); } }}>Save</Button><Button variant="outline" onClick={() => setCat(null)}>Cancel</Button></div>
        </Modal>
      )}

      {col && (
        <Modal title={col.id ? `Collection · ${col.name}` : 'New collection'} onClose={() => setCol(null)} wide>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Id (URL)"><TextInput value={col.id} disabled={value.collections.some((c) => c.id === col.id)} onChange={(e) => setCol({ ...col, id: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })} /></Field>
            <Field label="Display name"><TextInput value={col.name} onChange={(e) => setCol({ ...col, name: e.target.value })} /></Field>
            <Field label="Short name (alternative)" hint="e.g. Desk, Dusk — the id and URL never change"><TextInput value={col.shortName ?? ''} maxLength={30} onChange={(e) => setCol({ ...col, shortName: e.target.value || undefined })} /></Field>
            <div className="sm:col-span-2"><Field label="Description"><TextInput value={col.description} onChange={(e) => setCol({ ...col, description: e.target.value })} /></Field></div>
            <Field label="Type"><Select value={col.kind} onChange={(e) => setCol({ ...col, kind: e.target.value as Collection['kind'] })}><option value="manual">Manually curated</option><option value="rule">Rule-based</option></Select></Field>
            <Field label="Group"><Select value={col.group} onChange={(e) => setCol({ ...col, group: e.target.value as Collection['group'] })}><option value="edit">Edit / merchandising</option><option value="occasion">Occasion</option></Select></Field>
            <Field label="SEO title (optional)"><TextInput value={col.seoTitle ?? ''} maxLength={70} onChange={(e) => setCol({ ...col, seoTitle: e.target.value })} /></Field>
            <Field label="Meta description (optional)"><TextInput value={col.seoDescription ?? ''} maxLength={170} onChange={(e) => setCol({ ...col, seoDescription: e.target.value })} /></Field>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={col.visible} onChange={(e) => setCol({ ...col, visible: e.target.checked })} /> Visible</label>
          </div>

          {col.kind === 'rule' ? (
            <div className="mt-5">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Rules (all must match)</p>
              {col.rules.map((r, i) => (
                <div key={i} className="mb-2 grid grid-cols-[1fr_1fr_auto] gap-2">
                  <Select value={r.field} onChange={(e) => setCol({ ...col, rules: col.rules.map((x, j) => (j === i ? { ...x, field: e.target.value as CollectionRule['field'] } : x)) })}>{RULE_FIELDS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}</Select>
                  <TextInput value={r.value} placeholder={RULE_FIELDS.find((f) => f.value === r.field)?.hint} onChange={(e) => setCol({ ...col, rules: col.rules.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)) })} />
                  <Button size="sm" variant="ghost" onClick={() => setCol({ ...col, rules: col.rules.filter((_, j) => j !== i) })}><Trash2 className="size-3.5" /></Button>
                </div>
              ))}
              {col.rules.length < 5 && <Button size="sm" variant="outline" onClick={() => setCol({ ...col, rules: [...col.rules, { field: 'label', value: 'new' }] })}><Plus className="size-4" /> Add rule</Button>}
            </div>
          ) : (
            <div className="mt-5">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Products in this collection ({col.members.length})</p>
              <ol className="mb-3 divide-y divide-line border border-line">
                {col.members.map((id, i) => (
                  <li key={id} className="flex items-center gap-2 px-3 py-1.5 text-sm">
                    <span className="w-6 text-xs text-muted">{i + 1}</span><span className="flex-1">{nameOf(id)}</span>
                    <button type="button" disabled={i === 0} aria-label="Move up" onClick={() => { const m = [...col.members]; m.splice(i - 1, 0, ...m.splice(i, 1)); setCol({ ...col, members: m }); }}><ArrowUp className="size-3.5" /></button>
                    <button type="button" disabled={i === col.members.length - 1} aria-label="Move down" onClick={() => { const m = [...col.members]; m.splice(i + 1, 0, ...m.splice(i, 1)); setCol({ ...col, members: m }); }}><ArrowDown className="size-3.5" /></button>
                    <button type="button" aria-label="Remove" onClick={() => setCol({ ...col, members: col.members.filter((x) => x !== id) })}><Trash2 className="size-3.5 text-error" /></button>
                  </li>
                ))}
              </ol>
              <Select aria-label="Add product" value="" onChange={(e) => e.target.value && setCol({ ...col, members: [...col.members, e.target.value] })}>
                <option value="">Add a product…</option>
                {products.value?.filter((p) => !col.members.includes(p.id)).map((p) => <option key={p.id} value={p.id}>{p.name} ({p.status})</option>)}
              </Select>
            </div>
          )}

          <div className="mt-5 grid gap-4 lg:grid-cols-2">
            <div><p className="mb-1 text-xs font-medium text-ink-soft">Collection banner</p><MediaManager value={col.banner?.desktop ? [col.banner.desktop] : []} onChange={(m) => setCol({ ...col, banner: { desktop: m[0] ?? null, mobile: col.banner?.mobile ?? null } })} folder="collections" max={1} kinds={['campaign']} /></div>
            <div>
              <p className="mb-1 text-xs font-medium text-ink-soft">Product grid</p>
              <Field label="Grid layout" hint={col.gridLayout === 'editorial' ? 'Rows: 4 products · 2 products + tile (right) · tile (left) + 2 products · 4 products — repeating.' : 'Four products per row; tiles (if any) appear after the product number you choose.'}>
                <Select value={col.gridLayout ?? 'regular'} onChange={(e) => setCol({ ...col, gridLayout: e.target.value as 'regular' | 'editorial' })}><option value="regular">Regular grid</option><option value="editorial">Editorial grid (alternating campaign tiles)</option></Select>
              </Field>
              <p className="mb-1 mt-4 text-xs font-medium text-ink-soft">Editorial tiles ({col.gridBanners.length}) — large two-column images; never counted as products</p>
              {col.gridBanners.map((b, i) => (
                <div key={b.id} className="mb-3 border border-line p-3">
                  <div className="grid grid-cols-2 gap-2">
                    <Field label={col.gridLayout === 'editorial' ? 'Show from product #' : 'After product #'} hint={col.gridLayout === 'editorial' ? '4 and 6 fill page 1; 16 and 18 page 2…' : undefined}><TextInput type="number" min={0} value={b.position} onChange={(e) => setCol({ ...col, gridBanners: col.gridBanners.map((x, j) => (j === i ? { ...x, position: Number(e.target.value) } : x)) })} /></Field>
                    {col.gridLayout === 'editorial' ? (
                      <Field label="Side"><Select value={b.side ?? ''} onChange={(e) => setCol({ ...col, gridBanners: col.gridBanners.map((x, j) => (j === i ? { ...x, side: (e.target.value || undefined) as GridBanner['side'] } : x)) })}><option value="">Alternate automatically</option><option value="right">Right</option><option value="left">Left</option></Select></Field>
                    ) : <span />}
                    <Field label="Campaign headline"><TextInput value={b.title} maxLength={120} onChange={(e) => setCol({ ...col, gridBanners: col.gridBanners.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)) })} /></Field>
                    <Field label="Description (optional)"><TextInput value={b.description ?? ''} maxLength={200} onChange={(e) => setCol({ ...col, gridBanners: col.gridBanners.map((x, j) => (j === i ? { ...x, description: e.target.value || undefined } : x)) })} /></Field>
                    <Field label="CTA label"><TextInput value={b.linkLabel} maxLength={40} onChange={(e) => setCol({ ...col, gridBanners: col.gridBanners.map((x, j) => (j === i ? { ...x, linkLabel: e.target.value } : x)) })} /></Field>
                    <Field label="CTA destination"><TextInput value={b.href} placeholder="/collections/…" onChange={(e) => setCol({ ...col, gridBanners: col.gridBanners.map((x, j) => (j === i ? { ...x, href: e.target.value } : x)) })} /></Field>
                  </div>
                  <MediaManager value={b.image.url ? [b.image] : []} onChange={(m) => setCol({ ...col, gridBanners: col.gridBanners.map((x, j) => (j === i ? { ...x, image: m[0] ?? { url: '', alt: '' } } : x)) })} folder="banners" max={1} kinds={['campaign']} />
                  <Button size="sm" variant="ghost" onClick={() => setCol({ ...col, gridBanners: col.gridBanners.filter((_, j) => j !== i) })}>Remove tile</Button>
                </div>
              ))}
              {col.gridBanners.length < 24 && <Button size="sm" variant="outline" onClick={() => setCol({ ...col, gridBanners: [...col.gridBanners, { id: `g${Date.now().toString(36)}`, position: col.gridLayout === 'editorial' ? [4, 6, 16, 18, 28, 30][col.gridBanners.length] ?? 4 : 2, image: { url: '', alt: '' }, title: '', linkLabel: 'Shop now', href: `/collections/${col.id || 'all'}` } as GridBanner] })}><Plus className="size-4" /> Add editorial tile</Button>}
            </div>
          </div>
          <div className="mt-5 flex gap-2"><Button onClick={async () => { const payload = { ...col, gridBanners: col.gridBanners.filter((b) => b.image.url) }; if (await adminCall('saveCollection', payload, 'Collection saved')) { setCol(null); void reload(); } }}>Save collection</Button><Button variant="outline" onClick={() => setCol(null)}>Cancel</Button></div>
        </Modal>
      )}
    </div>
  );
}
