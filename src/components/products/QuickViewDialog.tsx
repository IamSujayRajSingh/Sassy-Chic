import { Ruler, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatINR } from '@shared/money';
import type { PublicProduct, SizeGuide } from '@shared/types';
import { fetchProducts } from './MiniCard';
import SizeGuideTable from './SizeGuideTable';
import SwipeGallery from './SwipeGallery';
import { addVariant, availabilityText, useVariantSelection } from './useVariantSelection';
import { useDialog } from '../ui/useDialog';
import { toast } from '../../stores/ui';

interface Props {
  productId: string;
  offer?: string;
  onClose: () => void;
}

/**
 * Quick View (revision 3). Desktop: centred dialog with gallery + details. Phones: full-screen viewer with
 * extra-large swipeable photography and a sticky "Select a size — ₹…" / "Add to bag — ₹…" action.
 * Product, price and availability come from the live public catalogue; the bag is the normal cart.
 */
export default function QuickViewDialog({ productId, offer, onClose }: Props) {
  const [state, setState] = useState<{ status: 'loading' } | { status: 'error' } | { status: 'ready'; product: PublicProduct }>({ status: 'loading' });
  const panel = useRef<HTMLDivElement>(null);
  useDialog(panel, onClose);

  const load = () => {
    setState({ status: 'loading' });
    fetchProducts([productId])
      .then(([p]) => setState(p ? { status: 'ready', product: p } : { status: 'error' }))
      .catch(() => setState({ status: 'error' }));
  };
  useEffect(load, [productId]);
  useEffect(() => {
    panel.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
  }, []);

  return (
    <div className="fixed inset-0 z-[75] md:grid md:place-items-center" data-quick-view-dialog>
      <div className="absolute inset-0 hidden bg-ink/50 md:block" onClick={onClose} aria-hidden />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="qv-title"
        className="sc-pop fixed inset-0 flex flex-col bg-white md:relative md:inset-auto md:grid md:h-[min(90vh,800px)] md:w-[min(94vw,1040px)] md:grid-cols-[1fr_1fr] md:grid-rows-[minmax(0,1fr)_auto]"
      >
        <button type="button" onClick={onClose} data-autofocus="" className="absolute right-3 top-3 z-10 grid size-10 place-items-center rounded-full bg-white/90 text-ink shadow-sm" aria-label="Close quick view">
          <X className="size-5" strokeWidth={1.6} aria-hidden />
        </button>
        {state.status === 'loading' && (
          <div className="flex flex-1 flex-col md:col-span-2 md:row-span-2 md:grid md:grid-cols-[1.1fr_1fr]" role="status" aria-label="Loading product">
            <div className="skeleton aspect-[3/4] w-full md:aspect-auto md:h-full" />
            <div className="space-y-3 p-6"><div className="skeleton h-6 w-2/3" /><div className="skeleton h-5 w-1/3" /><div className="skeleton h-24 w-full" /></div>
            <h2 id="qv-title" className="sr-only">Loading product</h2>
          </div>
        )}
        {state.status === 'error' && (
          <div className="grid flex-1 place-items-center p-8 text-center md:col-span-2 md:row-span-2">
            <div>
              <h2 id="qv-title" className="heading-caps">We couldn’t load this product</h2>
              <p className="mt-2 text-sm text-ink-soft">Check your connection and try again.</p>
              <button type="button" className="btn btn-sm mt-5" onClick={load}>Try again</button>
            </div>
          </div>
        )}
        {state.status === 'ready' && <QuickViewBody product={state.product} offer={offer} onClose={onClose} />}
      </div>
    </div>
  );
}

