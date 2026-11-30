import { Plus } from 'lucide-react';
import { useState } from 'react';
import { slugify } from '@shared/catalogue';
import { renderMarkdown } from '@shared/markdown';
import { formatDateIST } from '@shared/settings';
import type { BlogPost } from '@shared/types';
import MediaManager from './MediaManager';
import { adminCall, Badge, Button, Card, ErrorNote, Field, Loading, Modal, PageHeader, Select, Table, TextArea, TextInput, useAdmin } from './ui';

type Draft = Omit<BlogPost, 'createdAt' | 'updatedAt' | 'id'> & { id?: string };
const blank = (category: string): Draft => ({ slug: '', title: '', excerpt: '', body: '', coverImage: null, category, authorName: '', status: 'draft', publishedAt: null, productIds: [], collectionIds: [], seoTitle: '', seoDescription: '' });

/** Journal articles (/blogs). Publish only approved content; drafts are never public. */
export default function Blog() {
  const { value, error, loading, reload } = useAdmin('listPosts');
  const content = useAdmin('getContent');
  const products = useAdmin('listProducts', { search: '', status: 'published' });
  const [editing, setEditing] = useState<Draft | null>(null);
  const [cats, setCats] = useState<string[] | null>(null);
  const categories = cats ?? content.value?.blogCategories ?? [];

  return (
    <div className="space-y-6">
      <PageHeader title="Blog" description="Articles appear at /blogs. Drafts are private; publish when the copy is approved." actions={<Button onClick={() => setEditing(blank(categories[0] ?? ''))}><Plus className="size-4" /> New article</Button>} />
      {error && <ErrorNote message={error} />}
      {loading && !value ? <Loading /> : (
        <Table head={['', 'Article', 'Category', 'Status', 'Published', '']} empty={(value ?? []).length === 0}>
          {(value ?? []).map((p) => (
            <tr key={p.id}>
              <td className="px-4 py-2">{p.coverImage ? <img src={p.coverImage.url} alt="" className="h-10 w-16 object-cover" /> : <span className="block h-10 w-16 bg-stone" />}</td>
              <td className="px-4 py-2"><span className="font-medium">{p.title}</span><span className="block text-xs text-muted">/blogs/{p.slug}</span></td>
              <td className="px-4 py-2 text-xs">{p.category}</td>
              <td className="px-4 py-2"><Badge tone={p.status === 'published' ? 'good' : p.status === 'draft' ? 'warn' : 'neutral'}>{p.status}</Badge></td>
              <td className="px-4 py-2 text-xs">{p.publishedAt ? formatDateIST(p.publishedAt) : '—'}</td>
              <td className="whitespace-nowrap px-4 py-2">
                <Button size="sm" variant="ghost" onClick={() => { const { createdAt: _c, updatedAt: _u, ...rest } = p; void _c; void _u; setEditing(rest); }}>Edit</Button>
                {p.status === 'published' && <a href={`/blogs/${p.slug}`} target="_blank" rel="noreferrer" className="ml-2 text-xs underline">View</a>}
              </td>
            </tr>
          ))}
        </Table>
      )}

      <Card title="Categories" actions={<Button size="sm" onClick={async () => { if (await adminCall('saveBlogCategories', categories.filter((c) => c.trim()), 'Categories saved')) void content.reload(); }}>Save</Button>}>
        <div className="flex flex-wrap gap-2">
          {categories.map((c, i) => (
            <span key={i} className="flex items-center gap-1">
              <TextInput value={c} className="w-48 py-1 text-xs" aria-label="Category name" onChange={(e) => setCats(categories.map((x, j) => (j === i ? e.target.value : x)))} />
              <button type="button" className="text-xs text-error" aria-label={`Remove ${c}`} onClick={() => setCats(categories.filter((_, j) => j !== i))}>×</button>
            </span>
          ))}
          <Button size="sm" variant="outline" onClick={() => setCats([...categories, 'New category'])}>Add</Button>
        </div>
      </Card>

      {editing && (
        <PostForm
          draft={editing}
          categories={categories}
          products={(products.value ?? []).map((p) => ({ id: p.id, name: p.name }))}
          collections={(content.value?.collections ?? []).map((c) => ({ id: c.id, name: c.name }))}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); void reload(); }}
        />
      )}
    </div>
  );
}

