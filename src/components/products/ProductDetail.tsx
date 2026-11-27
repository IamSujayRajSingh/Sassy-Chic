import { useStore } from '@nanostores/react';
import { Check, ChevronLeft, ChevronRight, Heart, Ruler, Truck, X, ZoomIn } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { discountPercent, formatINR } from '@shared/money';
import { sizeRank } from '@shared/catalogue';
import type { MediaItem, PublicProduct, PublicSettings, Serviceability, SizeGuide } from '@shared/types';
import { addToCart } from '../../stores/cart';
import { $wishlist, toggleWishlist } from '../../stores/wishlist';
import { rememberProduct, toast } from '../../stores/ui';
import { getApi, ApiError } from '../../lib/api/client';
import { track } from '../../lib/analytics';

interface Props {
  product: PublicProduct;
  sizeGuide: SizeGuide | null;
  settings: Pick<PublicSettings, 'promoMessage' | 'freeShippingThresholdPaise' | 'exchangeDays' | 'codEnabled'>;
  categoryName: string;
  initialVariantId?: string;
  children?: ReactNode;
}

export default function ProductDetail({ product: p, sizeGuide, settings, categoryName, initialVariantId, children }: Props) {
  const initial = p.variants.find((v) => v.id === initialVariantId);
  const [colour, setColour] = useState(initial?.colour ?? p.colours.find((c) => p.variants.some((v) => v.colour === c.name && v.availability !== 'out_of_stock'))?.name ?? p.colours[0]?.name ?? '');
  const [size, setSize] = useState<string | null>(initial?.size ?? null);
  const [sizeError, setSizeError] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [zoom, setZoom] = useState<number | null>(null);
  const [active, setActive] = useState(0);
  const [pin, setPin] = useState('');
  const [pinState, setPinState] = useState<{ busy: boolean; result?: Serviceability; error?: string }>({ busy: false });
  const wishlist = useStore($wishlist);
  const [mounted, setMounted] = useState(false);
  const saved = mounted && wishlist.includes(p.id);
  const trackRef = useRef<HTMLDivElement>(null);
  const buyRef = useRef<HTMLDivElement>(null);
  const [showSticky, setShowSticky] = useState(false);

  const colourVariants = useMemo(() => p.variants.filter((v) => v.colour === colour).sort((a, b) => sizeRank(a.size) - sizeRank(b.size)), [p.variants, colour]);
  const variant = colourVariants.find((v) => v.size === size) ?? null;
  const price = variant?.sellingPricePaise ?? colourVariants[0]?.sellingPricePaise ?? p.sellingPricePaise;
  const mrp = variant?.mrpPaise ?? colourVariants[0]?.mrpPaise ?? p.mrpPaise;
  const off = discountPercent(price, mrp);

  // Variant-specific photography first, then images tagged for this colour, then general product images.
  const media: MediaItem[] = useMemo(() => {
    const vMedia = colourVariants.flatMap((v) => v.media);
    const tagged = p.media.filter((m) => m.colour === colour);
    const general = p.media.filter((m) => !m.colour);
    const list = [...vMedia, ...tagged, ...general];
    return list.filter((m, i) => list.findIndex((x) => x.url === m.url) === i);
  }, [colourVariants, p.media, colour]);

  useEffect(() => {
    setMounted(true);
    rememberProduct(p.id);
    track('ViewContent', { items: [{ id: p.id, pricePaise: p.sellingPricePaise, quantity: 1 }] });
  }, [p.id, p.sellingPricePaise]);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (variant) url.searchParams.set('variant', variant.id);
    else url.searchParams.delete('variant');
    window.history.replaceState(null, '', url);
  }, [variant]);

  useEffect(() => {
    const el = buyRef.current;
    if (!el || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(([e]) => setShowSticky(!e?.isIntersecting && (e?.boundingClientRect.top ?? 0) < 0), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const scrollTo = (i: number) => {
    setActive(i);
    const el = trackRef.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' });
  };

  const add = (buyNow: boolean) => {
    if (!variant) {
      setSizeError(true);
      document.getElementById('size-heading')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (variant.availability === 'out_of_stock') return;
    addToCart({ productId: p.id, variantId: variant.id, slug: p.slug, name: p.name, image: (variant.media[0] ?? media[0])?.url ?? '', colour: variant.colour, size: variant.size, pricePaise: variant.sellingPricePaise, mrpPaise: variant.mrpPaise });
    track('AddToCart', { items: [{ id: p.id, variantId: variant.id, pricePaise: variant.sellingPricePaise, quantity: 1 }] });
    if (buyNow) window.location.href = '/checkout';
    else toast(`Added to your bag — ${variant.colour}, ${variant.size}`, 'success', { label: 'View bag', href: '/cart' });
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

  const soldOut = colourVariants.every((v) => v.availability === 'out_of_stock');

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1.45fr)_minmax(340px,1fr)] lg:gap-14">
      {/* Gallery */}
      <div className="lg:sticky lg:top-24 lg:self-start">
        <div className="lg:grid lg:grid-cols-[76px_1fr] lg:gap-3">
          <ul className="hidden lg:flex flex-col gap-3" aria-label="Product images">
            {media.map((m, i) => (
              <li key={m.url}>
                <button type="button" onClick={() => scrollTo(i)} aria-label={`Show image ${i + 1}: ${m.alt}`} aria-current={i === active} className={`block aspect-[3/4] w-full overflow-hidden bg-stone ring-offset-2 ${i === active ? 'ring-1 ring-ink' : 'opacity-70 hover:opacity-100'}`}>
                  <img src={m.url} alt="" width={76} height={101} className="size-full object-cover" loading="lazy" />
                </button>
              </li>
            ))}
          </ul>
          <div className="relative -mx-[var(--sc-gutter)] sm:mx-0">
            <div ref={trackRef} className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" onScroll={(e) => setActive(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))} aria-roledescription="carousel" aria-label={`${p.name} images`}>
              {media.map((m, i) => (
                <button key={m.url} type="button" onClick={() => setZoom(i)} className="relative w-full shrink-0 snap-center aspect-[3/4] bg-stone cursor-zoom-in" aria-label={`Zoom image ${i + 1} of ${media.length}`}>
                  <img src={m.url} alt={m.alt} width={m.width ?? 900} height={m.height ?? 1200} className="absolute inset-0 size-full object-cover" loading={i === 0 ? 'eager' : 'lazy'} fetchPriority={i === 0 ? 'high' : 'auto'} />
                </button>
              ))}
            </div>
            <span className="pointer-events-none absolute right-3 top-3 hidden sm:grid size-9 place-items-center rounded-full bg-white/85"><ZoomIn className="size-4" aria-hidden /></span>
            {p.labels.includes('bestseller') && <span className="badge absolute left-3 top-3">Bestseller</span>}
            {media.length > 1 && (
              <>
                <button type="button" className="absolute left-3 top-1/2 hidden -translate-y-1/2 sm:grid size-10 place-items-center rounded-full bg-white/85" onClick={() => scrollTo(Math.max(0, active - 1))} aria-label="Previous image"><ChevronLeft className="size-5" /></button>
                <button type="button" className="absolute right-3 top-1/2 hidden -translate-y-1/2 sm:grid size-10 place-items-center rounded-full bg-white/85" onClick={() => scrollTo(Math.min(media.length - 1, active + 1))} aria-label="Next image"><ChevronRight className="size-5" /></button>
                <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5 lg:hidden" aria-hidden>
                  {media.map((m, i) => <span key={m.url} className={`h-1 rounded-full transition-all ${i === active ? 'w-5 bg-ink' : 'w-1.5 bg-ink/30'}`} />)}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Info */}
      <div>
        <p className="eyebrow text-muted">Sassy Chic · {categoryName}</p>
        <h1 className="mt-2 text-[clamp(1.6rem,1.3rem+1vw,2.2rem)] font-medium leading-tight tracking-[-0.01em]">{p.name}</h1>
        <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-2xl font-semibold"><span className="sr-only">Price </span>{formatINR(price)}</span>
          {off > 0 && <s className="text-muted"><span className="sr-only">MRP </span>{formatINR(mrp)}</s>}
          {off > 0 && <span className="text-sale font-semibold">{off}% off</span>}
        </div>
        <p className="mt-1 text-xs text-muted">MRP inclusive of all taxes</p>
        {p.rating && p.rating.count > 0 && <a href="#reviews" className="mt-2 inline-block text-sm underline underline-offset-4">★ {p.rating.average.toFixed(1)} · {p.rating.count} verified reviews</a>}
        {settings.promoMessage && <p className="mt-5 border border-brass/40 bg-brass/10 px-4 py-3 text-sm">{settings.promoMessage}</p>}

        {/* Colour */}
        <fieldset className="mt-7">
          <legend className="heading-caps">Colour <span className="ml-1 font-normal normal-case tracking-normal text-ink-soft">{colour}</span></legend>
          <div className="mt-3 flex flex-wrap gap-3">
            {p.colours.map((c) => {
              const out = p.variants.filter((v) => v.colour === c.name).every((v) => v.availability === 'out_of_stock');
              return (
                <button key={c.name} type="button" onClick={() => { setColour(c.name); setSize(null); setActive(0); trackRef.current?.scrollTo({ left: 0 }); }} aria-pressed={colour === c.name} aria-label={`${c.name}${out ? ', sold out' : ''}`} title={c.name} className={`relative size-10 rounded-full ring-offset-2 ${colour === c.name ? 'ring-1 ring-ink' : 'ring-1 ring-transparent hover:ring-line-strong'}`}>
                  <span className="absolute inset-1 rounded-full ring-1 ring-black/10" style={{ background: c.hex }} />
                  {out && <span className="absolute left-1/2 top-1/2 h-px w-8 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-ink/60" aria-hidden />}
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* Size */}
        <fieldset className="mt-7" aria-describedby={sizeError ? 'size-error' : undefined}>
          <div className="flex items-center justify-between">
            <legend id="size-heading" className="heading-caps">Select size</legend>
            {sizeGuide && <button type="button" onClick={() => setGuideOpen(true)} className="inline-flex items-center gap-1.5 text-xs underline underline-offset-4"><Ruler className="size-3.5" aria-hidden /> Size guide</button>}
          </div>
          <div className="mt-3 grid grid-cols-5 gap-2">
            {colourVariants.map((v) => {
              const out = v.availability === 'out_of_stock';
              return (
                <button key={v.id} type="button" disabled={out} onClick={() => { setSize(v.size); setSizeError(false); }} aria-pressed={size === v.size} aria-label={`Size ${v.size}${out ? ', sold out' : v.availability === 'low_stock' ? ', only a few left' : ''}`} className={`relative h-12 border text-sm font-medium transition-colors ${size === v.size ? 'border-ink bg-ink text-white' : 'border-line-strong hover:border-ink'} disabled:cursor-not-allowed disabled:border-line disabled:text-muted disabled:line-through`}>
                  {v.size}
                  {v.availability === 'low_stock' && size !== v.size && <span className="absolute -top-1.5 right-1 bg-white px-1 text-[0.5625rem] font-semibold uppercase text-sale">Few left</span>}
                </button>
              );
            })}
          </div>
          {sizeError && <p id="size-error" className="field-error" role="alert">Please select a size.</p>}
          {variant?.availability === 'low_stock' && <p className="mt-2 text-xs text-sale">Only a few left in {variant.size}.</p>}
          {p.fit && <p className="mt-3 text-xs text-ink-soft">{p.fit}</p>}
          {p.modelInformation && <p className="mt-1 text-xs text-muted">{p.modelInformation}</p>}
        </fieldset>

        {/* Purchase */}
        <div ref={buyRef} className="mt-7 grid grid-cols-[1fr_1fr_auto] gap-2">
          <button type="button" className="btn btn-outline" onClick={() => add(false)} disabled={soldOut}>{soldOut ? 'Sold out' : 'Add to bag'}</button>
          <button type="button" className="btn" onClick={() => add(true)} disabled={soldOut}>Buy now</button>
          <button type="button" className="btn btn-outline w-12 px-0" aria-pressed={saved} aria-label={saved ? 'Remove from wishlist' : 'Save to wishlist'} onClick={() => { const s = toggleWishlist(p.id); toast(s ? 'Saved to your wishlist' : 'Removed from your wishlist', 'success'); if (s) track('AddToWishlist', { items: [{ id: p.id, pricePaise: price, quantity: 1 }] }); }}>
            <Heart className={`size-4 ${saved ? 'fill-wine stroke-wine' : ''}`} aria-hidden />
          </button>
        </div>

        {/* Delivery */}
        <form className="mt-8" onSubmit={checkPin}>
          <label htmlFor="pin" className="heading-caps flex items-center gap-2"><Truck className="size-4" aria-hidden /> Check delivery</label>
          <div className="mt-3 flex">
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
        <ul className="mt-5 grid grid-cols-3 gap-2 text-center text-[0.75rem] text-ink-soft">
          <li className="bg-canvas px-2 py-3">Free shipping above {formatINR(settings.freeShippingThresholdPaise)}</li>
          <li className="bg-canvas px-2 py-3">{settings.exchangeDays}-day exchange</li>
          <li className="bg-canvas px-2 py-3">{settings.codEnabled ? 'COD on eligible orders' : 'Secure online payment'}</li>
        </ul>

        <div className="mt-8">{children}</div>
      </div>

      {/* Sticky mobile purchase bar */}
      {showSticky && !soldOut && (
        <div className="fixed inset-x-0 bottom-0 z-40 flex items-center gap-3 border-t border-line bg-white px-4 py-3 lg:hidden">
          <div className="flex-1 text-sm">
            <p className="font-semibold">{formatINR(price)}</p>
            <p className="text-xs text-muted">{size ? `${colour} · ${size}` : 'Select a size'}</p>
          </div>
          <button type="button" className="btn" onClick={() => add(false)}>Add to bag</button>
        </div>
      )}

      {/* Zoom lightbox */}
      {zoom !== null && media[zoom] && <Zoom media={media} index={zoom} onClose={() => setZoom(null)} onChange={setZoom} />}

      {/* Size guide */}
      {guideOpen && sizeGuide && (
        <div className="fixed inset-0 z-[70] grid place-items-center p-4" role="dialog" aria-modal="true" aria-labelledby="guide-title">
          <div className="absolute inset-0 bg-ink/50" onClick={() => setGuideOpen(false)} />
          <div className="relative w-full max-w-lg bg-white p-6">
            <div className="flex items-center justify-between">
              <h2 id="guide-title" className="heading-caps">Size guide · {sizeGuide.name}</h2>
              <button type="button" autoFocus onClick={() => setGuideOpen(false)} aria-label="Close size guide"><X className="size-5" /></button>
            </div>
            <table className="mt-5 w-full text-sm">
              <caption className="sr-only">Measurements in {sizeGuide.unit === 'in' ? 'inches' : 'centimetres'}</caption>
              <thead><tr className="border-b border-line text-left"><th className="py-2">Size</th>{sizeGuide.columns.map((c) => <th key={c} className="py-2">{c} ({sizeGuide.unit})</th>)}</tr></thead>
              <tbody>{sizeGuide.rows.map((r) => <tr key={r.size} className="border-b border-line"><td className="py-2 font-semibold">{r.size}</td>{r.values.map((v, i) => <td key={i} className="py-2">{v}</td>)}</tr>)}</tbody>
            </table>
            {sizeGuide.notes && <p className="mt-4 text-xs text-muted">{sizeGuide.notes}</p>}
            {p.fit && <p className="mt-2 flex gap-2 text-xs text-ink-soft"><Check className="size-3.5 shrink-0" aria-hidden />{p.fit}</p>}
          </div>
        </div>
      )}
    </div>
  );
}

function Zoom({ media, index, onClose, onChange }: { media: MediaItem[]; index: number; onClose: () => void; onChange: (i: number) => void }) {
  const [origin, setOrigin] = useState('50% 50%');
  const [zoomed, setZoomed] = useState(false);
  const m = media[index] as MediaItem;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') onChange(Math.min(media.length - 1, index + 1));
      if (e.key === 'ArrowLeft') onChange(Math.max(0, index - 1));
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [index, media.length, onChange, onClose]);
  return (
    <div className="fixed inset-0 z-[80] bg-white" role="dialog" aria-modal="true" aria-label="Image zoom">
      <button type="button" autoFocus onClick={onClose} className="absolute right-4 top-4 z-10 grid size-11 place-items-center rounded-full bg-white shadow" aria-label="Close zoom"><X className="size-5" /></button>
      <div className="size-full overflow-hidden" onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setOrigin(`${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`); }} onClick={() => setZoomed((z) => !z)}>
        <img src={m.url} alt={m.alt} className={`mx-auto h-full object-contain transition-transform duration-300 ${zoomed ? 'scale-[2.2] cursor-zoom-out' : 'cursor-zoom-in'}`} style={{ transformOrigin: origin }} />
      </div>
      {media.length > 1 && (
        <div className="absolute bottom-6 left-1/2 flex -translate-x-1/2 gap-3">
          <button type="button" className="btn btn-outline btn-sm" onClick={() => onChange(Math.max(0, index - 1))} disabled={index === 0}>Previous</button>
          <span className="self-center text-sm">{index + 1} / {media.length}</span>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => onChange(Math.min(media.length - 1, index + 1))} disabled={index === media.length - 1}>Next</button>
        </div>
      )}
    </div>
  );
}
