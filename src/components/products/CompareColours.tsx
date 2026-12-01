import { Check } from 'lucide-react';
import { formatINR } from '@shared/money';
import { colourOptions } from '@shared/merchandising';
import type { PublicProduct } from '@shared/types';
import Dialog from '../ui/Dialog';

/**
 * Compare colours (revision 3). Shows each colour's own uploaded photograph side by side — photographs
 * are never recoloured. Colours without their own photography are listed by name only.
 */
export default function CompareColours({ product, selected, onSelect, onClose }: { product: PublicProduct; selected: string; onSelect: (colour: string) => void; onClose: () => void }) {
  const options = colourOptions(product);
  const withPhotos = options.filter((o) => o.image);
  const without = options.filter((o) => !o.image);
  return (
    <Dialog title="Compare colours" onClose={onClose} wide>
      <ul className="-mx-5 flex snap-x gap-3 overflow-x-auto px-5 pb-2 sm:mx-0 sm:grid sm:grid-cols-[repeat(auto-fill,minmax(170px,1fr))] sm:overflow-visible sm:px-0" aria-label="Colours">
        {withPhotos.map((o) => (
          <li key={o.name} className="w-[62vw] shrink-0 snap-start sm:w-auto">
            <div className="relative aspect-[3/4] bg-stone">
              {o.image && <img src={o.image.url} alt={o.image.alt || `${product.name} in ${o.name}`} loading="lazy" className="absolute inset-0 size-full object-cover" />}
              {!o.available && <span className="badge absolute left-2 top-2 !bg-ink !text-white">Sold out</span>}
            </div>
            <div className="mt-3 flex items-center gap-2">
              <span className="size-4 rounded-full ring-1 ring-black/15" style={{ background: o.hex }} aria-hidden />
              <span className="text-sm font-medium">{o.name}</span>
            </div>
            <p className={`mt-1 text-xs ${o.available ? (o.lowStock ? 'text-sale' : 'text-success') : 'text-error'}`}>{o.available ? (o.lowStock ? 'Some sizes almost gone' : 'Available') : 'Sold out'}{o.fromPricePaise ? ` · ${formatINR(o.fromPricePaise)}` : ''}</p>
            <button type="button" className={`btn btn-sm mt-3 w-full ${selected === o.name ? '' : 'btn-outline'}`} aria-pressed={selected === o.name} onClick={() => { onSelect(o.name); onClose(); }}>
              {selected === o.name ? <><Check className="size-3.5" aria-hidden /> Selected</> : 'Select colour'}
            </button>
          </li>
        ))}
      </ul>
      {without.length > 0 && <p className="mt-4 text-xs text-muted">Also available in {without.map((o) => o.name).join(', ')} — photographs coming soon.</p>}
    </Dialog>
  );
}
