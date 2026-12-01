import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { MediaItem, ProductVideo } from '@shared/types';
import ProductVideoPlayer from './ProductVideoPlayer';

export type GalleryEntry = { type: 'image'; media: MediaItem } | { type: 'video'; video: ProductVideo };

interface Props {
  items: GalleryEntry[];
  label: string;
  /** Changing this resets the gallery to the first photograph (e.g. a new colour). */
  resetKey?: string;
  onZoom?: (imageIndex: number) => void;
  eagerFirst?: boolean;
  className?: string;
  sizes?: string;
  /** Thumbnail strip under the gallery (desktop Quick View). */
  thumbs?: boolean;
}

/**
 * Swipeable product gallery (phones, Quick View). Native scroll-snap gives smooth touch swipes;
 * arrows and keyboard keys move one photograph at a time; the indicator shows the position.
 * Images after the first load lazily.
 */
export default function SwipeGallery({ items, label, resetKey, onZoom, eagerFirst = false, className = '', sizes = '100vw', thumbs = false }: Props) {
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const count = items.length;

  useEffect(() => {
    setActive(0);
    track.current?.scrollTo({ left: 0 });
  }, [resetKey]);

  const go = (i: number) => {
    const el = track.current;
    const next = Math.max(0, Math.min(count - 1, i));
    setActive(next);
    el?.scrollTo({ left: next * el.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  let imageIndex = -1;

  return (
    <div className={`relative ${className}`}>
      <div
        ref={track}
        className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        onScroll={(e) => setActive(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') { e.preventDefault(); go(active + 1); }
          if (e.key === 'ArrowLeft') { e.preventDefault(); go(active - 1); }
        }}
        tabIndex={0}
        role="region"
        aria-roledescription="carousel"
        aria-label={label}
      >
        {items.map((it, i) => {
          if (it.type === 'video') return <div key={`v-${it.video.url}`} className="relative w-full shrink-0 snap-center snap-always aspect-[3/4]" aria-roledescription="slide" aria-label={`${i + 1} of ${count}: video`}><ProductVideoPlayer video={it.video} className="absolute inset-0" /></div>;
          imageIndex++;
          const zoomIndex = imageIndex;
          const m = it.media;
          const img = <img src={m.url} alt={m.alt} width={m.width ?? 900} height={m.height ?? 1200} sizes={sizes} className="absolute inset-0 size-full object-cover" loading={i === 0 && eagerFirst ? 'eager' : 'lazy'} fetchPriority={i === 0 && eagerFirst ? 'high' : 'auto'} decoding="async" draggable={false} />;
          return onZoom ? (
            <button key={m.url} type="button" onClick={() => onZoom(zoomIndex)} className="relative w-full shrink-0 snap-center snap-always aspect-[3/4] bg-stone cursor-zoom-in" aria-label={`Enlarge photo ${i + 1} of ${count}`}>{img}</button>
          ) : (
            <div key={m.url} className="relative w-full shrink-0 snap-center snap-always aspect-[3/4] bg-stone" aria-roledescription="slide" aria-label={`${i + 1} of ${count}`}>{img}</div>
          );
        })}
      </div>
      {count > 1 && (
        <>
          {active > 0 && <button type="button" onClick={() => go(active - 1)} className="absolute left-3 top-1/2 z-[1] grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-ink shadow-sm" aria-label="Previous photo"><ArrowLeft className="size-5" strokeWidth={1.6} aria-hidden /></button>}
          {active < count - 1 && <button type="button" onClick={() => go(active + 1)} className="absolute right-3 top-1/2 z-[1] grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-ink shadow-sm" aria-label="Next photo"><ArrowRight className="size-5" strokeWidth={1.6} aria-hidden /></button>}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex h-[3px] bg-white/50" aria-hidden>
            {items.map((_, i) => <span key={i} className={`h-full flex-1 transition-colors ${i === active ? 'bg-ink' : 'bg-transparent'}`} />)}
          </div>
          <p className="sr-only" aria-live="polite">Photo {active + 1} of {count}</p>
          <span className="pointer-events-none absolute left-3 top-3 bg-white/85 px-2 py-0.5 text-[0.6875rem] tabular-nums" aria-hidden>{active + 1} / {count}</span>
        </>
      )}
      {thumbs && count > 1 && (
        <ul className="mt-1 hidden gap-1 md:flex" aria-label="All photos">
          {items.map((it, i) => (
            <li key={i} className="w-14">
              <button type="button" onClick={() => go(i)} aria-label={`Show photo ${i + 1}`} aria-current={i === active} className={`relative block aspect-[3/4] w-full overflow-hidden bg-stone ${i === active ? 'ring-1 ring-ink ring-offset-1' : 'opacity-70 hover:opacity-100'}`}>
                {it.type === 'image' ? <img src={it.media.url} alt="" width={56} height={75} loading="lazy" className="absolute inset-0 size-full object-cover" /> : <img src={it.video.posterUrl} alt="" width={56} height={75} loading="lazy" className="absolute inset-0 size-full object-cover" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
