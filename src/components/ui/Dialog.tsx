import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { useDialog } from './useDialog';

/** Accessible modal used on the product page (size guide, compare colours, discover your size). */
export default function Dialog({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  useDialog(ref, onClose);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[data-dialog-close]')?.focus();
  }, []);
  return (
    <div className="fixed inset-0 z-[80] grid items-end sm:place-items-center sm:p-4">
      <div className="absolute inset-0 bg-ink/50" onClick={onClose} aria-hidden />
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={id} className={`sc-pop relative max-h-[88dvh] w-full overflow-y-auto bg-white p-5 sm:p-7 ${wide ? 'sm:max-w-4xl' : 'sm:max-w-lg'}`}>
        <div className="mb-5 flex items-start justify-between gap-4">
          <h2 id={id} className="heading-caps pt-2">{title}</h2>
          <button type="button" onClick={onClose} data-dialog-close className="grid size-10 shrink-0 place-items-center hover:bg-canvas" aria-label={`Close ${title.toLowerCase()}`}><X className="size-5" strokeWidth={1.6} aria-hidden /></button>
        </div>
        {children}
      </div>
    </div>
  );
}
