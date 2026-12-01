import { useEffect, useRef, type RefObject } from 'react';

/** Open dialogs, innermost last — only the top one reacts to Escape / Tab. */
const stack: symbol[] = [];

/**
 * Modal behaviour for dialogs and drawers: Escape closes, Tab stays inside, the page behind does not
 * scroll (its position is kept), and floating widgets hide while it is open (`body[data-dialog-open]`).
 */
export function useDialog(ref: RefObject<HTMLElement | null>, onClose: () => void, active = true) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!active) return;
    const id = Symbol('dialog');
    stack.push(id);
    const el = ref.current;
    const prevOverflow = document.documentElement.style.overflow;
    const savedY = window.scrollY;
    document.documentElement.style.overflow = 'hidden';
    document.body.dataset.dialogOpen = '';
    const focusables = () => [...(el?.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])') ?? [])].filter((x) => x.offsetParent !== null);
    const onKey = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== id) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        close.current();
      } else if (e.key === 'Tab') {
        const list = focusables();
        if (!list.length) return;
        const first = list[0] as HTMLElement;
        const last = list[list.length - 1] as HTMLElement;
        if (!el?.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
        else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      stack.splice(stack.indexOf(id), 1);
      document.documentElement.style.overflow = stack.length ? 'hidden' : prevOverflow;
      if (!stack.length) {
        delete document.body.dataset.dialogOpen;
        // Keep the shopper's place on the page even if something scrolled it while the dialog was open.
        if (Math.abs(window.scrollY - savedY) > 1) window.scrollTo({ top: savedY, behavior: 'instant' });
      }
    };
  }, [ref, active]);
}
