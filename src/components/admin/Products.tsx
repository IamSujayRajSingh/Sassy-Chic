import { ArrowDown, ArrowUp, Copy, Download, Plus, Trash2, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { slugify } from '@shared/catalogue';
import { formatINR } from '@shared/money';
import { can } from '@shared/roles';
import type { AdminRole, Product, ProductVariant } from '@shared/types';
import { go } from './AdminApp';
import MediaManager from './MediaManager';
import ProductVideoEditor from './ProductVideoEditor';
import { adminCall, Badge, Button, Card, downloadCsv, ErrorNote, Field, Loading, Modal, MoneyInput, PageHeader, parseCsv, Select, Table, TextArea, TextInput, useAdmin } from './ui';

const statusTone = { published: 'good', draft: 'warn', archived: 'neutral' } as const;

export default function Products({ id, role }: { id?: string; role: AdminRole }) {
  if (id) return <ProductEditor id={id === 'new' ? null : id} role={role} />;
  return <ProductList role={role} />;
}

function ProductList({ role }: { role: AdminRole }) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const { value, error, loading, reload } = useAdmin('listProducts', { search, status });
  const [importOpen, setImportOpen] = useState(false);
  const writable = can(role, 'products:write');
  return (
    <div>
      <PageHeader
        title="Products"
        description="Create, edit, publish and archive styles. Prices are stored in paise; stock changes go through Inventory."
        actions={<>
          <Button variant="outline" onClick={async () => { const rows = await adminCall('exportProducts', {}); if (rows) downloadCsv(`sassy-chic-products-${Date.now()}.csv`, rows); }}><Download className="size-4" /> Export CSV</Button>
          {writable && <Button variant="outline" onClick={() => setImportOpen(true)}><Upload className="size-4" /> Import CSV</Button>}
          {writable && <Button onClick={() => go('products/new')}><Plus className="size-4" /> New product</Button>}
        </>}
      />
      <div className="mb-4 flex flex-wrap gap-3">
        <TextInput placeholder="Search name, slug or SKU" value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-xs" aria-label="Search products" />
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-40" aria-label="Status"><option value="">All statuses</option><option value="published">Published</option><option value="draft">Draft</option><option value="archived">Archived</option></Select>
      </div>
      {error && <ErrorNote message={error} />}
      {loading && !value ? <Loading /> : (
        <Table head={['', 'Product', 'Status', 'Price', 'Variants', 'Sellable stock', 'Updated']} empty={value?.length === 0}>
          {value?.map((p) => (
            <tr key={p.id} className="cursor-pointer hover:bg-canvas" onClick={() => go(`products/${p.id}`)}>
              <td className="px-4 py-2">{p.image && <img src={p.image} alt="" className="h-12 w-9 object-cover bg-stone" />}</td>
              <td className="px-4 py-2"><a href={`#/products/${p.id}`} className="font-medium hover:underline">{p.name}</a><span className="block text-xs text-muted">/{p.slug}{p.devData ? ' · dev data' : ''}</span></td>
              <td className="px-4 py-2"><Badge tone={statusTone[p.status]}>{p.status}</Badge></td>
              <td className="px-4 py-2 tabular-nums">{formatINR(p.sellingPricePaise)} <s className="text-xs text-muted">{formatINR(p.mrpPaise)}</s></td>
              <td className="px-4 py-2">{p.variantCount}</td>
              <td className="px-4 py-2">{p.stock <= 0 ? <Badge tone="bad">0</Badge> : p.stock}</td>
              <td className="px-4 py-2 text-xs text-muted">{new Date(p.updatedAt).toLocaleDateString('en-IN')}</td>
            </tr>
          ))}
        </Table>
      )}
      {importOpen && <ImportModal onClose={() => setImportOpen(false)} onDone={() => { setImportOpen(false); void reload(); }} />}
    </div>
  );
}

function ImportModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [result, setResult] = useState<{ created: number; updated: number; errors: { row: number; message: string }[] } | null>(null);
  return (
    <Modal title="Import products from CSV" onClose={onClose}>
      <p className="mb-3 text-sm text-ink-soft">Use the columns from <strong>Export CSV</strong>: product_id, name, slug, category, occasions, sku, colour, colour_hex, size, selling_price_inr, mrp_inr, image_url, description. New products are created as drafts. Stock is not imported — adjust it in Inventory so every change is audited.</p>
      <input type="file" accept=".csv,text/csv" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setRows(parseCsv(await f.text())); }} />
      {rows.length > 0 && <p className="mt-3 text-sm">{rows.length} rows ready.</p>}
      {result && (
        <div className="mt-3 text-sm">
          <p>Created {result.created}, updated {result.updated}.</p>
          {result.errors.length > 0 && <ul className="mt-2 max-h-40 overflow-auto text-xs text-error">{result.errors.map((e) => <li key={e.row}>Row {e.row}: {e.message}</li>)}</ul>}
        </div>
      )}
      <div className="mt-5 flex gap-2">
        <Button disabled={!rows.length} onClick={async () => { const r = await adminCall('importProducts', rows, 'Import complete'); if (r) setResult(r); }}>Import</Button>
        <Button variant="outline" onClick={result ? onDone : onClose}>{result ? 'Done' : 'Cancel'}</Button>
      </div>
    </Modal>
  );
}

