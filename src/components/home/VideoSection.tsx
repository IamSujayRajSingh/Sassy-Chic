import { useStore } from '@nanostores/react';
import { ChevronLeft, ChevronRight, ExternalLink, Play, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { VideoCollaboration } from '@shared/types';
import { $consent } from '../../stores/ui';

interface Props {
  id: string;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  videos: VideoCollaboration[];
}

/** YouTube id from youtube.com/watch?v=, youtu.be/ or /shorts/ links. */
function youtubeId(url: string): string | null {
  const m = url.match(/(?:youtu\.be\/|v=|\/shorts\/|\/embed\/)([A-Za-z0-9_-]{6,20})/);
  return m?.[1] ?? null;
}

/**
 * Creator / collaboration videos. Thumbnails only on load (no video is fetched or autoplayed until a
 * visitor opens one); one player at a time; third-party embeds only with marketing consent.
 */
export default function VideoSection({ id, eyebrow, title, subtitle, videos }: Props) {
  const [open, setOpen] = useState<number | null>(null);
  const track = useRef<HTMLUListElement>(null);
  const scroll = (dir: 1 | -1) => track.current?.scrollBy({ left: dir * (track.current.clientWidth * 0.8), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  const anyPlaceholder = videos.some((v) => v.placeholder);

  return (
    <section className="section-sc" aria-labelledby={`h-${id}`}>
      <div className="container-sc mb-8 flex items-end justify-between gap-4">
        <div>
          {eyebrow && <p className="eyebrow text-muted mb-3">{eyebrow}</p>}
          <h2 id={`h-${id}`} className="display-lg">{title}</h2>
          {subtitle && <p className="mt-2 text-ink-soft">{subtitle}</p>}
          {anyPlaceholder && <p className="mt-2 text-xs text-warning">Development placeholders — client videos pending.</p>}
        </div>
        <div className="flex shrink-0 gap-2 lg:hidden">
          <button type="button" onClick={() => scroll(-1)} className="grid size-10 place-items-center border border-line-strong" aria-label="Previous videos"><ChevronLeft className="size-4" /></button>
          <button type="button" onClick={() => scroll(1)} className="grid size-10 place-items-center border border-line-strong" aria-label="Next videos"><ChevronRight className="size-4" /></button>
        </div>
      </div>
      <div className="container-sc">
        <ul ref={track} className="-mx-[var(--sc-gutter)] flex snap-x snap-mandatory gap-3 overflow-x-auto px-[var(--sc-gutter)] pb-2 [scrollbar-width:none] lg:mx-0 lg:grid lg:grid-cols-6 lg:overflow-visible lg:px-0">
          {videos.map((v, i) => (
            <li key={v.id} className="w-[46vw] shrink-0 snap-start sm:w-[30vw] md:w-[24vw] lg:w-auto">
              <button type="button" onClick={() => setOpen(i)} className="group relative block aspect-[9/16] w-full overflow-hidden bg-stone text-left" aria-label={`Play video: ${v.title}${v.creatorName ? ` by ${v.creatorName}` : ''}`}>
                {v.thumbnailUrl && <img src={v.thumbnailUrl} alt="" loading="lazy" decoding="async" width={360} height={640} className="absolute inset-0 size-full object-cover transition-transform duration-700 group-hover:scale-[1.03]" />}
                <span className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
                <span className="absolute left-1/2 top-1/2 grid size-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-ink transition-transform group-hover:scale-105" aria-hidden><Play className="ml-0.5 size-4 fill-ink" /></span>
                {v.placeholder && <span className="badge absolute left-2 top-2 !bg-warning !text-white">Placeholder</span>}
                <span className="absolute inset-x-0 bottom-0 p-3 text-white">
                  {v.creatorName && <span className="block text-[0.6875rem] uppercase tracking-[0.12em] opacity-80">{v.creatorName}</span>}
                  <span className="mt-0.5 block text-sm leading-snug">{v.title}</span>
                </span>
              </button>
              {v.ctaLabel && v.ctaUrl && <a href={v.ctaUrl} className="link-underline mt-3 !text-[0.6875rem]">{v.ctaLabel}</a>}
            </li>
          ))}
        </ul>
      </div>
      {open !== null && videos[open] && <VideoModal video={videos[open]} onClose={() => setOpen(null)} />}
    </section>
  );
}

function VideoModal({ video: v, onClose }: { video: VideoCollaboration; onClose: () => void }) {
  const consent = useStore($consent);
  const closeRef = useRef<HTMLButtonElement>(null);
  const yt = v.videoType === 'youtube' ? youtubeId(v.externalVideoUrl) : null;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      previous?.focus(); // unmounting the <video> stops playback
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[80] grid place-items-center bg-ink/80 p-4" role="dialog" aria-modal="true" aria-label={v.title} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="relative w-full max-w-[min(420px,90vw)]">
        <button ref={closeRef} type="button" onClick={onClose} className="absolute -top-12 right-0 grid size-10 place-items-center rounded-full bg-white text-ink" aria-label="Close video"><X className="size-5" /></button>
        <div className="relative aspect-[9/16] w-full overflow-hidden bg-black">
          {v.placeholder ? (
            <div className="grid size-full place-items-center p-8 text-center text-sm text-white/80">Development placeholder — the client’s video will play here once uploaded in Admin → Videos & Collaborations.</div>
          ) : v.videoType === 'upload' && v.videoUrl ? (
            <video className="size-full object-cover" controls autoPlay playsInline preload="metadata" poster={v.thumbnailUrl || undefined}>
              <source src={v.videoUrl} />
              {v.captionsUrl && <track kind="captions" src={v.captionsUrl} srcLang="en" label="English" default />}
            </video>
          ) : yt && consent.marketing ? (
            <iframe className="size-full" src={`https://www.youtube-nocookie.com/embed/${yt}?autoplay=1&rel=0&modestbranding=1&cc_load_policy=1`} title={v.title} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
          ) : (
            <div className="grid size-full place-items-center p-8 text-center text-white">
              <div>
                {v.thumbnailUrl && <img src={v.thumbnailUrl} alt="" className="absolute inset-0 -z-0 size-full object-cover opacity-40" />}
                <p className="relative text-sm">{v.videoType === 'youtube' ? 'This video is hosted on YouTube. Accept marketing cookies to play it here, or watch it on YouTube.' : 'This video is hosted on Instagram.'}</p>
                {v.externalVideoUrl && <a href={v.externalVideoUrl} target="_blank" rel="noopener noreferrer" className="relative mt-4 inline-flex items-center gap-2 border-b border-white pb-1 text-xs font-semibold uppercase tracking-[0.14em]">Watch on {v.videoType === 'youtube' ? 'YouTube' : 'Instagram'} <ExternalLink className="size-3.5" /></a>}
                {v.videoType === 'youtube' && !consent.marketing && <button type="button" data-consent-open className="relative mt-4 block w-full text-xs underline">Cookie preferences</button>}
              </div>
            </div>
          )}
        </div>
        <div className="mt-3 text-white">
          {v.creatorName && <p className="text-[0.6875rem] uppercase tracking-[0.12em] opacity-80">{v.creatorName}</p>}
          <p className="text-sm">{v.title}</p>
          {v.description && !v.placeholder && <p className="mt-1 text-xs opacity-75">{v.description}</p>}
          {v.ctaLabel && v.ctaUrl && <a href={v.ctaUrl} className="mt-2 inline-block border-b border-white pb-0.5 text-xs font-semibold uppercase tracking-[0.14em]">{v.ctaLabel}</a>}
        </div>
      </div>
    </div>
  );
}