function QuickViewBody({ product: p, offer, onClose }: { product: PublicProduct; offer?: string; onClose: () => void }) {
  const sel = useVariantSelection(p);
  const [needSize, setNeedSize] = useState(false);
  const [guide, setGuide] = useState<{ open: boolean; data?: SizeGuide | null }>({ open: false });
  const sizesRef = useRef<HTMLFieldSetElement>(null);
  const avail = availabilityText(sel.variant, sel.soldOut, sel.colour);
  const href = `/products/${p.slug}${sel.variant ? `?variant=${sel.variant.id}` : ''}`;

  const focusSizes = () => {
    setNeedSize(true);
    // Scroll inside the dialog only — the collection page behind must keep its position.
    const el = sizesRef.current;
    let scroller = el?.parentElement ?? null;
    while (scroller && !(/(auto|scroll)/.test(getComputedStyle(scroller).overflowY) && scroller.scrollHeight > scroller.clientHeight)) scroller = scroller.parentElement;
    if (el && scroller && scroller !== document.documentElement && scroller !== document.body) {
      const top = el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - 24;
      scroller.scrollTo({ top, behavior: 'smooth' });
    }
    sizesRef.current?.querySelector<HTMLButtonElement>('[role="group"] button:not([disabled])')?.focus({ preventScroll: true });
  };
  const add = () => {
    if (!sel.variant) return focusSizes();
    if (!addVariant(p, sel.variant, sel.media)) return;
    toast(`Added to your bag — ${sel.variant.colour}, ${sel.variant.size}`, 'success', { label: 'View bag', href: '/cart' });
    onClose();
  };
  const openGuide = async () => {
    setGuide({ open: !guide.open, data: guide.data });
    if (guide.data !== undefined) return;
    try {
      const r = await fetch(`/api/size-guide?id=${encodeURIComponent(p.sizeGuideId)}`);
      setGuide({ open: true, data: r.ok ? ((await r.json()) as { guide: SizeGuide | null }).guide : null });
    } catch {
      setGuide({ open: true, data: null });
    }
  };

  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto md:contents">
        <div className="md:row-span-2 md:overflow-y-auto md:bg-stone">
          <SwipeGallery items={sel.media.map((m) => ({ type: 'image' as const, media: m }))} label={`${p.name} photos`} resetKey={sel.colour} eagerFirst sizes="(min-width:768px) 540px, 100vw" thumbs />
        </div>
        <div className="space-y-6 p-5 pb-8 md:overflow-y-auto md:p-8">
          <div className="pr-10">
            <h2 id="qv-title" className="text-xl font-medium leading-snug">{p.name}</h2>
            <p className="mt-2 flex flex-wrap items-baseline gap-x-2">
              {sel.off > 0 && <s className="text-sm text-muted"><span className="sr-only">MRP </span>{formatINR(sel.mrp)}</s>}
              <span className="text-lg font-semibold"><span className="sr-only">Price </span>{formatINR(sel.price)}</span>
              {sel.off > 0 && <span className="text-sm font-medium text-sale">{sel.off}% off</span>}
            </p>
            {offer && <p className="mt-1 text-xs text-sale">{offer}</p>}
          </div>

          {p.colours.length > 0 && (
            <fieldset>
              <legend className="text-sm text-ink-soft">Colour <span className="ml-1 text-ink">{sel.colour}</span></legend>
              <div className="mt-3 flex flex-wrap gap-2.5">
                {p.colours.map((c) => {
                  const out = p.variants.filter((v) => v.colour === c.name).every((v) => v.availability === 'out_of_stock');
                  return (
                    <button key={c.name} type="button" onClick={() => sel.setColour(c.name)} aria-pressed={sel.colour === c.name} aria-label={`${c.name}${out ? ', sold out' : ''}`} title={c.name} className={`relative size-9 rounded-full ring-offset-2 ${sel.colour === c.name ? 'ring-1 ring-ink' : 'ring-1 ring-transparent hover:ring-line-strong'}`}>
                      <span className="absolute inset-1 rounded-full ring-1 ring-black/10" style={{ background: c.hex }} />
                      {out && <span className="absolute left-1/2 top-1/2 h-px w-7 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-ink/60" aria-hidden />}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}

          <fieldset ref={sizesRef} aria-describedby={needSize && !sel.variant ? 'qv-size-hint' : undefined}>
            <div className="flex items-center justify-between">
              <legend className="text-sm text-ink-soft">Size</legend>
              {p.sizeGuideId && <button type="button" onClick={() => void openGuide()} aria-expanded={guide.open} className="inline-flex items-center gap-1.5 text-xs underline underline-offset-4"><Ruler className="size-3.5" aria-hidden /> Size guide</button>}
            </div>
            <div className="mt-3 grid grid-cols-5 gap-2" role="group" aria-label="Choose a size">
              {sel.colourVariants.map((v) => {
                const out = v.availability === 'out_of_stock';
                return (
                  <button key={v.id} type="button" disabled={out} onClick={() => { sel.setSize(v.size); setNeedSize(false); }} aria-pressed={sel.size === v.size} aria-label={`Size ${v.size}${out ? ', sold out' : v.availability === 'low_stock' ? ', only a few left' : ''}`} className={`h-11 border text-sm font-medium transition-colors ${sel.size === v.size ? 'border-ink bg-ink text-white' : 'border-line-strong hover:border-ink'} disabled:cursor-not-allowed disabled:border-line disabled:text-muted disabled:line-through`}>
                    {v.size}
                  </button>
                );
              })}
            </div>
            {needSize && !sel.variant && <p id="qv-size-hint" className="field-error" role="alert">Choose a size to add this to your bag.</p>}
            {avail && <p className={`mt-3 text-sm ${avail.tone === 'out' ? 'text-error' : avail.tone === 'low' ? 'text-sale' : 'text-success'}`} aria-live="polite">{avail.text}</p>}
            {guide.open && (
              <div className="mt-4 border border-line p-4">
                {guide.data === undefined ? <p className="text-sm text-muted">Loading size guide…</p> : guide.data ? <SizeGuideTable guide={guide.data} /> : <p className="text-sm text-ink-soft">The size guide is unavailable right now. <a className="link-inline" href="/size-guide">Open the size guide</a></p>}
                {p.fit && <p className="mt-3 text-xs text-ink-soft">{p.fit}</p>}
              </div>
            )}
            {p.modelInformation && <p className="mt-3 text-xs text-muted">{p.modelInformation}</p>}
          </fieldset>

          {p.shortDescription && <p className="text-sm text-ink-soft">{p.shortDescription}</p>}
        </div>
      </div>
      <div className="border-t border-line bg-white p-3 md:col-start-2 md:p-5" data-qv-actions>
        <button type="button" className="btn w-full tracking-[0.1em]" disabled={sel.soldOut} onClick={add}>
          {sel.soldOut ? 'Sold out' : sel.variant ? `Add to bag — ${formatINR(sel.variant.sellingPricePaise)}` : `Select a size — ${formatINR(sel.price)}`}
        </button>
        <a href={href} className="mt-3 block text-center text-sm underline underline-offset-4">View full details</a>
      </div>
    </>
  );
}