function PostForm({ draft, categories, products, collections, onClose, onSaved }: { draft: Draft; categories: string[]; products: { id: string; name: string }[]; collections: { id: string; name: string }[]; onClose: () => void; onSaved: () => void }) {
  const [p, setP] = useState(draft);
  const set = (patch: Partial<Draft>) => setP({ ...p, ...patch });
  const toggle = (key: 'productIds' | 'collectionIds', id: string) => set({ [key]: p[key].includes(id) ? p[key].filter((x) => x !== id) : [...p[key], id] } as Partial<Draft>);
  const save = async (status?: Draft['status']) => {
    const payload = { ...p, ...(status ? { status } : {}), slug: p.slug || slugify(p.title), seoTitle: p.seoTitle || p.title.slice(0, 70), seoDescription: p.seoDescription || p.excerpt.slice(0, 160) };
    if (await adminCall('savePost', payload, status === 'published' ? 'Published' : 'Saved')) onSaved();
  };
  return (
    <Modal title={p.id ? `Edit · ${p.title}` : 'New article'} onClose={onClose} wide>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-3">
          <Field label="Title"><TextInput value={p.title} maxLength={140} onChange={(e) => set({ title: e.target.value, ...(p.id ? {} : { slug: slugify(e.target.value) }) })} /></Field>
          <Field label="URL slug"><TextInput value={p.slug} onChange={(e) => set({ slug: e.target.value })} /></Field>
          <Field label="Excerpt"><TextArea rows={2} maxLength={300} value={p.excerpt} onChange={(e) => set({ excerpt: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Category"><Select value={p.category} onChange={(e) => set({ category: e.target.value })}>{[...new Set([p.category, ...categories])].filter(Boolean).map((c) => <option key={c} value={c}>{c}</option>)}</Select></Field>
            <Field label="Author (optional)"><TextInput value={p.authorName} maxLength={60} onChange={(e) => set({ authorName: e.target.value })} /></Field>
          </div>
          <Field label="Body" hint="## Heading · ### Subheading · - list · **bold** · [link](/path)"><TextArea rows={14} value={p.body} onChange={(e) => set({ body: e.target.value })} className="font-mono text-xs" /></Field>
          <div><p className="mb-1 text-xs font-medium text-ink-soft">Cover image</p><MediaManager value={p.coverImage ? [p.coverImage] : []} onChange={(m) => set({ coverImage: m[0] ?? null })} folder="blog" max={1} kinds={['campaign']} /></div>
        </div>
        <div className="space-y-3">
          <p className="text-xs font-medium text-ink-soft">Preview</p>
          <div className="prose-sc max-h-[40vh] overflow-auto border border-line p-4 text-sm" dangerouslySetInnerHTML={{ __html: renderMarkdown(p.body || '*Start writing…*') }} />
          <Field label={`SEO title (${p.seoTitle.length}/70)`}><TextInput maxLength={70} value={p.seoTitle} onChange={(e) => set({ seoTitle: e.target.value })} /></Field>
          <Field label={`Meta description (${p.seoDescription.length}/170)`}><TextArea rows={2} maxLength={170} value={p.seoDescription} onChange={(e) => set({ seoDescription: e.target.value })} /></Field>
          <fieldset><legend className="mb-1 text-xs font-medium text-ink-soft">Related collections</legend>{collections.map((c) => <label key={c.id} className="mr-3 inline-flex items-center gap-1.5 text-xs"><input type="checkbox" checked={p.collectionIds.includes(c.id)} onChange={() => toggle('collectionIds', c.id)} />{c.name}</label>)}</fieldset>
          <fieldset><legend className="mb-1 text-xs font-medium text-ink-soft">Shop the story (up to 4 shown)</legend><div className="max-h-32 overflow-auto">{products.map((x) => <label key={x.id} className="mr-3 inline-flex items-center gap-1.5 text-xs"><input type="checkbox" checked={p.productIds.includes(x.id)} onChange={() => toggle('productIds', x.id)} />{x.name}</label>)}</div></fieldset>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        <Button onClick={() => save()}>Save {p.status === 'published' ? '' : 'draft'}</Button>
        {p.status !== 'published' && <Button variant="outline" onClick={() => save('published')}>Publish</Button>}
        {p.status === 'published' && <Button variant="outline" onClick={() => save('draft')}>Unpublish</Button>}
        {p.id && <Button variant="danger" onClick={async () => { if (confirm('Delete this article permanently?') && (await adminCall('deletePost', { id: p.id }, 'Deleted'))) onSaved(); }}>Delete</Button>}
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
      </div>
    </Modal>
  );
}
