import { Menu, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface Link {
  label: string;
  href: string;
}
interface Props {
  links: { primary: Link[]; categories: Link[]; occasions: Link[]; more: Link[] };
}

/** Mobile navigation drawer with focus trap, Escape to close and scroll lock. */
export default function MobileMenu({ links }: Props) {
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const first = panel.current?.querySelector<HTMLElement>('a,button');
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
      if (e.key === 'Tab' && panel.current) {
        const f = [...panel.current.querySelectorAll<HTMLElement>('a,button')];
        const a = f[0];
        const z = f[f.length - 1];
        if (e.shiftKey && document.activeElement === a) {
          e.preventDefault();
          z?.focus();
        } else if (!e.shiftKey && document.activeElement === z) {
          e.preventDefault();
          a?.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
      trigger.current?.focus();
    };
  }, [open]);

  const Group = ({ title, items }: { title: string; items: Link[] }) =>
    items.length ? (
      <div className="py-5 border-b border-line">
        <p className="eyebrow text-muted mb-3">{title}</p>
        <ul className="space-y-3">
          {items.map((l) => (
            <li key={l.href}>
              <a href={l.href} className="text-[1.0625rem]">{l.label}</a>
            </li>
          ))}
        </ul>
      </div>
    ) : null;

  return (
    <>
      <button ref={trigger} type="button" className="p-1.5 -ml-1.5" aria-label="Open menu" aria-expanded={open} aria-controls="mobile-menu" onClick={() => setOpen(true)}>
        <Menu className="size-[1.35rem]" strokeWidth={1.5} />
      </button>
      {/* Rendered at the end of <body>: the header's backdrop blur would otherwise make it the box this "fixed" drawer fills. */}
      {open && createPortal(
        <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label="Menu" id="mobile-menu">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setOpen(false)} />
          <div ref={panel} className="absolute inset-y-0 left-0 w-[86vw] max-w-sm bg-white overflow-y-auto animate-[sc-fade-up_.25s_ease]">
            <div className="flex items-center justify-between px-5 h-16 border-b border-line">
              <span className="eyebrow">Menu</span>
              <button type="button" aria-label="Close menu" className="p-1.5" onClick={() => setOpen(false)}>
                <X className="size-5" strokeWidth={1.5} />
              </button>
            </div>
            <nav className="px-5" aria-label="Mobile">
              {/* Same size as the category and occasion links below (client feedback: the larger type looked out of step). */}
              <ul className="py-5 border-b border-line space-y-3">
                {links.primary.map((l) => (
                  <li key={l.href}>
                    <a href={l.href} className="text-[1.0625rem]">{l.label}</a>
                  </li>
                ))}
              </ul>
              <Group title="Shop by category" items={links.categories} />
              <Group title="Shop by occasion" items={links.occasions} />
              <Group title="More" items={links.more} />
              <div className="py-5 flex gap-6 text-sm">
                <a href="/account" className="link-inline">My account</a>
                <a href="/wishlist" className="link-inline">Wishlist</a>
              </div>
            </nav>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