type Draft = Omit<Product, 'createdAt' | 'updatedAt' | 'publishedAt' | 'salesCount' | 'id'> & { id?: string };

const blank = (): Draft => ({
  name: '', slug: '', description: '', shortDescription: '', categoryId: '', collectionIds: [], occasions: [], brand: 'Sassy Chic',
  sellingPricePaise: 0, mrpPaise: 0, fabric: '', careInstructions: '', fit: '', modelInformation: '', sizeGuideId: 'apparel', specifications: [],
  media: [], labels: [], seoTitle: '', seoDescription: '', status: 'draft', featuredRank: 1000, hsnCode: '', video: null, relatedProductIds: [],
});

function ProductEditor({ id, role }: { id: string | null; role: AdminRole }) {
  const content = useAdmin('getContent');
  const allProducts = useAdmin('listProducts', { search: '', status: '' });
  const [draft, setDraft] = useState<Draft | null>(id ? null : blank());
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [editingVariant, setEditingVariant] = useState<Partial<ProductVariant> & { initialStock?: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const writable = can(role, 'products:write');

  const load = async () => {
    if (!id) return;
    const r = await adminCall('getProduct', { id });
    if (r) {
      const { createdAt: _c, updatedAt: _u, publishedAt: _p, salesCount: _s, devData: _d, ...rest } = r.product;
      void _c; void _u; void _p; void _s; void _d;
      setDraft(rest);
      setVariants(r.variants);
    }
  };
  useEffect(() => {
    void load();
  }, [id]);

  if (!draft || !content.value) return <Loading />;
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft({ ...draft, [k]: v });
  const categories = content.value.categories;
  const edits = content.value.collections.filter((c) => c.group === 'edit' && c.kind === 'manual');
  const occasions = content.value.collections.filter((c) => c.group === 'occasion');
  const colours = [...new Set(variants.map((v) => v.colour))];

  const save = async (status?: Draft['status']) => {
    setSaving(true);
    const payload = { ...draft, ...(status ? { status } : {}), slug: draft.slug || slugify(draft.name), seoTitle: draft.seoTitle || draft.name.slice(0, 70), seoDescription: draft.seoDescription || draft.shortDescription.slice(0, 160) };
    const r = status && id ? await adminCall('setProductStatus', { id, status }, `Product ${status}`) : await adminCall('saveProduct', payload, 'Product saved');
    setSaving(false);
    if (r && 'id' in r && !id) go(`products/${r.id}`);
    else if (r) void load();
  };

  return (
    <div>
      <PageHeader
        title={id ? draft.name || 'Product' : 'New product'}
        description={id ? `/${draft.slug}` : 'Fill in the details, save as draft, add variants and images, then publish.'}
        actions={<>
          <Button variant="ghost" onClick={() => go('products')}>← Products</Button>
          {id && draft.status === 'published' && <a className="inline-flex h-10 items-center border border-line-strong px-4 text-sm" href={`/products/${draft.slug}`} target="_blank" rel="noreferrer">View on site</a>}
          {writable && id && <Button variant="outline" onClick={async () => { const r = await adminCall('duplicateProduct', { id }, 'Duplicated as draft'); if (r) go(`products/${r.id}`); }}><Copy className="size-4" /> Duplicate</Button>}
          {writable && id && draft.status !== 'archived' && <Button variant="outline" onClick={() => save('archived')}>Archive</Button>}
          {writable && id && draft.status !== 'published' && <Button variant="outline" onClick={() => save('published')}>Publish</Button>}
          {writable && id && draft.status === 'published' && <Button variant="outline" onClick={() => save('draft')}>Unpublish</Button>}
          {writable && <Button disabled={saving} onClick={() => save()}>{saving ? 'Saving…' : 'Save'}</Button>}
        </>}
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Card title="Details">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name"><TextInput value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value, slug: id ? draft.slug : slugify(e.target.value) })} /></Field>
              <Field label="URL slug" hint="Lowercase letters, numbers and hyphens"><TextInput value={draft.slug} onChange={(e) => set('slug', e.target.value)} /></Field>
              <div className="sm:col-span-2"><Field label="Short description"><TextInput value={draft.shortDescription} maxLength={300} onChange={(e) => set('shortDescription', e.target.value)} /></Field></div>
              <div className="sm:col-span-2"><Field label="Product details"><TextArea rows={5} value={draft.description} onChange={(e) => set('description', e.target.value)} /></Field></div>
              <Field label="Fabric"><TextArea rows={2} value={draft.fabric} onChange={(e) => set('fabric', e.target.value)} /></Field>
              <Field label="Care instructions"><TextArea rows={2} value={draft.careInstructions} onChange={(e) => set('careInstructions', e.target.value)} /></Field>
              <Field label="Size & fit"><TextArea rows={2} value={draft.fit} onChange={(e) => set('fit', e.target.value)} /></Field>
              <Field label="Model information"><TextArea rows={2} value={draft.modelInformation} onChange={(e) => set('modelInformation', e.target.value)} /></Field>
            </div>
          </Card>

          <Card title="Specifications" actions={<Button size="sm" variant="outline" onClick={() => set('specifications', [...draft.specifications, { label: '', value: '' }])}>Add row</Button>}>
            {draft.specifications.length === 0 && <p className="text-sm text-muted">e.g. Neckline · Square, Length · Midi</p>}
            <div className="space-y-2">
              {draft.specifications.map((s, i) => (
                <div key={i} className="grid grid-cols-[1fr_2fr_auto] gap-2">
                  <TextInput value={s.label} placeholder="Label" aria-label="Specification label" onChange={(e) => set('specifications', draft.specifications.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
                  <TextInput value={s.value} placeholder="Value" aria-label="Specification value" onChange={(e) => set('specifications', draft.specifications.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} />
                  <Button size="sm" variant="ghost" onClick={() => set('specifications', draft.specifications.filter((_, j) => j !== i))}>Remove</Button>
                </div>
              ))}
            </div>
          </Card>

          <Card title="Images">
            <MediaManager value={draft.media} onChange={(m) => set('media', m)} folder="products" colours={colours} hoverSelect max={12} />
            <p className="mt-2 text-xs text-muted">Recommended: 4–5 large vertical (3:4) photographs — front, back, side or three-quarter, a fabric/detail close-up and a styled full-length look. The first image is the primary card image (★ makes any image primary); choose which one appears on hover. Tag images with a colour to show them for that colour (used by Compare colours).</p>
          </Card>

          <Card title="Motion video (optional)">
            <ProductVideoEditor value={draft.video} productName={draft.name || 'Product'} onChange={(v) => set('video', v)} />
          </Card>

          <Card title="You may also like">
            <p className="mb-3 text-xs text-muted">Hand-picked products shown first on this product's page (up to 12). The rest are filled automatically from the same category, collections and occasions.</p>
            <ol className="mb-3 divide-y divide-line border border-line">
              {(draft.relatedProductIds ?? []).map((rid, i, arr) => (
                <li key={rid} className="flex items-center gap-2 px-3 py-1.5 text-sm">
                  <span className="w-5 text-xs text-muted">{i + 1}</span>
                  <span className="flex-1">{allProducts.value?.find((x) => x.id === rid)?.name ?? rid}</span>
                  <button type="button" disabled={i === 0} aria-label="Move up" onClick={() => { const m = [...arr]; m.splice(i - 1, 0, ...m.splice(i, 1)); set('relatedProductIds', m); }}><ArrowUp className="size-3.5" /></button>
                  <button type="button" disabled={i === arr.length - 1} aria-label="Move down" onClick={() => { const m = [...arr]; m.splice(i + 1, 0, ...m.splice(i, 1)); set('relatedProductIds', m); }}><ArrowDown className="size-3.5" /></button>
                  <button type="button" aria-label="Remove" onClick={() => set('relatedProductIds', arr.filter((x) => x !== rid))}><Trash2 className="size-3.5 text-error" /></button>
                </li>
              ))}
              {!(draft.relatedProductIds ?? []).length && <li className="px-3 py-2 text-xs text-muted">No hand-picked products — automatic recommendations only.</li>}
            </ol>
            {(draft.relatedProductIds ?? []).length < 12 && (
              <Select aria-label="Add a recommended product" value="" onChange={(e) => e.target.value && set('relatedProductIds', [...(draft.relatedProductIds ?? []), e.target.value])}>
                <option value="">Add a product…</option>
                {allProducts.value?.filter((x) => x.id !== id && !(draft.relatedProductIds ?? []).includes(x.id)).map((x) => <option key={x.id} value={x.id}>{x.name} ({x.status})</option>)}
              </Select>
            )}
          </Card>

          {id ? (
            <Card title="Variants (SKUs)" actions={writable && <Button size="sm" onClick={() => setEditingVariant({ productId: id, colour: '', colourHex: '#22222a', size: 'M', sellingPricePaise: draft.sellingPricePaise, mrpPaise: draft.mrpPaise, status: 'active', lowStockThreshold: 3, weightGrams: 400, initialStock: 0 })}><Plus className="size-4" /> Add variant</Button>}>
              <Table head={['SKU', 'Colour', 'Size', 'Price', 'Available', 'Reserved', 'Status', '']} empty={variants.length === 0}>
                {variants.map((v) => (
                  <tr key={v.id}>
                    <td className="px-4 py-2 font-mono text-xs">{v.sku}</td>
                    <td className="px-4 py-2"><span className="mr-2 inline-block size-3 rounded-full align-middle ring-1 ring-black/10" style={{ background: v.colourHex }} />{v.colour}</td>
                    <td className="px-4 py-2">{v.size}</td>
                    <td className="px-4 py-2 tabular-nums">{formatINR(v.sellingPricePaise)}</td>
                    <td className="px-4 py-2">{v.availableStock}</td>
                    <td className="px-4 py-2">{v.reservedStock}</td>
                    <td className="px-4 py-2"><Badge tone={v.status === 'active' ? 'good' : 'neutral'}>{v.status}</Badge></td>
                    <td className="px-4 py-2">{writable && <Button size="sm" variant="ghost" onClick={() => setEditingVariant(v)}>Edit</Button>}</td>
                  </tr>
                ))}
              </Table>
              <p className="mt-2 text-xs text-muted">Stock is changed in <a href="#/inventory" className="underline">Inventory</a> with a reason, so every movement is audited.</p>
            </Card>
          ) : <p className="text-sm text-muted">Save the product to add variants.</p>}
        </div>

        <div className="space-y-6">
          <Card title="Status & pricing">
            <div className="space-y-4">
              <p className="text-sm">Status: <Badge tone={statusTone[draft.status]}>{draft.status}</Badge></p>
              <Field label="Selling price (incl. GST)"><MoneyInput value={draft.sellingPricePaise} onChange={(v) => set('sellingPricePaise', v ?? 0)} /></Field>
              <Field label="MRP" hint="Must be ≥ selling price"><MoneyInput value={draft.mrpPaise} onChange={(v) => set('mrpPaise', v ?? 0)} /></Field>
              <Field label="HSN code"><TextInput value={draft.hsnCode ?? ''} onChange={(e) => set('hsnCode', e.target.value)} /></Field>
              <Field label="Featured rank" hint="Lower numbers appear first in Featured sort"><TextInput type="number" value={draft.featuredRank} onChange={(e) => set('featuredRank', Number(e.target.value) || 0)} /></Field>
            </div>
          </Card>
          <Card title="Organisation">
            <div className="space-y-4">
              <Field label="Category"><Select value={draft.categoryId} onChange={(e) => set('categoryId', e.target.value)}><option value="">Choose…</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
              <fieldset><legend className="mb-1 text-xs font-medium text-ink-soft">Occasions</legend>{occasions.map((o) => <label key={o.id} className="mr-4 inline-flex items-center gap-1.5 text-sm"><input type="checkbox" checked={draft.occasions.includes(o.id)} onChange={(e) => set('occasions', e.target.checked ? [...draft.occasions, o.id] : draft.occasions.filter((x) => x !== o.id))} />{o.name}</label>)}</fieldset>
              <fieldset><legend className="mb-1 text-xs font-medium text-ink-soft">Curated collections</legend>{edits.map((o) => <label key={o.id} className="mr-4 inline-flex items-center gap-1.5 text-sm"><input type="checkbox" checked={draft.collectionIds.includes(o.id)} onChange={(e) => set('collectionIds', e.target.checked ? [...draft.collectionIds, o.id] : draft.collectionIds.filter((x) => x !== o.id))} />{o.name}</label>)}</fieldset>
              <fieldset><legend className="mb-1 text-xs font-medium text-ink-soft">Labels</legend>{(['new', 'bestseller', 'sale'] as const).map((l) => <label key={l} className="mr-4 inline-flex items-center gap-1.5 text-sm capitalize"><input type="checkbox" checked={draft.labels.includes(l)} onChange={(e) => set('labels', e.target.checked ? [...draft.labels, l] : draft.labels.filter((x) => x !== l))} />{l}</label>)}</fieldset>
              <Field label="Size guide"><Select value={draft.sizeGuideId} onChange={(e) => set('sizeGuideId', e.target.value)}>{content.value.sizeGuides.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</Select></Field>
            </div>
          </Card>
          <Card title="Search engine listing">
            <div className="space-y-4">
              <Field label={`SEO title (${draft.seoTitle.length}/70)`}><TextInput maxLength={70} value={draft.seoTitle} onChange={(e) => set('seoTitle', e.target.value)} /></Field>
              <Field label={`Meta description (${draft.seoDescription.length}/170)`}><TextArea rows={3} maxLength={170} value={draft.seoDescription} onChange={(e) => set('seoDescription', e.target.value)} /></Field>
            </div>
          </Card>
        </div>
      </div>
      {editingVariant && id && <VariantModal variant={editingVariant} productId={id} onClose={() => setEditingVariant(null)} onSaved={() => { setEditingVariant(null); void load(); }} />}
    </div>
  );
}

function VariantModal({ variant, productId, onClose, onSaved }: { variant: Partial<ProductVariant> & { initialStock?: number }; productId: string; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState(variant);
  const isNew = !variant.id;
  return (
    <Modal title={isNew ? 'Add variant' : `Edit ${variant.sku}`} onClose={onClose}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="SKU" hint="Unique; letters, numbers, hyphens"><TextInput value={v.sku ?? ''} disabled={!isNew} onChange={(e) => setV({ ...v, sku: e.target.value.toUpperCase() })} /></Field>
        <Field label="Status"><Select value={v.status} onChange={(e) => setV({ ...v, status: e.target.value as 'active' | 'inactive' })}><option value="active">Active</option><option value="inactive">Inactive</option></Select></Field>
        <Field label="Colour name"><TextInput value={v.colour ?? ''} onChange={(e) => setV({ ...v, colour: e.target.value })} /></Field>
        <Field label="Swatch colour"><div className="flex gap-2"><input type="color" value={v.colourHex ?? '#000000'} onChange={(e) => setV({ ...v, colourHex: e.target.value })} className="h-10 w-12 border border-line-strong" aria-label="Swatch colour" /><TextInput value={v.colourHex ?? ''} onChange={(e) => setV({ ...v, colourHex: e.target.value })} /></div></Field>
        <Field label="Size"><TextInput value={v.size ?? ''} onChange={(e) => setV({ ...v, size: e.target.value.toUpperCase() })} /></Field>
        <Field label="Low-stock threshold"><TextInput type="number" min={0} value={v.lowStockThreshold ?? 3} onChange={(e) => setV({ ...v, lowStockThreshold: Number(e.target.value) })} /></Field>
        <Field label="Selling price"><MoneyInput value={v.sellingPricePaise ?? 0} onChange={(p) => setV({ ...v, sellingPricePaise: p ?? 0 })} /></Field>
        <Field label="MRP"><MoneyInput value={v.mrpPaise ?? 0} onChange={(p) => setV({ ...v, mrpPaise: p ?? 0 })} /></Field>
        <Field label="Weight (g)"><TextInput type="number" value={v.weightGrams ?? 400} onChange={(e) => setV({ ...v, weightGrams: Number(e.target.value) })} /></Field>
        {isNew && <Field label="Opening stock" hint="Recorded as an inventory movement"><TextInput type="number" min={0} value={v.initialStock ?? 0} onChange={(e) => setV({ ...v, initialStock: Number(e.target.value) })} /></Field>}
      </div>
      <div className="mt-4"><p className="mb-2 text-xs font-medium text-ink-soft">Variant photographs (optional)</p><MediaManager value={v.media ?? []} onChange={(m) => setV({ ...v, media: m })} folder="products" max={6} /></div>
      <div className="mt-5 flex gap-2">
        <Button onClick={async () => {
          const r = await adminCall('saveVariant', { ...(v.id ? { id: v.id } : {}), productId, sku: v.sku, colour: v.colour, colourHex: v.colourHex, size: v.size, sellingPricePaise: v.sellingPricePaise, mrpPaise: v.mrpPaise, lowStockThreshold: v.lowStockThreshold ?? 3, media: v.media ?? [], weightGrams: v.weightGrams ?? 400, dimensionsCm: v.dimensionsCm ?? { l: 30, w: 25, h: 3 }, status: v.status ?? 'active', ...(isNew ? { initialStock: v.initialStock ?? 0 } : {}) }, 'Variant saved');
          if (r) onSaved();
        }}>Save variant</Button>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
      </div>
    </Modal>
  );
}
