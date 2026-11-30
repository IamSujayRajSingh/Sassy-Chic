import { Plus, Trash2 } from 'lucide-react';
import type { CampaignSlide, MediaItem } from '@shared/types';
import MediaManager from './MediaManager';
import { Button, Field, Select, TextInput } from './ui';

const toLocal = (ms: number | null | undefined) => (ms ? new Date(ms - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');

export function newSlide(): CampaignSlide {
  return { id: `s${Date.now().toString(36)}`, title: 'New campaign', subtitle: '', cta: { label: 'Shop now', href: '/collections/the-new' }, desktop: { url: '', alt: '' }, mobile: null, align: 'center', tone: 'light' };
}

/** Edits campaign media (desktop + mobile + optional video), copy, CTA and schedule. */
export default function SlideEditor({ slides, onChange, max = 5, label = 'Slides' }: { slides: CampaignSlide[]; onChange: (s: CampaignSlide[]) => void; max?: number; label?: string }) {
  const set = (i: number, patch: Partial<CampaignSlide>) => onChange(slides.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  return (
    <div className="space-y-4">
      {slides.map((s, i) => (
        <div key={s.id} className="border border-line p-4">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label} {i + 1}</p>
            <Button size="sm" variant="ghost" onClick={() => onChange(slides.filter((_, j) => j !== i))}><Trash2 className="size-3.5" /> Remove</Button>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <p className="mb-1 text-xs font-medium text-ink-soft">Desktop image</p>
              <MediaManager value={s.desktop.url ? [s.desktop] : []} onChange={(m) => set(i, { desktop: m[0] ?? { url: '', alt: '' } })} folder="banners" max={1} kinds={['campaign']} />
            </div>
            <div>
              <p className="mb-1 text-xs font-medium text-ink-soft">Mobile image (optional)</p>
              <MediaManager value={s.mobile ? [s.mobile] : []} onChange={(m: MediaItem[]) => set(i, { mobile: m[0] ?? null })} folder="banners" max={1} kinds={['campaign']} />
            </div>
            {(s.copyOptions?.titles?.length || s.copyOptions?.subtitles?.length) ? (
              <div className="lg:col-span-2 bg-canvas p-3 text-xs">
                <p className="mb-2 font-medium text-ink-soft">Client-approved alternatives — click to use</p>
                {s.copyOptions?.titles?.length ? <p className="mb-1 flex flex-wrap gap-1.5"><span className="w-16 text-muted">Headline</span>{s.copyOptions.titles.map((t) => <button key={t} type="button" className={`chip ${s.title === t ? '!bg-ink !text-white' : ''}`} onClick={() => set(i, { title: t })}>{t}</button>)}</p> : null}
                {s.copyOptions?.subtitles?.length ? <p className="flex flex-wrap gap-1.5"><span className="w-16 text-muted">Subline</span>{s.copyOptions.subtitles.map((t) => <button key={t} type="button" className={`chip ${s.subtitle === t ? '!bg-ink !text-white' : ''}`} onClick={() => set(i, { subtitle: t })}>{t}</button>)}</p> : null}
              </div>
            ) : null}
            <label className="lg:col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={!!s.hideText} onChange={(e) => set(i, { hideText: e.target.checked })} /> Show image only (hide eyebrow, headline, description and link text)</label>
            <Field label="Eyebrow (optional)"><TextInput value={s.eyebrow ?? ''} onChange={(e) => set(i, { eyebrow: e.target.value })} /></Field>
            <Field label="Title"><TextInput value={s.title} onChange={(e) => set(i, { title: e.target.value })} /></Field>
            <div className="lg:col-span-2"><Field label="Description"><TextInput value={s.subtitle ?? ''} onChange={(e) => set(i, { subtitle: e.target.value })} /></Field></div>
            <Field label="Link label"><TextInput value={s.cta.label} onChange={(e) => set(i, { cta: { ...s.cta, label: e.target.value } })} /></Field>
            <Field label="Link destination" hint="/collections/…, /products/… or https://"><TextInput value={s.cta.href} onChange={(e) => set(i, { cta: { ...s.cta, href: e.target.value } })} /></Field>
            <Field label="Text alignment"><Select value={s.align} onChange={(e) => set(i, { align: e.target.value as CampaignSlide['align'] })}><option value="center">Centre</option><option value="left">Left</option><option value="right">Right</option></Select></Field>
            <Field label="Text colour"><Select value={s.tone} onChange={(e) => set(i, { tone: e.target.value as CampaignSlide['tone'] })}><option value="light">Light (on dark images)</option><option value="dark">Dark (on light images)</option></Select></Field>
            <Field label="Video URL (optional, MP4/WebM)"><TextInput value={s.videoUrl ?? ''} onChange={(e) => set(i, { videoUrl: e.target.value || undefined })} /></Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Show from"><TextInput type="datetime-local" value={toLocal(s.startsAt)} onChange={(e) => set(i, { startsAt: e.target.value ? new Date(e.target.value).getTime() : null })} /></Field>
              <Field label="Until"><TextInput type="datetime-local" value={toLocal(s.endsAt)} onChange={(e) => set(i, { endsAt: e.target.value ? new Date(e.target.value).getTime() : null })} /></Field>
            </div>
          </div>
        </div>
      ))}
      {slides.length < max && <Button variant="outline" size="sm" onClick={() => onChange([...slides, newSlide()])}><Plus className="size-4" /> Add {label.toLowerCase().replace(/s$/, '')}</Button>}
    </div>
  );
}
