import { ArrowDown, ArrowUp, Plus, Upload } from 'lucide-react';
import { useState } from 'react';
import type { VideoCollaboration } from '@shared/types';
import { getApi, ApiError } from '../../lib/api/client';
import { toast } from '../../stores/ui';
import MediaManager from './MediaManager';
import { adminCall, Badge, Button, ErrorNote, Field, Loading, Modal, PageHeader, Select, Table, TextArea, TextInput, useAdmin } from './ui';

type Draft = Omit<VideoCollaboration, 'createdAt' | 'updatedAt' | 'archived' | 'id'> & { id?: string };
const blank = (order: number): Draft => ({ title: '', creatorName: '', description: '', videoType: 'upload', videoUrl: '', externalVideoUrl: '', thumbnailUrl: '', captionsUrl: '', productId: '', collectionId: '', ctaLabel: 'Shop the look', ctaUrl: '', displayOrder: order, isPublished: false });

/** Creator / collaboration videos for the homepage “community” section. Only published, non-archived videos are public. */
export default function Videos() {
  const { value, error, loading, reload } = useAdmin('listVideos');
  const products = useAdmin('listProducts', { search: '', status: 'published' });
  const content = useAdmin('getContent');
  const [editing, setEditing] = useState<Draft | null>(null);
  const list = value ?? [];
  const active = list.filter((v) => !v.archived);
  const archived = list.filter((v) => v.archived);

  const move = async (i: number, d: -1 | 1) => {
    const ids = active.map((v) => v.id);
    const [m] = ids.splice(i, 1);
    if (m) ids.splice(i + d, 0, m);
    if (await adminCall('reorderVideos', ids)) void reload();
  };

  return (
    <div>
      <PageHeader title="Videos & Collaborations" description="Vertical (9:16) creator and customer videos shown above the footer. Use only videos you have permission to publish." actions={<Button onClick={() => setEditing(blank(active.length + 1))}><Plus className="size-4" /> Add video</Button>} />
      {error && <ErrorNote message={error} />}
      {loading && !value ? <Loading /> : (
        <Table head={['', 'Video', 'Source', 'Linked to', 'Status', 'Order', '']} empty={active.length === 0}>
          {active.map((v, i) => (
            <tr key={v.id}>
              <td className="px-4 py-2">{v.thumbnailUrl ? <img src={v.thumbnailUrl} alt="" className="h-16 w-9 object-cover bg-stone" /> : <span className="block h-16 w-9 bg-stone" />}</td>
              <td className="px-4 py-2"><span className="font-medium">{v.title}</span><span className="block text-xs text-muted">{v.creatorName}</span></td>
              <td className="px-4 py-2 text-xs capitalize">{v.videoType}</td>
              <td className="px-4 py-2 text-xs">{[v.productId && `Product: ${v.productId}`, v.collectionId && `Collection: ${v.collectionId}`].filter(Boolean).join(' · ') || '—'}</td>
              <td className="px-4 py-2"><Badge tone={v.isPublished ? 'good' : 'neutral'}>{v.isPublished ? 'Published' : 'Draft'}</Badge></td>
              <td className="px-4 py-2"><span className="flex gap-1"><button type="button" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move earlier" className="p-1 disabled:opacity-20"><ArrowUp className="size-3.5" /></button><button type="button" disabled={i === active.length - 1} onClick={() => move(i, 1)} aria-label="Move later" className="p-1 disabled:opacity-20"><ArrowDown className="size-3.5" /></button></span></td>
              <td className="whitespace-nowrap px-4 py-2">
                <Button size="sm" variant="ghost" onClick={() => { const { createdAt: _c, updatedAt: _u, archived: _a, ...rest } = v; void _c; void _u; void _a; setEditing(rest); }}>Edit</Button>
                <Button size="sm" variant="outline" onClick={async () => { if (await adminCall('saveVideo', { ...stripMeta(v), isPublished: !v.isPublished }, v.isPublished ? 'Unpublished' : 'Published')) void reload(); }}>{v.isPublished ? 'Unpublish' : 'Publish'}</Button>
                <Button size="sm" variant="ghost" onClick={async () => { if (await adminCall('archiveVideo', { id: v.id, mode: 'archive' }, 'Archived')) void reload(); }}>Archive</Button>
              </td>
            </tr>
          ))}
        </Table>
      )}
      {archived.length > 0 && (
        <details className="mt-6">
          <summary className="cursor-pointer text-sm text-muted">Archived ({archived.length})</summary>
          <ul className="mt-2 divide-y divide-line border border-line bg-white">
            {archived.map((v) => (
              <li key={v.id} className="flex items-center justify-between px-4 py-2 text-sm">
                <span>{v.title}</span>
                <span>
                  <Button size="sm" variant="ghost" onClick={async () => { if (await adminCall('archiveVideo', { id: v.id, mode: 'restore' }, 'Restored')) void reload(); }}>Restore</Button>
                  <Button size="sm" variant="danger" onClick={async () => { if (confirm(`Permanently delete “${v.title}”? This cannot be undone. (Uploaded files stay in Storage.)`) && (await adminCall('archiveVideo', { id: v.id, mode: 'delete' }, 'Deleted'))) void reload(); }}>Delete</Button>
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {editing && (
        <VideoForm
          draft={editing}
          products={(products.value ?? []).map((p) => ({ id: p.id, name: p.name, slug: p.slug }))}
          collections={(content.value?.collections ?? []).map((c) => ({ id: c.id, name: c.name }))}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); void reload(); }}
        />
      )}
    </div>
  );
}

function stripMeta(v: VideoCollaboration): Draft {
  const { createdAt: _c, updatedAt: _u, archived: _a, placeholder: _p, ...rest } = v;
  void _c; void _u; void _a; void _p;
  return rest;
}

function VideoForm({ draft, products, collections, onClose, onSaved }: { draft: Draft; products: { id: string; name: string; slug: string }[]; collections: { id: string; name: string }[]; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState(draft);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<Draft>) => setV({ ...v, ...patch });
  const upload = async (file: File | undefined, kind: 'video' | 'captions') => {
    if (!file) return;
    setBusy(true);
    try {
      const m = await (await getApi()).uploadMedia(file, 'videos');
      set(kind === 'video' ? { videoUrl: m.url } : { captionsUrl: m.url });
      toast(kind === 'video' ? 'Video uploaded' : 'Captions uploaded', 'success');
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Upload failed', 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={v.id ? 'Edit video' : 'Add video'} onClose={onClose} wide>
      <div className="grid gap-4 lg:grid-cols-[200px_1fr]">
        <div>
          <p className="mb-1 text-xs font-medium text-ink-soft">Thumbnail (9:16)</p>
          <MediaManager value={v.thumbnailUrl ? [{ url: v.thumbnailUrl, alt: v.title }] : []} onChange={(m) => set({ thumbnailUrl: m[0]?.url ?? '' })} folder="videos" max={1} kinds={['campaign']} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Title"><TextInput value={v.title} maxLength={100} onChange={(e) => set({ title: e.target.value })} /></Field>
          <Field label="Creator name"><TextInput value={v.creatorName} maxLength={60} onChange={(e) => set({ creatorName: e.target.value })} /></Field>
          <div className="sm:col-span-2"><Field label="Description"><TextArea rows={2} maxLength={400} value={v.description} onChange={(e) => set({ description: e.target.value })} /></Field></div>
          <Field label="Source"><Select value={v.videoType} onChange={(e) => set({ videoType: e.target.value as Draft['videoType'] })}><option value="upload">Uploaded file (MP4/WebM)</option><option value="youtube">YouTube link</option><option value="instagram">Instagram link</option></Select></Field>
          {v.videoType === 'upload' ? (
            <Field label="Video file" hint="MP4 or WebM, under 40 MB, vertical 9:16, compressed (≈720×1280).">
              <div className="flex gap-2">
                <TextInput value={v.videoUrl} placeholder="Upload or paste https://…mp4" onChange={(e) => set({ videoUrl: e.target.value })} />
                <label className={`inline-flex h-10 cursor-pointer items-center gap-1 border border-line-strong px-3 text-sm ${busy ? 'opacity-50' : ''}`}><Upload className="size-4" /> Upload<input type="file" accept="video/mp4,video/webm" className="sr-only" disabled={busy} onChange={(e) => void upload(e.target.files?.[0], 'video')} /></label>
              </div>
            </Field>
          ) : (
            <Field label={`${v.videoType === 'youtube' ? 'YouTube' : 'Instagram'} link`} hint={v.videoType === 'youtube' ? 'Plays in a privacy-enhanced player only for visitors who accept marketing cookies; others get a link.' : 'Opens on Instagram.'}><TextInput value={v.externalVideoUrl} placeholder="https://" onChange={(e) => set({ externalVideoUrl: e.target.value })} /></Field>
          )}
          {v.videoType === 'upload' && (
            <Field label="Captions (optional, .vtt)">
              <div className="flex gap-2">
                <TextInput value={v.captionsUrl} placeholder="https://…vtt" onChange={(e) => set({ captionsUrl: e.target.value })} />
                <label className="inline-flex h-10 cursor-pointer items-center gap-1 border border-line-strong px-3 text-sm"><Upload className="size-4" /><input type="file" accept="text/vtt,.vtt" className="sr-only" onChange={(e) => void upload(e.target.files?.[0], 'captions')} /></label>
              </div>
            </Field>
          )}
          <Field label="Associated product (optional)"><Select value={v.productId} onChange={(e) => { const p = products.find((x) => x.id === e.target.value); set({ productId: e.target.value, ...(p && !v.ctaUrl ? { ctaUrl: `/products/${p.slug}` } : {}) }); }}><option value="">None</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
          <Field label="Associated collection (optional)"><Select value={v.collectionId} onChange={(e) => set({ collectionId: e.target.value })}><option value="">None</option>{collections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
          <Field label="Link label" hint="e.g. Shop the look"><TextInput value={v.ctaLabel} maxLength={40} onChange={(e) => set({ ctaLabel: e.target.value })} /></Field>
          <Field label="Link destination"><TextInput value={v.ctaUrl} placeholder="/products/… or /collections/…" onChange={(e) => set({ ctaUrl: e.target.value })} /></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={v.isPublished} onChange={(e) => set({ isPublished: e.target.checked })} /> Published</label>
        </div>
      </div>
      <div className="mt-5 flex gap-2">
        <Button disabled={busy} onClick={async () => { if (await adminCall('saveVideo', v, 'Video saved')) onSaved(); }}>Save</Button>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
      </div>
    </Modal>
  );
}
