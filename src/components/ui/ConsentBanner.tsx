import { useStore } from '@nanostores/react';
import { useEffect, useState } from 'react';
import { $consent } from '../../stores/ui';

/** Cookie consent. Analytics and marketing tags stay off until the visitor opts in. Privacy-preserving default. */
export default function ConsentBanner() {
  const consent = useStore($consent);
  const [mounted, setMounted] = useState(false);
  const [custom, setCustom] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [forced, setForced] = useState(false);

  useEffect(() => {
    setMounted(true);
    const open = (e: Event) => {
      if ((e.target as HTMLElement).closest('[data-consent-open]')) {
        setForced(true);
        setCustom(true);
        setAnalytics($consent.get().analytics);
        setMarketing($consent.get().marketing);
      }
    };
    document.addEventListener('click', open);
    return () => document.removeEventListener('click', open);
  }, []);

  if (!mounted || (consent.decided && !forced)) return null;

  const decide = (a: boolean, m: boolean) => {
    $consent.set({ decided: true, analytics: a, marketing: m, at: Date.now() });
    setForced(false);
  };

  return (
    <div className="fixed inset-x-0 bottom-0 z-[65] border-t border-line bg-white shadow-[0_-8px_30px_-12px_rgba(0,0,0,0.15)]" role="dialog" aria-label="Cookie preferences" aria-live="polite">
      <div className="container-sc flex flex-col gap-4 py-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="max-w-2xl text-sm text-ink-soft">
          <p className="font-semibold text-ink">Your privacy, your choice</p>
          <p className="mt-1">We use essential storage to run your bag and account. With your permission we also use analytics and marketing cookies to improve the site and measure campaigns. <a href="/policies/privacy" className="link-inline">Privacy policy</a></p>
          {custom && (
            <div className="mt-3 flex flex-wrap gap-5">
              <label className="flex items-center gap-2"><input type="checkbox" checked disabled /> Essential</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={analytics} onChange={(e) => setAnalytics(e.target.checked)} /> Analytics</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} /> Marketing</label>
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {custom ? (
            <button type="button" className="btn btn-sm" onClick={() => decide(analytics, marketing)}>Save choices</button>
          ) : (
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setCustom(true)}>Customise</button>
          )}
          <button type="button" className="btn btn-outline btn-sm" onClick={() => decide(false, false)}>Essential only</button>
          <button type="button" className="btn btn-sm" onClick={() => decide(true, true)}>Accept all</button>
        </div>
      </div>
    </div>
  );
}
