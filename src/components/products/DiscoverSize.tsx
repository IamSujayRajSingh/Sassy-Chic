import type { PublicProduct, SizeGuide } from '@shared/types';
import FitFinder from '../fit/FitFinder';
import Dialog from '../ui/Dialog';

/**
 * Discover your size (revision 3) — the Find Your Fit size finder, scoped to THIS product's size chart.
 * Suggestions come strictly from that chart; when no chart is linked, the measuring guide is offered instead.
 */
export default function DiscoverSize({ product, guide, onClose }: { product: PublicProduct; guide: SizeGuide | null; onClose: () => void }) {
  const sizes = new Set(product.sizes);
  // Only sizes this product is actually made in.
  const scoped = guide ? { ...guide, rows: guide.rows.filter((r) => sizes.has(r.size.toUpperCase())) } : null;
  return (
    <Dialog title="Discover your size" onClose={onClose}>
      {(product.fit || product.modelInformation) && (
        <div className="mb-5 space-y-1 bg-canvas p-4 text-sm">
          {product.fit && <p>{product.fit}</p>}
          {product.modelInformation && <p className="text-ink-soft">{product.modelInformation}</p>}
        </div>
      )}
      {scoped && scoped.rows.length ? (
        <FitFinder guides={[scoped]} />
      ) : (
        <p className="text-sm text-ink-soft">A size chart isn’t linked to this product yet. Follow our <a className="link-inline" href="/find-your-fit">measuring guide</a> or <a className="link-inline" href="/contact">ask us</a> and we’ll help you choose.</p>
      )}
      <p className="mt-5 text-xs text-muted">Prefer to measure yourself step by step? <a className="link-inline" href="/find-your-fit">Find your fit</a></p>
    </Dialog>
  );
}
