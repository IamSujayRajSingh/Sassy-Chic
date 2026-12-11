import { ChevronDown, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { activeFilterCount, emptyFilters, filtersToParams, PRICE_BANDS, sizeRank, SORT_OPTIONS, type CatalogueFilters, type FacetCounts, type SortKey } from '@shared/catalogue';
import { useDialog } from '../ui/useDialog';

interface Option {
  value: string;
  label: string;
  count?: number;
  hex?: string;
}
interface Props {
  basePath: string;
  filters: CatalogueFilters;
  facets: FacetCounts;
  total: number;
  categories: { id: string; name: string }[];
  collections: { id: string; name: string; group: string }[];
  /** Hide the dimension the page is already scoped to (e.g. category on a category page). */
  hide?: ('category' | 'collection' | 'occasion')[];
}

type ListKey = 'category' | 'colour' | 'size' | 'collection' | 'occasion' | 'price';

/** Width of a pill's dropdown panel, in px (Tailwind `w-64`). */
const PANEL_WIDTH = 256;

/** Pill-style dropdown filters (client reference) that update the URL, so results are server-rendered and shareable. */
export default function FilterBar({ basePath, filters, facets, total, categories, collections, hide = [] }: Props) {
  const [open, setOpen] = useState<ListKey | 'all' | null>(null);
  const [draft, setDraft] = useState<CatalogueFilters>(filters);
  // Set while the browser loads the filtered page, so the drawer shows it is working instead of looking stuck.
  const [pending, setPending] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const pillRowRef = useRef<HTMLDivElement>(null);
  const pillRefs = useRef<Partial<Record<ListKey, HTMLButtonElement | null>>>({});
  const [panelPos, setPanelPos] = useState({ left: 0, top: 0 });
  useDialog(drawerRef, () => setOpen(null), open === 'all');

  // The pill row scrolls sideways, and a scrolling box clips whatever hangs below it, so a pill's dropdown is drawn
  // in the bar itself (outside that row), lined up under its pill and kept inside the bar.
  const placePanel = (k: ListKey) => {
    const pill = pillRefs.current[k]?.getBoundingClientRect();
    const bar = barRef.current?.getBoundingClientRect();
    if (!pill || !bar) return;
    setPanelPos({ left: Math.max(0, Math.min(pill.left - bar.left, bar.width - PANEL_WIDTH)), top: pill.bottom - bar.top + 8 });
  };

  useEffect(() => {
    if (!open || open === 'all') return;
    const k = open;
    const follow = () => placePanel(k);
    const row = pillRowRef.current;
    row?.addEventListener('scroll', follow, { passive: true });
    window.addEventListener('resize', follow);
    return () => {
      row?.removeEventListener('scroll', follow);
      window.removeEventListener('resize', follow);
    };
  }, [open]);

  useEffect(() => {
    if (open === 'all') drawerRef.current?.querySelector<HTMLElement>('[data-dialog-close]')?.focus();
  }, [open]);

  // Back/forward can restore this page from the browser cache with the drawer still open and "Updating…": reset it.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      setPending(false);
      setOpen(null);
    };
    window.addEventListener('pageshow', onShow);
    return () => window.removeEventListener('pageshow', onShow);
  }, []);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (open && open !== 'all' && barRef.current && !barRef.current.contains(e.target as Node)) setOpen(null);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(null);
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const navigate = (f: CatalogueFilters) => {
    const params = filtersToParams({ ...f, page: 1 });
    const qs = params.toString();
    setPending(true);
    window.location.href = `${basePath}${qs ? `?${qs}` : ''}`;
  };

  const options: Record<ListKey, Option[]> = {
    category: categories.map((c) => ({ value: c.id, label: c.name, count: facets.category[c.id] ?? 0 })).filter((o) => o.count),
    collection: collections.filter((c) => c.group === 'edit').map((c) => ({ value: c.id, label: c.name, count: facets.collection[c.id] ?? 0 })).filter((o) => o.count),
    occasion: collections.filter((c) => c.group === 'occasion').map((c) => ({ value: c.id, label: c.name, count: facets.occasion[c.id] ?? 0 })).filter((o) => o.count),
    colour: Object.entries(facets.colour).map(([k, v]) => ({ value: k, label: v.label, count: v.count, hex: v.hex })).sort((a, b) => a.label.localeCompare(b.label)),
    // Built from the sizes actually stocked in this result set (any size label, not a fixed list).
    size: Object.keys(facets.size).sort((a, b) => sizeRank(a) - sizeRank(b) || a.localeCompare(b, 'en', { numeric: true })).map((s) => ({ value: s, label: s, count: facets.size[s] })),
    price: PRICE_BANDS.map((b) => ({ value: b.value, label: b.label, count: facets.price[b.value] ?? 0 })).filter((o) => o.count > 0 || filters.price.includes(o.value)),
  };
  const labels: Record<ListKey, string> = { category: 'Category', colour: 'Colour', size: 'Size', collection: 'Collection', occasion: 'Occasion', price: 'Price' };
  const pills: ListKey[] = (['category', 'colour', 'size', 'collection', 'price'] as ListKey[]).filter((k) => !hide.includes(k as never) && options[k].length > 0);
  const allKeys: ListKey[] = (['category', 'occasion', 'collection', 'colour', 'size', 'price'] as ListKey[]).filter((k) => !hide.includes(k as never) && options[k].length > 0);

  const toggle = (f: CatalogueFilters, key: ListKey, value: string): CatalogueFilters => {
    const list = f[key] as string[];
    return { ...f, [key]: list.includes(value) ? list.filter((v) => v !== value) : [...list, value] } as CatalogueFilters;
  };

  const OptionList = ({ k, f, onToggle }: { k: ListKey; f: CatalogueFilters; onToggle: (v: string) => void }) => (
    <ul className={k === 'size' ? 'flex flex-wrap gap-2' : 'space-y-1'}>
      {options[k].map((o) => {
        const checked = (f[k] as string[]).includes(o.value);
        return k === 'size' ? (
          <li key={o.value}>
            <button type="button" aria-pressed={checked} onClick={() => onToggle(o.value)} className="chip min-w-11 justify-center">{o.label}</button>
          </li>
        ) : (
          <li key={o.value}>
            <label className="flex cursor-pointer items-center gap-3 py-1.5 text-sm">
              <input type="checkbox" checked={checked} onChange={() => onToggle(o.value)} className="size-4 accent-ink" />
              {o.hex && <span className="size-4 rounded-full ring-1 ring-black/15" style={{ background: o.hex }} aria-hidden />}
              <span className="flex-1">{o.label}</span>
              {o.count !== undefined && <span className="text-xs text-muted">{o.count}</span>}
            </label>
          </li>
        );
      })}
    </ul>
  );

  const count = activeFilterCount(filters);
  // Clear all keeps the search query and sort order. With filters applied it loads the unfiltered results; otherwise
  // it only unticks what was chosen in the drawer (reloading the same page would look like nothing happened).
  const clearAll = () => {
    if (count) navigate({ ...emptyFilters(), q: filters.q, sort: filters.sort });
    else setDraft({ ...emptyFilters(), q: draft.q, sort: draft.sort });
  };
  const nothingToClear = !count && !activeFilterCount(draft);
  const chips: { key: ListKey; value: string; label: string }[] = (Object.keys(options) as ListKey[]).flatMap((k) =>
    (filters[k] as string[]).map((v) => {
      const label = options[k].find((o) => o.value === v)?.label ?? v;
      return { key: k, value: v, label: k === 'size' ? `Size ${label}` : label };
    }),
  );

  return (
    <div ref={barRef} className="sticky top-[63px] lg:top-[71px] z-30 -mx-[var(--sc-gutter)] border-b border-line bg-white/95 px-[var(--sc-gutter)] py-3 backdrop-blur-[2px]">
      {/* Phones (revision 3, reference layout): compact item count + one "Filter & Sort" control. */}
      <div className="flex items-center justify-between gap-3 md:hidden">
        <span className="text-sm text-ink-soft" aria-live="polite">{total} {total === 1 ? 'item' : 'items'}</span>
        <button type="button" className="inline-flex items-center gap-2 text-sm font-medium" onClick={() => { setDraft(filters); setOpen('all'); }} aria-haspopup="dialog">
          Filter &amp; Sort{count ? ` (${count})` : ''} <SlidersHorizontal className="size-4" strokeWidth={1.5} aria-hidden />
        </button>
      </div>
      <div className="hidden items-center gap-3 md:flex">
        <div ref={pillRowRef} className="flex flex-1 items-center gap-2 overflow-x-auto [scrollbar-width:none]">
          {pills.map((k) => {
            const n = (filters[k] as string[]).length;
            return (
              <button
                key={k}
                ref={(el) => { pillRefs.current[k] = el; }}
                type="button"
                className="pill"
                aria-expanded={open === k}
                aria-haspopup="true"
                aria-controls={open === k ? `filter-panel-${k}` : undefined}
                data-active={n > 0}
                onClick={() => {
                  setDraft(filters);
                  if (open !== k) placePanel(k);
                  setOpen(open === k ? null : k);
                }}
              >
                {labels[k]}{n > 0 ? ` (${n})` : ''} <ChevronDown className="size-4" strokeWidth={1.5} aria-hidden />
              </button>
            );
          })}
          <button type="button" className="pill" onClick={() => { setDraft(filters); setOpen('all'); }} aria-haspopup="dialog">
            <span>All Filters</span>
            <SlidersHorizontal className="size-4" strokeWidth={1.5} aria-hidden />
          </button>
        </div>
        <span className="text-xs text-muted whitespace-nowrap" aria-live="polite">{total} {total === 1 ? 'item' : 'items'}</span>
        <span className="h-4 w-px bg-line" aria-hidden />
        <label className="flex items-center gap-2 text-xs text-muted">
          <span>Sort by</span>
          <select className="pill appearance-none pr-8 bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2216%22 height=%2216%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%2312151f%22 stroke-width=%221.5%22><path d=%22m6 9 6 6 6-6%22/></svg>')] bg-[length:16px] bg-[right_0.6rem_center] bg-no-repeat text-ink" value={filters.sort} aria-label="Sort products" onChange={(e) => navigate({ ...filters, sort: e.target.value as SortKey })}>
            {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
      </div>

      {open && open !== 'all' && (
        <div
          id={`filter-panel-${open}`}
          className="absolute z-40 hidden w-64 border border-line bg-white p-4 shadow-[0_16px_40px_-16px_rgba(18,21,31,0.25)] md:block"
          style={{ left: panelPos.left, top: panelPos.top }}
          role="dialog"
          aria-label={`${labels[open]} filter`}
        >
          <OptionList k={open} f={draft} onToggle={(v) => setDraft(toggle(draft, open, v))} />
          <div className="mt-4 flex gap-2">
            <button type="button" className="btn btn-outline btn-sm flex-1" onClick={() => navigate({ ...filters, [open]: [] } as CatalogueFilters)}>Clear</button>
            <button type="button" className="btn btn-sm flex-1" onClick={() => navigate(draft)}>Apply</button>
          </div>
        </div>
      )}

      {chips.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {chips.map((c) => (
            <button key={`${c.key}-${c.value}`} type="button" className="chip" onClick={() => navigate(toggle(filters, c.key, c.value))} aria-label={`Remove filter ${c.label}`}>
              {c.label} <X className="size-3.5" aria-hidden />
            </button>
          ))}
          {filters.availability && (
            <button type="button" className="chip" onClick={() => navigate({ ...filters, availability: '' })}>In stock only <X className="size-3.5" aria-hidden /></button>
          )}
          <a href={basePath} className="ml-1 text-xs underline underline-offset-4">Clear all</a>
        </div>
      )}

      {/* Rendered at the end of <body>: the bar's backdrop blur would otherwise make it the box this "fixed" drawer
          fills (squashing it to the bar's height), and its z-index would keep the drawer under the site header. */}
      {open === 'all' && createPortal(
        <div ref={drawerRef} className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label="All filters" aria-busy={pending}>
          <div className="absolute inset-0 bg-ink/40" onClick={() => setOpen(null)} />
          <div className="absolute inset-y-0 right-0 flex w-[92vw] max-w-md flex-col bg-white">
            <div className="flex h-16 items-center justify-between border-b border-line px-5">
              <h2 className="heading-caps"><span className="md:hidden">Filter &amp; sort</span><span className="hidden md:inline">All filters</span></h2>
              <button type="button" aria-label="Close filters" onClick={() => setOpen(null)} data-dialog-close className="p-1.5"><X className="size-5" strokeWidth={1.5} /></button>
            </div>
            <div className="flex-1 overflow-y-auto px-5">
              <fieldset className="border-b border-line py-4 md:hidden">
                <legend className="heading-caps mb-3">Sort by</legend>
                <div className="space-y-1">
                  {SORT_OPTIONS.map((o) => (
                    <label key={o.value} className="flex cursor-pointer items-center gap-3 py-1.5 text-sm">
                      <input type="radio" name="sort" className="size-4 accent-ink" checked={draft.sort === o.value} onChange={() => setDraft({ ...draft, sort: o.value })} />
                      {o.label}
                    </label>
                  ))}
                </div>
              </fieldset>
              {allKeys.map((k) => (
                <details key={k} open={(draft[k] as string[]).length > 0 || k === 'category' || k === 'size'} className="border-b border-line py-4 group">
                  <summary className="flex cursor-pointer list-none items-center justify-between heading-caps">
                    {labels[k]}
                    <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
                  </summary>
                  <div className="pt-3"><OptionList k={k} f={draft} onToggle={(v) => setDraft(toggle(draft, k, v))} /></div>
                </details>
              ))}
              <label className="flex items-center gap-3 py-4 text-sm">
                <input type="checkbox" className="size-4 accent-ink" checked={draft.availability === 'in_stock'} onChange={(e) => setDraft({ ...draft, availability: e.target.checked ? 'in_stock' : '' })} />
                In stock only
              </label>
            </div>
            <div className="flex gap-3 border-t border-line p-4">
              <button type="button" className="btn btn-outline flex-1" disabled={pending || nothingToClear} onClick={clearAll}>Clear all</button>
              <button type="button" className="btn flex-1" disabled={pending} onClick={() => navigate(draft)}>{pending ? 'Updating…' : 'Show results'}</button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
