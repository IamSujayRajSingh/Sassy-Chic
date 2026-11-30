import { ArrowDown, ArrowUp, Trash2, Upload } from 'lucide-react';
import { useState } from 'react';
import type { MediaItem } from '@shared/types';
import { getApi, ApiError } from '../../lib/api/client';
import { toast } from '../../stores/ui';
import { inputCls } from './ui';

interface Props {
  value: MediaItem[];
  onChange: (v: MediaItem[]) => void;
  folder: 'products' | 'banners' | 'collections' | 'lookbook' | 'brand' | 'videos' | 'blog';
  max?: number;
  colours?: string[];
  kinds?: string[];
}

/** Upload, reorder and describe images. Uploads go to Cloud Storage (public-media/), validated by Storage rules. */
export default function MediaManager({ value, onChange, folder, max = 12, colours = [], kinds = ['front', 'back', 'side', 'detail', 'fabric', 'campaign'] }: Props) {
  const [busy, setBusy] = useState(false);
  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      const api = await getApi();
      const added: MediaItem[] = [];
      for (const f of [...files].slice(0, max - value.length)) added.push(await api.uploadMedia(f, folder));
      onChange([...value, ...added]);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Upload failed', 'error');
    } finally {
      setBusy(false);
    }
  };
  const move = (i: number, d: -1 | 1) => {
    const next = [...value];
    const [m] = next.splice(i, 1);
    if (m) next.splice(i + d, 0, m);
    onChange(next);
  };
  return (
    <div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {value.map((m, i) => (
          <li key={`${m.url.slice(0, 80)}-${i}`} className="border border-line bg-white">
            <div className="relative aspect-[3/4] bg-stone">
              <img src={m.url} alt={m.alt} className="absolute inset-0 size-full object-cover" />
              {i === 0 && <span className="absolute left-1 top-1 bg-ink px-1.5 py-0.5 text-[0.625rem] text-white">Primary</span>}
            </div>
            <div className="space-y-1.5 p-2">
              <input className={`${inputCls} py-1 text-xs`} value={m.alt} placeholder="Alt text (describe the image)" aria-label="Alt text" onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, alt: e.target.value } : x)))} />
              <div className="flex gap-1">
                <select className={`${inputCls} py-1 text-xs`} value={m.kind ?? ''} aria-label="Image type" onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, kind: e.target.value || undefined } : x)))}>
                  <option value="">Type</option>
                  {kinds.map((k) => <option key={k} value={k}>{k}</option>)}
                </select>
                {colours.length > 0 && (
                  <select className={`${inputCls} py-1 text-xs`} value={m.colour ?? ''} aria-label="Colour" onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, colour: e.target.value || undefined } : x)))}>
                    <option value="">All colours</option>
                    {colours.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                )}
              </div>
              <div className="flex justify-between">
                <span className="flex gap-1">
                  <button type="button" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move earlier" className="p-1 disabled:opacity-30"><ArrowUp className="size-3.5" /></button>
                  <button type="button" disabled={i === value.length - 1} onClick={() => move(i, 1)} aria-label="Move later" className="p-1 disabled:opacity-30"><ArrowDown className="size-3.5" /></button>
                </span>
                <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label="Remove image" className="p-1 text-error"><Trash2 className="size-3.5" /></button>
              </div>
            </div>
          </li>
        ))}
        {value.length < max && (
          <li>
            <label className={`grid aspect-[3/4] cursor-pointer place-items-center border border-dashed border-line-strong bg-white text-center text-xs text-muted hover:border-ink ${busy ? 'opacity-50' : ''}`}>
              <span><Upload className="mx-auto mb-2 size-5" aria-hidden />{busy ? 'Uploading…' : 'Upload images'}<span className="block text-[0.625rem]">JPEG, PNG, WebP, AVIF</span></span>
              <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple className="sr-only" disabled={busy} onChange={(e) => void upload(e.target.files)} />
            </label>
          </li>
        )}
      </ul>
      <details className="mt-3 text-xs">
        <summary className="cursor-pointer text-muted">Add by URL</summary>
        <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const url = String(f.get('url') ?? ''); if (url.startsWith('https://') || url.startsWith('/')) { onChange([...value, { url, alt: '' }]); e.currentTarget.reset(); } else toast('Use an https:// or /path URL', 'error'); }}>
          <input name="url" className={`${inputCls} py-1 text-xs`} placeholder="https://… or /images/…" />
          <button type="submit" className="border border-line-strong px-3">Add</button>
        </form>
      </details>
    </div>
  );
}
