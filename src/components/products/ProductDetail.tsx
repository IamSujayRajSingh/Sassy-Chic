import { useStore } from '@nanostores/react';
import { ChevronRight, Heart, Ruler, Shirt, Truck, X } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { formatINR } from '@shared/money';
import { canCompareColours } from '@shared/merchandising';
import type { MediaItem, PublicProduct, PublicSettings, Review, Serviceability, SizeGuide } from '@shared/types';
import { $wishlist, toggleWishlist } from '../../stores/wishlist';
import { rememberProduct, toast } from '../../stores/ui';
import { getApi, ApiError } from '../../lib/api/client';
import { track } from '../../lib/analytics';
import { addVariant, availabilityText, useVariantSelection } from './useVariantSelection';
import SwipeGallery, { type GalleryEntry } from './SwipeGallery';
import ProductVideoPlayer from './ProductVideoPlayer';
import SizeGuideTable from './SizeGuideTable';
import AskQuestion from './AskQuestion';
import Dialog from '../ui/Dialog';
import { useDialog } from '../ui/useDialog';

const CompareColours = lazy(() => import('./CompareColours'));
const DiscoverSize = lazy(() => import('./DiscoverSize'));

type Settings = Pick<PublicSettings, 'promoMessage' | 'freeShippingThresholdPaise' | 'standardShippingPaise' | 'exchangeDays' | 'returnDays' | 'codEnabled' | 'metroDeliveryText' | 'otherDeliveryText' | 'refundProcessingDays' | 'processingTimeText' | 'changeOfMindRefunds'>;

interface Props {
  product: PublicProduct;
  sizeGuide: SizeGuide | null;
  settings: Settings;
  breadcrumb: { name: string; href?: string }[];
  reviews: Review[];
  initialVariantId?: string;
}

/**
 * Product page (revision 3, Calvin Klein layout reference): extra-large photography (~62% of the width,
 * stacked on desktop, swipeable on phones, optional motion clip), and a sticky information panel in the
 * requested order — breadcrumb, title, genuine rating, price, offer, colours (+ compare), sizes
 * (+ discover your size, size guide, model details), purchase, About, then the information accordions.
 */
