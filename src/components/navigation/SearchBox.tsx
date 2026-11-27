import { useStore } from '@nanostores/react';
import { Clock, Search, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { $recentSearches, rememberSearch } from '../../stores/ui';
import { track } from '../../lib/analytics';

interface Suggestion {
  type: 'product' | 'category' | 'collection';
  label: string;
  href: string;
  image?: string;
  sku?: string;
}

interface Props {
  autoFocus?: boolean;
  variant?: 'inline' | 'panel';
  onClose?: () => void;
}

/** Accessible combobox search with live suggestions (products, SKUs, categories, collections) and recent searches. */
export default function SearchBox({ autoFocus = false, variant = 'inline', onClose }: Props) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Suggestion[]>([]);
  const [active, setActive] = useState(-1);
  const [loading, setLoading] = useState(false);
  const recent = useStore($recentSearches);
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setItems([]);
      return;
    }
    const ctrl = new AbortController();
    setLoading(true);
    const t = setTimeout(() => {
      fetch(`/api/suggest?q=${encodeURIComponent(term)}`, { signal: ctrl.signal })
        .then((r) => (r.ok ? r.json() : { suggestions: [] }))
        .then((d: { suggestions: Suggestion[] }) => {
          setItems(d.suggestions);
          setActive(-1);
        })
        .catch(() => undefined)
        .finally(() => setLoading(false));
    }, 180);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const showRecent = q.trim().length < 2 && recent.length > 0;
  const list: Suggestion[] = showRecent ? recent.map((r) => ({ type: 'collection', label: r, href: `/search?q=${encodeURIComponent(r)}` })) : items;

  const submit = (term: string) => {
    const t = term.trim();
    if (!t) return;
    rememberSearch(t);
    track('Search', { searchTerm: t });
    window.location.href = `/search?q=${encodeURIComponent(t)}`;
  };

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(a + 1, list.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, -1));
    } else if (e.key === 'Escape') {
      setOpen(false);
      onClose?.();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const chosen = list[active];
      if (chosen) {
        if (!showRecent) rememberSearch(q);
        window.location.href = chosen.href;
      } else submit(q);
    }
  };

  const expanded = open && (list.length > 0 || (q.trim().length >= 2 && !loading));

  return (
    <div ref={boxRef} className={variant === 'panel' ? 'relative w-full' : 'relative w-56 xl:w-64'}>
      <form role="search" action="/search" method="get" onSubmit={(e) => { e.preventDefault(); submit(q); }}>
        <label htmlFor={`${listId}-input`} className="sr-only">Search products</label>
        <div className={`flex items-center gap-2 border-b ${variant === 'panel' ? 'border-ink py-2' : 'border-line-strong focus-within:border-ink py-1.5'}`}>
          <Search aria-hidden className="size-4 shrink-0 text-ink-soft" strokeWidth={1.6} />
          <input
            ref={inputRef}
            id={`${listId}-input`}
            name="q"
            type="search"
            autoComplete="off"
            placeholder="Search styles, SKUs…"
            className="w-full bg-transparent text-[0.9375rem] outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:hidden"
            value={q}
            role="combobox"
            aria-expanded={expanded}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
            onChange={(e) => {
              setQ(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKey}
            maxLength={80}
          />
          {(q || onClose) && (
            <button type="button" aria-label={q ? 'Clear search' : 'Close search'} className="p-1 text-ink-soft hover:text-ink" onClick={() => (q ? setQ('') : onClose?.())}>
              <X className="size-4" strokeWidth={1.6} />
            </button>
          )}
        </div>
      </form>
      {expanded && (
        <div className={`absolute z-50 mt-2 w-full min-w-72 bg-white border border-line shadow-[0_12px_40px_-12px_rgba(18,21,31,0.18)] ${variant === 'panel' ? 'left-0' : 'right-0'}`}>
          {showRecent && <p className="px-4 pt-3 pb-1 eyebrow text-muted">Recent searches</p>}
          <ul id={listId} role="listbox" aria-label="Search suggestions" className="py-1 max-h-[60vh] overflow-auto">
            {list.map((s, i) => (
              <li key={`${s.href}-${i}`} id={`${listId}-${i}`} role="option" aria-selected={i === active}>
                <a href={s.href} onClick={() => !showRecent && rememberSearch(q)} className={`flex items-center gap-3 px-4 py-2 text-sm ${i === active ? 'bg-canvas' : 'hover:bg-canvas'}`}>
                  {showRecent ? <Clock className="size-4 text-muted" strokeWidth={1.5} aria-hidden /> : s.image ? <img src={s.image} alt="" width={32} height={42} className="h-[42px] w-8 object-cover bg-stone" loading="lazy" /> : null}
                  <span className="flex-1">
                    {s.label}
                    {s.sku && <span className="block text-xs text-muted">SKU {s.sku}</span>}
                  </span>
                  {!showRecent && s.type !== 'product' && <span className="text-[0.6875rem] uppercase tracking-wider text-muted">{s.type}</span>}
                </a>
              </li>
            ))}
            {!showRecent && list.length === 0 && <li className="px-4 py-3 text-sm text-muted" role="option" aria-selected={false}>No matches. Press Enter to search all styles.</li>}
          </ul>
          {!showRecent && q.trim().length >= 2 && (
            <button type="button" onClick={() => submit(q)} className="w-full border-t border-line px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-[0.12em] hover:bg-canvas">
              See all results for “{q.trim()}”
            </button>
          )}
        </div>
      )}
    </div>
  );
}
