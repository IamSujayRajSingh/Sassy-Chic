import { Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ProductVideo } from '@shared/types';

/**
 * Product motion clip (revision 3). Nothing is downloaded until the shopper presses play: the poster
 * image stands in, the <video> gets its source on first play, preload is "none", and playback starts
 * muted (never autoplays with sound). Inline playback on phones; pauses when scrolled out of view.
 */
export default function ProductVideoPlayer({ video, className = '' }: { video: ProductVideo; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);

  useEffect(() => {
    const el = ref.current;
    if (!el || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(([e]) => {
      if (e && !e.isIntersecting && !el.paused) el.pause();
    }, { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const toggle = async () => {
    const el = ref.current;
    if (!el) return;
    if (!started) {
      el.src = video.url;
      setStarted(true);
    }
    if (el.paused) {
      try {
        await el.play();
      } catch {
        /* playback blocked or failed — controls stay available */
      }
    } else el.pause();
  };

  return (
    <div className={`relative overflow-hidden bg-stone ${className}`} data-product-video>
      <video
        ref={ref}
        poster={video.posterUrl}
        muted={muted}
        playsInline
        loop
        preload="none"
        aria-label={video.alt || 'Product video'}
        className="absolute inset-0 size-full object-cover"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onClick={() => void toggle()}
      />
      <div className="absolute bottom-3 left-3 z-[1] flex gap-2">
        <button type="button" onClick={() => void toggle()} className="grid size-10 place-items-center rounded-full bg-white/90 text-ink shadow-sm" aria-label={playing ? 'Pause video' : 'Play video'}>
          {playing ? <Pause className="size-4" aria-hidden /> : <Play className="ml-0.5 size-4 fill-ink" aria-hidden />}
        </button>
        <button type="button" onClick={() => setMuted((m) => !m)} className="grid size-10 place-items-center rounded-full bg-white/90 text-ink shadow-sm" aria-label={muted ? 'Unmute video' : 'Mute video'} aria-pressed={!muted}>
          {muted ? <VolumeX className="size-4" aria-hidden /> : <Volume2 className="size-4" aria-hidden />}
        </button>
      </div>
      {!started && <span className="pointer-events-none absolute right-3 top-3 bg-white/90 px-2 py-1 text-[0.625rem] font-semibold uppercase tracking-[0.12em]">Video</span>}
    </div>
  );
}
