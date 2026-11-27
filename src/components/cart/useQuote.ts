import { useEffect, useRef, useState } from 'react';
import type { Quote } from '@shared/types';
import type { CartItem } from '../../stores/cart';
import { $cart } from '../../stores/cart';
import { getApi, ApiError } from '../../lib/api/client';

export interface QuoteInput {
  items: CartItem[];
  couponCode: string | null;
  pin?: string | null;
  paymentMethod?: 'razorpay' | 'cod' | null;
  email?: string | null;
}

/** Fetches the authoritative server quote whenever the cart inputs change (debounced). */
export function useQuote(input: QuoteInput) {
  const [quote, setQuote] = useState<Quote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const seq = useRef(0);
  const key = JSON.stringify({ l: input.items.map((i) => [i.productId, i.variantId, i.quantity]), c: input.couponCode, p: input.pin ?? null, m: input.paymentMethod ?? null, e: input.email ?? null });

  useEffect(() => {
    if (!input.items.length) {
      setQuote(null);
      return;
    }
    const id = ++seq.current;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const api = await getApi();
        const q = (await api.store('quote', {
          lines: input.items.map((i) => ({ productId: i.productId, variantId: i.variantId, quantity: i.quantity })),
          couponCode: input.couponCode,
          pin: input.pin && /^[1-9][0-9]{5}$/.test(input.pin) ? input.pin : null,
          paymentMethod: input.paymentMethod ?? null,
          email: input.email && input.email.includes('@') ? input.email : null,
        })) as Quote;
        if (id !== seq.current) return;
        setQuote(q);
        setError(null);
        // Refresh the display snapshot with authoritative prices.
        $cart.set($cart.get().map((c) => {
          const line = q.lines.find((l) => l.variantId === c.variantId);
          return line ? { ...c, pricePaise: line.unitPricePaise, mrpPaise: line.unitMrpPaise, name: line.name, image: line.image || c.image } : c;
        }));
      } catch (e) {
        if (id !== seq.current) return;
        if (e instanceof ApiError && e.code === 'invalid-argument' && /no longer available/.test(e.message)) {
          const variantId = (e.details as { variantId?: string } | undefined)?.variantId;
          if (variantId) $cart.set($cart.get().filter((c) => c.variantId !== variantId));
        }
        setError(e instanceof ApiError ? e.message : 'Could not update your bag. Please refresh.');
      } finally {
        if (id === seq.current) setLoading(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [key]);

  return { quote, error, loading };
}
