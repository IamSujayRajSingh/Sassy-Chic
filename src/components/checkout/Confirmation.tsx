import { useEffect, useState } from 'react';
import type { CustomerOrder } from '@shared/types';
import { getApi, ApiError } from '../../lib/api/client';
import { guestToken } from '../../lib/guest-orders';
import { trackPurchaseOnce } from '../../lib/analytics';
import OrderView from '../account/OrderView';

/** Order confirmation. Purchase analytics fire only for verified paid orders, once per order (see docs/integrations.md). */
export default function Confirmation() {
  const [order, setOrder] = useState<CustomerOrder | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [polls, setPolls] = useState(0);

  useEffect(() => {
    const id = new URLSearchParams(location.search).get('order') ?? '';
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) {
      setError('We could not find that order.');
      return;
    }
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      try {
        const api = await getApi();
        const o = (await api.store('getOrder', { orderId: id, guestToken: guestToken(id) })) as CustomerOrder;
        setOrder(o);
        if (o.paymentStatus === 'paid') {
          trackPurchaseOnce(o.id, { valuePaise: o.totalPaise, items: o.lines.map((l) => ({ id: l.productId, variantId: l.variantId, pricePaise: l.unitPricePaise, quantity: l.quantity })) });
        }
        // Webhook may still be confirming payment: poll briefly.
        if (o.orderStatus === 'pending_payment' && polls < 10) timer = setTimeout(() => setPolls((p) => p + 1), 3000);
      } catch (e) {
        setError(e instanceof ApiError && e.code === 'not-found' ? 'Sign in to view this order, or use Track order with your order number.' : 'Could not load your order. Please refresh.');
      }
    };
    void load();
    return () => clearTimeout(timer);
  }, [polls]);

  if (error) return <div className="py-16 text-center"><p className="text-ink-soft">{error}</p><a href="/track-order" className="link-underline mt-6">Track an order</a></div>;
  if (!order) return <div className="h-96 skeleton" aria-busy="true" />;

  const headline = order.orderStatus === 'pending_payment' ? 'Confirming your payment…' : order.orderStatus === 'cancelled' ? 'This order was cancelled' : 'Thank you — your order is placed';
  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-10 text-center">
        <h1 className="display-lg">{headline}</h1>
        {order.orderStatus !== 'cancelled' && <p className="mt-3 text-ink-soft">Please keep your order number handy — you can track this order with it and the email or mobile number you used at checkout ({order.customer.email}).</p>}
        {order.paymentMethod === 'cod' && order.orderStatus === 'placed' && <p className="mt-2 text-sm text-ink-soft">Cash on delivery orders are confirmed by our team before dispatch.</p>}
      </div>
      <OrderView order={order} />
      <div className="mt-10 flex flex-wrap justify-center gap-6">
        <a href="/collections/the-new" className="link-underline">Continue shopping</a>
        <a href="/account" className="link-underline">My account</a>
      </div>
    </div>
  );
}
