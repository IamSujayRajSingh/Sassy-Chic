import { Film, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { ProductVideo } from '@shared/types';
import { getApi, ApiError } from '../../lib/api/client';
import { toast } from '../../stores/ui';
import MediaManager from './MediaManager';
import { Button, Field, inputCls, TextInput } from './ui';

/**
 * Product motion clip (revision 3): one short MP4/WebM uploaded to Cloud Storage (max 40 MB — only its URL
 * is stored on the product) plus a poster image. The storefront loads the clip only when a shopper presses play.
 */
export default function ProductVideoEditor({ value, onChange, productName }: { value: ProductVideo | null | undefined; onChange: (v: ProductVideo | null) => void; productName: string }) {
  const [busy, setBusy] = useState(false);
  const v = value ?? null;
  const upload = async (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    if (!/^video\/(mp4|webm)$/.test(f.type)) return toast('Use an MP4 or WebM video.', 'error');
    if (f.size > 40 * 1024 * 1024) return toast('Videos must be under 40 MB — export a shorter or more compressed clip.', 'error');
    setBusy(true);
    try {
      const m = await (await getApi()).uploadMedia(f, 'products');
      onChange({ url: m.url, posterUrl: v?.posterUrl ?? '', alt: v?.alt || `${productName} in motion` });
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Upload failed', 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-4">
      {v?.url ? (
        <div className="grid gap-4 sm:grid-cols-[160px_1fr]">
          <video src={v.url} poster={v.posterUrl || undefined} controls muted playsInline preload="none" className="aspect-[3/4] w-full bg-stone object-cover" />
          <div className="space-y-3">
            <Field label="Video description (for screen readers)"><TextInput value={v.alt} maxLength={200} onChange={(e) => onChange({ ...v, alt: e.target.value })} /></Field>
            <div>
              <p className="mb-1 text-xs font-medium text-ink-soft">Poster image (required — shown before playback)</p>
              <MediaManager value={v.posterUrl ? [{ url: v.posterUrl, alt: 'Video poster' }] : []} onChange={(m) => onChange({ ...v, posterUrl: m[0]?.url ?? '' })} folder="products" max={1} kinds={['campaign']} />
            </div>
            <Button size="sm" variant="ghost" onClick={() => onChange(null)}><Trash2 className="size-3.5" /> Remove video</Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <label className={`inline-flex cursor-pointer items-center gap-2 border border-dashed border-line-strong px-4 py-3 text-sm hover:border-ink ${busy ? 'opacity-50' : ''}`}>
            <Film className="size-4" aria-hidden /> {busy ? 'Uploading…' : 'Upload motion video (MP4/WebM, ≤ 40 MB)'}
            <input type="file" accept="video/mp4,video/webm" className="sr-only" disabled={busy} onChange={(e) => void upload(e.target.files)} />
          </label>
          <form className="flex flex-1 gap-2" onSubmit={(e) => { e.preventDefault(); const url = String(new FormData(e.currentTarget).get('url') ?? '').trim(); if (/^(https:\/\/|\/)/.test(url)) onChange({ url, posterUrl: '', alt: `${productName} in motion` }); else toast('Use an https:// URL of an uploaded video', 'error'); }}>
            <input name="url" className={`${inputCls} py-2 text-xs`} placeholder="…or paste the video URL" aria-label="Video URL" />
            <button type="submit" className="border border-line-strong px-3 text-xs">Add</button>
          </form>
        </div>
      )}
      {v?.url && !v.posterUrl && <p className="text-xs text-warning">Add a poster image — the video is hidden on the storefront until it has one.</p>}
    </div>
  );
}
