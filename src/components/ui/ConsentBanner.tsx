import { useStore } from '@nanostores/react';
import { useEffect, useRef, useState } from 'react';
import { $consent } from '../../stores/ui';

/**
 * Cookie consent (client revision 2 wording). Essential storage (bag, account) always works;
 * analytics and marketing stay off until chosen, and can be changed or withdrawn later from the footer.
 * Choices control both browser tags and server-side tracking (sent with the order).
 */
export default function ConsentBanner() {
  const consent = useStore($consent);
  const [mounted, setMounted] = useState(false);
  const [custom, setCustom] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [forced, setForced] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
    const open = (e: Event) => {
      if ((e.target as HTMLElement).closest('[data-consent-open]')) {
        e.preventDefault();
        setForced(true);
        setCustom(true);
        setAnalytics($consent.get().analytics);
        setMarketing($consent.get().marketing);
        setTimeout(() => panelRef.current?.querySelector<HTMLElement>('input,button')?.focus(), 0);
      }
    };
    document.addEventListener('click', open);
    return () => document.removeEventListener('click', open);
  }, []);

  const visible = mounted && (!consent.decided || forced);
  // Floating widgets (QR, support launcher) hide while the banner is on screen so nothing overlaps it.
  useEffect(() => {
    if (visible) document.body.dataset.consentOpen = '';
    else delete document.body.dataset.consentOpen;
    return () => {
      delete document.body.dataset.consentOpen;
    };
  }, [visible]);

  if (!visible) return null;

  const decide = (a: boolean, m: boolean) => {
    $consent.set({ decided: true, analytics: a, marketing: m, at: Date.now() });
    setForced(false);
    setCustom(false);
  };

  const Option = ({ label, detail, checked, onChange, disabled }: { label: string; detail: string; checked: boolean; onChange?: (v: boolean) => void; disabled?: boolean }) => (
    <label className={`flex items-start gap-3 border-t border-line py-3 ${disabled ? '' : 'cursor-pointer'}`}>
      <input type="checkbox" className="mt-1 size-4 accent-ink" checked={checked} disabled={disabled} onChange={(e) => onChange?.(e.target.checked)} />
      <span>
        <span className="block text-sm font-medium text-ink">{label}{disabled && <span className="ml-2 text-xs font-normal text-muted">Always on</span>}</span>
        <span className="text-xs text-ink-soft">{detail}</span>
      </span>
    </label>
  );

  return (
    <div ref={panelRef} className="fixed inset-x-0 bottom-0 z-[65] border-t border-line bg-white shadow-[0_-8px_30px_-12px_rgba(0,0,0,0.15)]" role="dialog" aria-modal="false" aria-labelledby="consent-title" aria-describedby="consent-desc">
      <div className="container-sc py-5">
        {custom ? (
          <div className="mx-auto max-w-2xl">
            <p id="consent-title" className="font-display text-xl text-ink">Your preferences</p>
            <p id="consent-desc" className="mt-1 text-sm text-ink-soft">Essential cookies keep your bag and account working. Optional ones help us improve the site and show you relevant offers. You choose. <a href="/pages/privacy-policy" className="link-inline text-ink">Privacy policy</a></p>
            <div className="mt-3">
              <Option label="Essential" detail="Your bag, wishlist, sign-in and checkout." checked disabled />
              <Option label="Analytics" detail="Anonymous measurement of how the site is used (Google Analytics)." checked={analytics} onChange={setAnalytics} />
              <Option label="Marketing" detail="Measuring ad campaigns and showing relevant offers (Meta, Google)." checked={marketing} onChange={setMarketing} />
            </div>
            <div className="mt-3 flex flex-wrap justify-end gap-2">
              <button type="button" className="btn btn-outline btn-sm" onClick={() => decide(false, false)}>Essential only</button>
              <button type="button" className="btn btn-sm" onClick={() => decide(analytics, marketing)}>Save preferences</button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl text-sm text-ink-soft">
              <p id="consent-title" className="font-semibold text-ink">Your privacy, your choice</p>
              <p id="consent-desc" className="mt-1">We use essential cookies to keep your bag and account working. With your permission, we also use analytics and marketing cookies to improve your experience. <a href="/pages/privacy-policy" className="link-inline text-ink">Privacy policy</a></p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-outline btn-sm" onClick={() => { setCustom(true); setAnalytics(consent.analytics); setMarketing(consent.marketing); }}>Customise</button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => decide(false, false)}>Essential only</button>
              <button type="button" className="btn btn-sm" onClick={() => decide(true, true)}>Accept all</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
