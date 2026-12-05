import { MoreHorizontal } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

export const MORE_LINKS = [
  { label: 'Blogs', href: '/blogs' },
  { label: 'Find Your Fit', href: '/find-your-fit' },
  { label: 'About Us', href: '/pages/about-us' },
  { label: 'Careers', href: '/careers' },
  { label: 'My Account', href: '/account' },
  { label: 'The Lookbook', href: '/lookbook' },
  { label: 'Size Guide', href: '/size-guide' },
  { label: 'Track Order', href: '/track-order' },
  { label: 'Contact Us', href: '/contact' },
  { label: 'FAQs', href: '/contact#frequently-asked-questions' },
];

/** Supplementary navigation behind a three-dot button (desktop). On smaller screens these links live in the menu drawer. */
export default function MoreMenu() {
  const [open, setOpen] = useState(false);
  const id = useId();
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const items = () => [...(wrap.current?.querySelectorAll<HTMLAnchorElement>('[role="menuitem"]') ?? [])];
    items()[0]?.focus();
    const onDoc = (e: MouseEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => {
      const list = items();
      const i = list.indexOf(document.activeElement as HTMLAnchorElement);
      if (e.key === 'Escape') {
        setOpen(false);
        button.current?.focus();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        list[(i + 1) % list.length]?.focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        list[(i - 1 + list.length) % list.length]?.focus();
      } else if (e.key === 'Home') {
        e.preventDefault();
        list[0]?.focus();
      } else if (e.key === 'End') {
        e.preventDefault();
        list[list.length - 1]?.focus();
      } else if (e.key === 'Tab') setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={wrap} className="relative hidden lg:block">
      <button ref={button} type="button" className="p-1.5" aria-label="More" aria-haspopup="menu" aria-expanded={open} aria-controls={`${id}-menu`} onClick={() => setOpen((v) => !v)} onKeyDown={(e) => e.key === 'ArrowDown' && setOpen(true)}>
        <MoreHorizontal className="size-[1.2rem]" strokeWidth={1.5} />
      </button>
      {open && (
        <ul id={`${id}-menu`} role="menu" aria-label="More" className="absolute right-0 top-full z-50 mt-3 w-56 border border-line bg-white py-2 shadow-[0_16px_40px_-16px_rgba(18,21,31,0.25)]">
          {MORE_LINKS.map((l) => (
            <li key={l.href} role="none">
              <a role="menuitem" href={l.href} onClick={() => setOpen(false)} className="block px-4 py-2 text-[0.875rem] text-ink-soft outline-none hover:bg-canvas hover:text-ink focus:bg-canvas focus:text-ink">{l.label}</a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