export default function ProductDetail({ product: p, sizeGuide, settings, breadcrumb, reviews, initialVariantId }: Props) {
  const sel = useVariantSelection(p, initialVariantId);
  const [sizeError, setSizeError] = useState(false);
  const [modal, setModal] = useState<'guide' | 'compare' | 'discover' | null>(null);
  const [zoom, setZoom] = useState<number | null>(null);
  const [pin, setPin] = useState('');
  const [pinState, setPinState] = useState<{ busy: boolean; result?: Serviceability; error?: string }>({ busy: false });
  const wishlist = useStore($wishlist);
  const [mounted, setMounted] = useState(false);
  const saved = mounted && wishlist.includes(p.id);
  const buyRef = useRef<HTMLDivElement>(null);
  const sizesRef = useRef<HTMLFieldSetElement>(null);
  const askRef = useRef<HTMLDetailsElement>(null);
  const reviewsRef = useRef<HTMLDetailsElement>(null);
  const [showSticky, setShowSticky] = useState(false);
  const compare = useMemo(() => canCompareColours(p), [p]);
  const avail = availabilityText(sel.variant, sel.soldOut, sel.colour);

  // Gallery: photographs for the selected colour, with the motion clip after the first photograph.
  const entries: GalleryEntry[] = useMemo(() => {
    const list: GalleryEntry[] = sel.media.map((m) => ({ type: 'image', media: m }));
    if (p.video?.url && p.video.posterUrl) list.splice(Math.min(1, list.length), 0, { type: 'video', video: p.video });
    return list;
  }, [sel.media, p.video]);

  useEffect(() => {
    setMounted(true);
    rememberProduct(p.id);
    track('ViewContent', { items: [{ id: p.id, pricePaise: p.sellingPricePaise, quantity: 1 }] });
    // The support assistant can open "Ask a question" here.
    const openAsk = () => {
      if (!askRef.current) return;
      askRef.current.open = true;
      askRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setTimeout(() => askRef.current?.querySelector<HTMLInputElement>('input[name="name"]')?.focus({ preventScroll: true }), 350);
    };
    window.addEventListener('sc:open-ask', openAsk);
    if (location.hash === '#reviews' && reviewsRef.current) reviewsRef.current.open = true;
    return () => window.removeEventListener('sc:open-ask', openAsk);
  }, [p.id, p.sellingPricePaise]);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (sel.variant) url.searchParams.set('variant', sel.variant.id);
    else url.searchParams.delete('variant');
    window.history.replaceState(null, '', url);
  }, [sel.variant]);

  useEffect(() => {
    const el = buyRef.current;
    if (!el || !('IntersectionObserver' in window)) return;
    // Phones/tablets (reference): the sticky purchase bar shows whenever the main purchase button is off screen.
    const io = new IntersectionObserver(([e]) => setShowSticky(!e?.isIntersecting), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  // Floating widgets (support launcher) move above the sticky purchase bar on phones.
  useEffect(() => {
    const on = showSticky && !sel.soldOut && matchMedia('(max-width: 1023px)').matches;
    if (on) document.body.dataset.stickyCta = '';
    else delete document.body.dataset.stickyCta;
    return () => {
      delete document.body.dataset.stickyCta;
    };
  }, [showSticky, sel.soldOut]);

  const focusSizes = () => {
    setSizeError(true);
    sizesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    sizesRef.current?.querySelector<HTMLButtonElement>('[role="group"] button:not([disabled])')?.focus({ preventScroll: true });
  };

  const add = (buyNow: boolean) => {
    if (!sel.variant) return focusSizes();
    if (!addVariant(p, sel.variant, sel.media)) return;
    if (buyNow) window.location.href = '/checkout';
    else toast(`Added to your bag — ${sel.variant.colour}, ${sel.variant.size}`, 'success', { label: 'View bag', href: '/cart' });
  };

  const checkPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[1-9][0-9]{5}$/.test(pin)) {
      setPinState({ busy: false, error: 'Enter a valid 6-digit PIN code.' });
      return;
    }
    setPinState({ busy: true });
    try {
      const api = await getApi();
      const result = (await api.store('serviceability', { pin })) as Serviceability;
      setPinState({ busy: false, result });
    } catch (err) {
      setPinState({ busy: false, error: err instanceof ApiError ? err.message : 'Could not check this PIN code right now.' });
    }
  };

  const ctaLabel = sel.soldOut ? 'Sold out' : sel.variant ? 'Add to bag' : 'Select a size';
  const inr = (paise: number) => formatINR(paise);
  const rating = p.rating && p.rating.count > 0 ? p.rating : null;
  const imageZoom = (mediaIndex: number) => setZoom(mediaIndex);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.65fr)_minmax(340px,1fr)] lg:gap-12 xl:gap-16">
      {/* Gallery */}
      <div>
        <div className="-mx-[var(--sc-gutter)] lg:hidden">
          <SwipeGallery items={entries} label={`${p.name} photos`} resetKey={sel.colour} onZoom={imageZoom} eagerFirst sizes="100vw" />
        </div>
        <ul className="hidden gap-1 lg:grid" aria-label={`${p.name} photos`} data-pdp-gallery>
          {entries.map((e, i) => {
            if (e.type === 'video') return <li key={`v-${e.video.url}`}><ProductVideoPlayer video={e.video} className="aspect-[3/4] w-full" /></li>;
            const mediaIndex = sel.media.indexOf(e.media);
            return (
              <li key={e.media.url}>
                <button type="button" onClick={() => setZoom(mediaIndex)} className="relative block aspect-[3/4] w-full cursor-zoom-in overflow-hidden bg-stone" aria-label={`Enlarge photo ${i + 1} of ${entries.length}${e.media.alt ? `: ${e.media.alt}` : ''}`}>
                  <img src={e.media.url} alt={e.media.alt} width={e.media.width ?? 900} height={e.media.height ?? 1200} sizes="(min-width:1024px) 62vw, 100vw" className="absolute inset-0 size-full object-cover" loading={i === 0 ? 'eager' : 'lazy'} fetchPriority={i === 0 ? 'high' : 'auto'} decoding="async" />
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Information panel */}
      <div className="lg:sticky lg:top-[88px] lg:max-h-[calc(100dvh-104px)] lg:self-start lg:overflow-y-auto lg:pr-2 [scrollbar-width:thin]" data-pdp-info>
        <nav aria-label="Breadcrumb" className="text-xs text-muted">
          <ol className="flex flex-wrap gap-1.5">
            {breadcrumb.map((b, i) => (
              <li key={b.name} className="flex gap-1.5">
                {i > 0 && <span aria-hidden>/</span>}
                {b.href ? <a href={b.href} className="hover:text-ink">{b.name}</a> : <span aria-current="page" className="text-ink">{b.name}</span>}
              </li>
            ))}
          </ol>
        </nav>
        <h1 className="mt-4 text-[clamp(1.45rem,1.2rem+0.9vw,2rem)] font-medium leading-tight tracking-[-0.01em]">{p.name}</h1>
        {rating && (
          <a href="#reviews" onClick={() => { if (reviewsRef.current) reviewsRef.current.open = true; }} className="mt-2 inline-flex items-center gap-1.5 text-sm" aria-label={`Rated ${rating.average.toFixed(1)} out of 5 from ${rating.count} verified reviews`}>
            <span aria-hidden>{'★'.repeat(Math.round(rating.average))}<span className="text-line-strong">{'★'.repeat(5 - Math.round(rating.average))}</span></span>
            <span className="text-ink-soft">({rating.count})</span>
          </a>
        )}
        <div className="mt-3 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          {sel.off > 0 && <s className="text-muted"><span className="sr-only">MRP </span>{inr(sel.mrp)}</s>}
          <span className="text-xl font-semibold"><span className="sr-only">Price </span>{inr(sel.price)}</span>
          {sel.off > 0 && <span className="font-medium text-sale">{sel.off}% off</span>}
        </div>
        <p className="mt-1 text-xs text-muted">MRP inclusive of all taxes</p>
        {settings.promoMessage && <p className="mt-3 text-sm text-ink-soft">{settings.promoMessage}</p>}

        {/* Colour */}
        <fieldset className="mt-7">
          <div className="flex items-baseline justify-between gap-4">
            <legend className="text-sm text-ink-soft">Colour <span className="ml-1.5 text-ink">{sel.colour}</span></legend>
            {compare && <button type="button" onClick={() => setModal('compare')} className="text-sm underline underline-offset-4 hover:no-underline" aria-haspopup="dialog">Compare colours</button>}
          </div>
          <div className="mt-3 flex flex-wrap gap-3">
            {p.colours.map((c) => {
              const out = p.variants.filter((v) => v.colour === c.name).every((v) => v.availability === 'out_of_stock');
              return (
                <button key={c.name} type="button" onClick={() => sel.setColour(c.name)} aria-pressed={sel.colour === c.name} aria-label={`${c.name}${out ? ', sold out' : ''}`} title={c.name} className={`relative size-10 rounded-full ring-offset-2 ${sel.colour === c.name ? 'ring-1 ring-ink' : 'ring-1 ring-transparent hover:ring-line-strong'}`}>
                  <span className="absolute inset-1 rounded-full ring-1 ring-black/10" style={{ background: c.hex }} />
                  {out && <span className="absolute left-1/2 top-1/2 h-px w-8 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-ink/60" aria-hidden />}
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* Size */}
        <fieldset ref={sizesRef} className="mt-7" aria-describedby={sizeError && !sel.variant ? 'size-error' : undefined}>
          <div className="flex items-baseline justify-between gap-4">
            <legend id="size-heading" className="text-sm text-ink-soft">Size</legend>
            <button type="button" onClick={() => setModal('discover')} className="inline-flex items-center gap-1.5 text-sm underline underline-offset-4 hover:no-underline" aria-haspopup="dialog"><Shirt className="size-4" strokeWidth={1.4} aria-hidden /> Discover your size</button>
          </div>
          <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-5 lg:grid-cols-4 xl:grid-cols-5" role="group" aria-label="Select size">
            {sel.colourVariants.map((v) => {
              const out = v.availability === 'out_of_stock';
              return (
                <button key={v.id} type="button" disabled={out} onClick={() => { sel.setSize(v.size); setSizeError(false); }} aria-pressed={sel.size === v.size} aria-label={`Size ${v.size}${out ? ', sold out' : v.availability === 'low_stock' ? ', only a few left' : ''}`} className={`relative h-12 border text-sm font-medium transition-colors ${sel.size === v.size ? 'border-ink bg-ink text-white' : 'border-line-strong hover:border-ink'} disabled:cursor-not-allowed disabled:border-line disabled:text-muted disabled:line-through`}>
                  {v.size}
                  {v.availability === 'low_stock' && sel.size !== v.size && <span className="absolute -top-1.5 right-1 bg-white px-1 text-[0.5625rem] font-semibold uppercase text-sale">Few left</span>}
                </button>
              );
            })}
          </div>
          {sizeError && !sel.variant && <p id="size-error" className="field-error" role="alert">Please select a size.</p>}
          <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
            {sizeGuide ? <button type="button" onClick={() => setModal('guide')} className="inline-flex items-center gap-1.5 underline underline-offset-4 hover:no-underline" aria-haspopup="dialog"><Ruler className="size-3.5" aria-hidden /> Size guide</button> : <a href="/size-guide" className="underline underline-offset-4">Size guide</a>}
            {p.modelInformation && <p className="text-right text-xs text-ink-soft sm:max-w-[60%]">{p.modelInformation}</p>}
          </div>
          {avail && <p className={`mt-3 text-sm ${avail.tone === 'out' ? 'text-error' : avail.tone === 'low' ? 'text-sale' : 'text-success'}`} aria-live="polite">{avail.text}</p>}
        </fieldset>

        {/* Purchase */}
        <div ref={buyRef} className="mt-7 space-y-2">
          <button type="button" className="btn w-full !min-h-14" onClick={() => add(false)} disabled={sel.soldOut} data-primary-cta>{ctaLabel}</button>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <button type="button" className="btn btn-outline" onClick={() => add(true)} disabled={sel.soldOut}>Buy now</button>
            <button type="button" className="btn btn-outline w-14 px-0" aria-pressed={saved} aria-label={saved ? 'Remove from wishlist' : 'Save to wishlist'} onClick={() => { const s = toggleWishlist(p.id); toast(s ? 'Saved to your wishlist' : 'Removed from your wishlist', 'success'); if (s) track('AddToWishlist', { items: [{ id: p.id, pricePaise: sel.price, quantity: 1 }] }); }}>
              <Heart className={`size-4 ${saved ? 'fill-wine stroke-wine' : ''}`} aria-hidden />
            </button>
          </div>
        </div>

        {/* Delivery */}
        <form className="mt-7" onSubmit={checkPin}>
          <label htmlFor="pin" className="flex items-center gap-2 text-sm text-ink-soft"><Truck className="size-4" aria-hidden /> Check delivery</label>
          <div className="mt-2 flex">
            <input id="pin" inputMode="numeric" autoComplete="postal-code" maxLength={6} placeholder="Enter PIN code" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} className="input" aria-describedby="pin-result" />
            <button type="submit" className="btn btn-outline -ml-px" disabled={pinState.busy}>{pinState.busy ? 'Checking' : 'Check'}</button>
          </div>
          <div id="pin-result" aria-live="polite" className="mt-2 text-sm">
            {pinState.error && <p className="text-error">{pinState.error}</p>}
            {pinState.result && (
              <ul className="space-y-1">
                <li className={pinState.result.serviceable ? 'text-success' : 'text-error'}>{pinState.result.message}</li>
                {pinState.result.serviceable && <li className="text-ink-soft">{pinState.result.codAvailable ? 'Cash on delivery available' : 'Cash on delivery not available for this PIN code'}</li>}
              </ul>
            )}
          </div>
        </form>
        <ul className="mt-4 grid grid-cols-3 gap-2 text-center text-[0.75rem] text-ink-soft">
          <li className="bg-canvas px-2 py-3">Free shipping above {inr(settings.freeShippingThresholdPaise)}</li>
          <li className="bg-canvas px-2 py-3">{settings.exchangeDays > 0 ? `Exchanges within ${settings.exchangeDays} days` : 'Secure checkout'}</li>
          <li className="bg-canvas px-2 py-3">{settings.codEnabled ? 'COD on eligible orders' : 'Secure online payment'}</li>
        </ul>

        {/* About */}
        <section className="mt-9" aria-labelledby="about-title">
          <h2 id="about-title" className="text-[1.0625rem] font-medium">About</h2>
          <p className="mt-2.5 text-sm leading-relaxed text-ink-soft">{p.description}</p>
        </section>

        {/* Accordions */}
        <div className="mt-6 border-t border-line">
          <Accordion title="Product details" defaultOpen>
            {p.specifications.length > 0 && (
              <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
                {p.specifications.map((sp) => <div key={sp.label} className="contents"><dt className="font-medium text-ink">{sp.label}</dt><dd>{sp.value}</dd></div>)}
              </dl>
            )}
            {(p.fabric || p.careInstructions) && (
              <div>
                <h3 className="font-medium text-ink">Fabric & care</h3>
                {p.fabric && <p className="mt-1">{p.fabric}</p>}
                {p.careInstructions && <p className="mt-1">{p.careInstructions}</p>}
              </div>
            )}
            {(p.fit || p.modelInformation) && (
              <div>
                <h3 className="font-medium text-ink">Size & fit</h3>
                {p.fit && <p className="mt-1">{p.fit}</p>}
                {p.modelInformation && <p className="mt-1">{p.modelInformation}</p>}
              </div>
            )}
            {sel.variant && <p className="text-xs text-muted">SKU {sel.variant.sku}</p>}
          </Accordion>
          <Accordion title="Shipping & returns">
            <p>{settings.freeShippingThresholdPaise > 0 ? `Free shipping on orders above ${inr(settings.freeShippingThresholdPaise)}; otherwise ${inr(settings.standardShippingPaise)}.` : `Shipping: ${inr(settings.standardShippingPaise)}.`}</p>
            <p>Orders are generally processed within {settings.processingTimeText}. Estimated delivery: metro cities {settings.metroDeliveryText}, other serviceable locations {settings.otherDeliveryText}. Delivery times are estimates.</p>
            {settings.exchangeDays > 0 && <p>Exchange requests within {settings.exchangeDays} days of delivery. Items must be unused, unworn and unwashed, with tags and packaging intact, and are subject to availability.</p>}
            {!settings.changeOfMindRefunds && <p>Change-of-mind returns are handled as exchanges. Damaged, defective or incorrect items: please contact us as soon as possible, preferably within 48 hours.</p>}
            {settings.changeOfMindRefunds && settings.returnDays > 0 && <p>Returns within {settings.returnDays} days of delivery; refunds are processed within {settings.refundProcessingDays}.</p>}
            <p><a href="/pages/shipping-and-returns-policy" className="link-inline text-ink">Read the Shipping &amp; Returns Policy</a></p>
          </Accordion>
          <Accordion title={`Reviews (${reviews.length})`} id="reviews" detailsRef={reviewsRef} aside={rating ? <span className="text-sm"><span className="font-medium text-ink">{rating.average.toFixed(1)}</span><span className="text-muted"> / 5</span></span> : null}>
            {reviews.length === 0 ? <p>No reviews yet. Reviews appear here once verified customers share them.</p> : (
              <ul className="space-y-5">
                {reviews.map((r) => (
                  <li key={r.id} className="border-b border-line pb-4 last:border-0">
                    <p aria-label={`Rated ${r.rating} out of 5`} className="text-ink">{'★'.repeat(r.rating)}<span className="text-line-strong">{'★'.repeat(5 - r.rating)}</span></p>
                    {r.title && <p className="mt-1 font-medium text-ink">{r.title}</p>}
                    <p className="mt-1">{r.body}</p>
                    <p className="mt-2 text-xs text-muted">{r.authorName}{r.verifiedPurchase ? ' · Verified buyer' : ''}</p>
                  </li>
                ))}
              </ul>
            )}
          </Accordion>
          <Accordion title="Ask a question" id="ask" detailsRef={askRef} dataAsk>
            <AskQuestion productId={p.id} variant={sel.variant} />
          </Accordion>
        </div>
      </div>

      {/* Sticky purchase action (phones/tablets) */}
      {showSticky && !sel.soldOut && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white px-4 py-3 lg:hidden" data-sticky-cta>
          <button type="button" className="btn w-full" onClick={() => (sel.variant ? add(false) : focusSizes())}>
            {sel.variant ? `Add to bag — ${inr(sel.variant.sellingPricePaise)}` : `Select a size — ${inr(sel.price)}`}
          </button>
        </div>
      )}

      {zoom !== null && sel.media[zoom] && <Zoom media={sel.media} index={zoom} onClose={() => setZoom(null)} onChange={setZoom} />}

      {modal === 'guide' && sizeGuide && (
        <Dialog title={`Size guide · ${sizeGuide.name}`} onClose={() => setModal(null)}>
          <SizeGuideTable guide={sizeGuide} />
          {p.fit && <p className="mt-3 text-xs text-ink-soft">{p.fit}</p>}
          <button type="button" className="mt-4 text-sm underline underline-offset-4" onClick={() => setModal('discover')}>Discover your size</button>
        </Dialog>
      )}
      <Suspense fallback={null}>
        {modal === 'compare' && <CompareColours product={p} selected={sel.colour} onSelect={sel.setColour} onClose={() => setModal(null)} />}
        {modal === 'discover' && <DiscoverSize product={p} guide={sizeGuide} onClose={() => setModal(null)} />}
      </Suspense>
    </div>
  );
}

function Accordion({ title, children, defaultOpen = false, id, detailsRef, aside, dataAsk }: { title: string; children: React.ReactNode; defaultOpen?: boolean; id?: string; detailsRef?: React.Ref<HTMLDetailsElement>; aside?: React.ReactNode; dataAsk?: boolean }) {
  return (
    <details ref={detailsRef} id={id} open={defaultOpen} className="group border-b border-line" {...(dataAsk ? { 'data-ask-question': '' } : {})}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-4 text-[0.9375rem] font-medium [&::-webkit-details-marker]:hidden">
        <span className="flex-1">{title}</span>
        {aside}
        <ChevronRight className="size-4 shrink-0 transition-transform group-open:rotate-90" strokeWidth={1.6} aria-hidden />
      </summary>
      <div className="space-y-3 pb-6 text-sm text-ink-soft">{children}</div>
    </details>
  );
}

function Zoom({ media, index, onClose, onChange }: { media: MediaItem[]; index: number; onClose: () => void; onChange: (i: number) => void }) {
  const [origin, setOrigin] = useState('50% 50%');
  const [zoomed, setZoomed] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const m = media[index] as MediaItem;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') onChange(Math.min(media.length - 1, index + 1));
      if (e.key === 'ArrowLeft') onChange(Math.max(0, index - 1));
    };
    document.addEventListener('keydown', onKey);
    ref.current?.querySelector<HTMLElement>('button')?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [index, media.length, onChange]);
  return (
    <ZoomShell innerRef={ref} onClose={onClose}>
      <button type="button" onClick={onClose} className="absolute right-4 top-4 z-10 grid size-11 place-items-center rounded-full bg-white shadow" aria-label="Close zoom"><X className="size-5" /></button>
      <div className="size-full overflow-hidden" onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setOrigin(`${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`); }} onClick={() => setZoomed((z) => !z)}>
        <img src={m.url} alt={m.alt} className={`mx-auto h-full object-contain transition-transform duration-300 ${zoomed ? 'scale-[2.2] cursor-zoom-out' : 'cursor-zoom-in'}`} style={{ transformOrigin: origin }} />
      </div>
      {media.length > 1 && (
        <div className="absolute bottom-6 left-1/2 flex -translate-x-1/2 gap-3">
          <button type="button" className="btn btn-outline btn-sm bg-white" onClick={() => onChange(Math.max(0, index - 1))} disabled={index === 0}>Previous</button>
          <span className="self-center text-sm">{index + 1} / {media.length}</span>
          <button type="button" className="btn btn-outline btn-sm bg-white" onClick={() => onChange(Math.min(media.length - 1, index + 1))} disabled={index === media.length - 1}>Next</button>
        </div>
      )}
    </ZoomShell>
  );
}

function ZoomShell({ innerRef, onClose, children }: { innerRef: React.RefObject<HTMLDivElement | null>; onClose: () => void; children: React.ReactNode }) {
  useDialog(innerRef, onClose);
  return <div ref={innerRef} className="fixed inset-0 z-[85] bg-white" role="dialog" aria-modal="true" aria-label="Image zoom">{children}</div>;
}
