import { useStore } from '@nanostores/react';
import { lazy, Suspense } from 'react';
import { $quickView, closeQuickView } from '../../stores/quickview';

const QuickViewDialog = lazy(() => import('./QuickViewDialog'));

/**
 * Quick View host (one per page). Tiny until a shopper opens Quick View — the dialog code is
 * downloaded on first use only.
 */
export default function QuickViewRoot({ offer }: { offer?: string }) {
  const req = useStore($quickView);
  if (!req) return null;
  return (
    <Suspense fallback={<div className="fixed inset-0 z-[75] grid place-items-center bg-ink/30" role="status" aria-label="Loading quick view"><span className="size-8 animate-spin rounded-full border-2 border-white border-t-transparent" /></div>}>
      <QuickViewDialog key={req.productId} productId={req.productId} offer={offer} onClose={closeQuickView} />
    </Suspense>
  );
}
