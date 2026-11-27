import { useStore } from '@nanostores/react';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatINR } from '@shared/money';
import { $cart, $couponCode, removeFromCart, setQuantity } from '../../stores/cart';
import { track } from '../../lib/analytics';
import { useQuote } from './useQuote';
import Summary from './Summary';

export default function CartView() {
  const items = useStore($cart);
  const coupon = useStore($couponCode);
  const [mounted, setMounted] = useState(false);
  const [code, setCode] = useState('');
  const { quote, error, loading } = useQuote({ items, couponCode: coupon });
  useEffect(() => setMounted(true), []);

  if (!mounted) return <div className="h-64 skeleton" aria-busy="true" />;

  if (!items.length) {
    return (
      <div className="py-20 text-center">
        <h2 className="display-lg">Your bag is empty</h2>
        <p className="mt-3 text-ink-soft">Find something that makes the entrance.</p>
        <div className="mt-8 flex justify-center gap-6">
          <a href="/collections/the-new" className="link-underline">Shop the new</a>
          <a href="/wishlist" className="link-underline">View wishlist</a>
        </div>
      </div>
    );
  }

  const hasProblem = !!quote?.lines.some((l) => l.problem);
  const remaining = quote?.freeShippingRemainingPaise ?? 0;
  const threshold = quote ? quote.subtotalPaise - quote.couponDiscountPaise + remaining : 0;
  const progress = threshold ? Math.min(100, ((threshold - remaining) / threshold) * 100) : 100;

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_400px] lg:items-start">
      <div>
        {quote && (
          <div className="mb-6 bg-canvas p-4" aria-live="polite">
            <p className="text-sm">{remaining > 0 ? <>Add <strong>{formatINR(remaining)}</strong> more for free shipping.</> : <strong>You’ve unlocked free shipping.</strong>}</p>
            <div className="mt-2 h-1 bg-line" aria-hidden><div className="h-1 bg-ink transition-all" style={{ width: `${progress}%` }} /></div>
          </div>
        )}
        <ul className="divide-y divide-line border-y border-line">
          {items.map((item) => {
            const line = quote?.lines.find((l) => l.variantId === item.variantId);
            return (
              <li key={item.variantId} className="grid grid-cols-[96px_1fr] gap-4 py-5 sm:grid-cols-[120px_1fr]">
                <a href={`/products/${item.slug}?variant=${item.variantId}`} className="block aspect-[3/4] overflow-hidden bg-stone">
                  {item.image && <img src={item.image} alt="" width={120} height={160} className="size-full object-cover" loading="lazy" />}
                </a>
                <div className="flex flex-col">
                  <div className="flex justify-between gap-4">
                    <div>
                      <h3 className="font-medium"><a href={`/products/${item.slug}`} className="hover:underline underline-offset-4">{item.name}</a></h3>
                      <p className="mt-1 text-sm text-ink-soft">{item.colour} · Size {item.size}</p>
                    </div>
                    <p className="text-right text-sm">
                      <span className="font-semibold">{formatINR((line?.unitPricePaise ?? item.pricePaise) * item.quantity)}</span>
                      {(line?.unitMrpPaise ?? item.mrpPaise) > (line?.unitPricePaise ?? item.pricePaise) && <s className="block text-muted">{formatINR((line?.unitMrpPaise ?? item.mrpPaise) * item.quantity)}</s>}
                    </p>
                  </div>
                  {line?.problem === 'unavailable' && <p className="mt-2 text-sm text-error">This item is sold out. Please remove it to continue.</p>}
                  {line?.problem === 'insufficient_stock' && <p className="mt-2 text-sm text-error">Only {line.maxQuantity} available. Please reduce the quantity.</p>}
                  {line?.availability === 'low_stock' && !line.problem && <p className="mt-2 text-xs text-sale">Only a few left</p>}
                  <div className="mt-auto flex items-center justify-between pt-4">
                    <div className="flex items-center border border-line-strong" role="group" aria-label={`Quantity for ${item.name}`}>
                      <button type="button" className="grid size-9 place-items-center disabled:opacity-30" aria-label="Decrease quantity" disabled={item.quantity <= 1} onClick={() => setQuantity(item.variantId, item.quantity - 1)}><Minus className="size-3.5" /></button>
                      <span className="w-8 text-center text-sm" aria-live="polite">{item.quantity}</span>
                      <button type="button" className="grid size-9 place-items-center disabled:opacity-30" aria-label="Increase quantity" disabled={item.quantity >= (line?.maxQuantity ?? 10)} onClick={() => setQuantity(item.variantId, item.quantity + 1)}><Plus className="size-3.5" /></button>
                    </div>
                    <button type="button" className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.12em] text-ink-soft hover:text-ink" onClick={() => removeFromCart(item.variantId)}><Trash2 className="size-3.5" aria-hidden /> Remove</button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <aside className="bg-canvas p-6 lg:sticky lg:top-24" aria-label="Order summary">
        <h2 className="heading-caps mb-5">Order summary</h2>
        <form className="mb-5" onSubmit={(e) => { e.preventDefault(); if (code.trim()) $couponCode.set(code.trim().toUpperCase()); setCode(''); }}>
          <label htmlFor="coupon" className="field-label">Promo code</label>
          <div className="flex">
            <input id="coupon" className="input uppercase" value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. SASSY10" maxLength={24} autoComplete="off" />
            <button type="submit" className="btn btn-outline -ml-px">Apply</button>
          </div>
          {coupon && (
            <p className={`mt-2 flex items-center justify-between text-sm ${quote?.couponCode ? 'text-success' : 'text-error'}`} aria-live="polite">
              <span>{quote?.couponCode ? `${coupon} applied` : quote?.couponMessage ?? `Checking ${coupon}…`}</span>
              <button type="button" className="text-xs underline text-ink" onClick={() => $couponCode.set(null)}>Remove</button>
            </p>
          )}
        </form>
        <Summary quote={quote} loading={loading} shippingNote="Calculated for your PIN code at checkout" />
        {error && <p className="mt-3 text-sm text-error" role="alert">{error}</p>}
        <a
          href="/checkout"
          aria-disabled={hasProblem || !quote}
          onClick={(e) => {
            if (hasProblem || !quote) e.preventDefault();
            else track('InitiateCheckout', { valuePaise: quote.totalPaise, items: quote.lines.map((l) => ({ id: l.productId, variantId: l.variantId, pricePaise: l.unitPricePaise, quantity: l.quantity })) });
          }}
          className={`btn mt-6 w-full ${hasProblem || !quote ? 'pointer-events-none opacity-40' : ''}`}
        >
          Checkout securely
        </a>
        <p className="mt-3 text-center text-xs text-muted">UPI, cards, net banking, wallets{quote?.codAllowed ? ' or cash on delivery' : ''}</p>
      </aside>
    </div>
  );
}
