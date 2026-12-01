import { lazy, Suspense, useEffect, useState } from 'react';

const SupportPanel = lazy(() => import('./SupportPanel'));

/** The Sassy Chic monogram (same mark as the site icon). */
export function Monogram({ logoUrl, className = 'size-12' }: { logoUrl?: string; className?: string }) {
  if (logoUrl) return <img src={logoUrl} alt="" className={`${className} rounded-full object-cover`} />;
  return (
    <span className={`${className} relative grid place-items-center rounded-full bg-navy font-display text-[1.05rem] tracking-[0.06em] text-white`} aria-hidden>
      SC
      <span className="absolute bottom-[18%] left-1/2 size-1 -translate-x-1/2 rounded-full bg-brass" />
    </span>
  );
}

/**
 * Floating support launcher (revision 3, lower right). The panel's code and configuration load only
 * when a shopper opens it. Minimise keeps the conversation; close resets it.
 */
export default function SupportLauncher({ name, logoUrl }: { name: string; logoUrl?: string }) {
  const [state, setState] = useState<'closed' | 'open' | 'minimised'>('closed');
  const [session, setSession] = useState(0);

  // Other parts of the page (e.g. "Need help?" links) can open the assistant.
  useEffect(() => {
    const open = () => setState('open');
    window.addEventListener('sc:open-support', open);
    return () => window.removeEventListener('sc:open-support', open);
  }, []);

  return (
    <>
      {state !== 'open' && (
        <button
          type="button"
          onClick={() => setState('open')}
          onPointerEnter={() => void import('./SupportPanel')}
          onFocus={() => void import('./SupportPanel')}
          className="sc-float sc-pop fixed right-4 z-[55] rounded-full shadow-[0_10px_30px_-10px_rgba(14,23,48,0.55)] ring-2 ring-white transition-transform hover:scale-105 focus-visible:scale-105 sm:right-6"
          style={{ bottom: 'var(--sc-float-bottom)' }}
          aria-label={`Open ${name}${state === 'minimised' ? ' (conversation in progress)' : ''}`}
          aria-haspopup="dialog"
          data-support-launcher
        >
          <Monogram logoUrl={logoUrl} className="size-[3.25rem]" />
          {state === 'minimised' && <span className="absolute -right-0.5 -top-0.5 size-3 rounded-full bg-brass ring-2 ring-white" aria-hidden />}
        </button>
      )}
      {state !== 'closed' && (
        <Suspense fallback={null}>
          <SupportPanel
            key={session}
            hidden={state === 'minimised'}
            onMinimise={() => setState('minimised')}
            onClose={() => { setState('closed'); setSession((s) => s + 1); }}
          />
        </Suspense>
      )}
    </>
  );
}
