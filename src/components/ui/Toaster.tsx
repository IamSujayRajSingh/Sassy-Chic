import { useStore } from '@nanostores/react';
import { $toasts } from '../../stores/ui';

export default function Toaster() {
  const toasts = useStore($toasts);
  return (
    <div className="fixed bottom-4 left-1/2 z-[70] flex w-[min(92vw,420px)] -translate-x-1/2 flex-col gap-2" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`flex items-center justify-between gap-4 px-4 py-3 text-sm shadow-lg animate-[sc-fade-up_.2s_ease] ${t.tone === 'error' ? 'bg-error text-white' : 'bg-ink text-white'}`}>
          <span>{t.message}</span>
          {t.action && (
            <a href={t.action.href} className="shrink-0 text-xs font-semibold uppercase tracking-[0.14em] underline underline-offset-4">
              {t.action.label}
            </a>
          )}
        </div>
      ))}
    </div>
  );
}
