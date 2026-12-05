import { useStore } from '@nanostores/react';
import { Lock, ShieldCheck } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { z } from 'zod';
import { formatINR } from '@shared/money';
import { address as addressSchema, email as emailSchema, fieldErrors, phone as phoneSchema } from '@shared/schemas';
import type { Quote, SavedAddress, Serviceability } from '@shared/types';
import { $cart, $couponCode, clearCart } from '../../stores/cart';
import { $session } from '../../stores/auth';
import { $consent } from '../../stores/ui';
import { getApi, getClientConfig, ApiError } from '../../lib/api/client';
import type { RazorpaySuccess } from '../../lib/api/types';
import { getAttribution, newEventId, track } from '../../lib/analytics';
import { saveGuestToken } from '../../lib/guest-orders';
import { useQuote } from '../cart/useQuote';
import Summary from '../cart/Summary';
import AddressFields, { emptyAddress, type AddressDraft } from './AddressFields';

const contactSchema = z.object({ name: z.string().trim().min(2, 'Enter your full name'), email: emailSchema, phone: phoneSchema });

interface StartPayment {
  provider: 'razorpay' | 'demo';
  testMode: boolean;
  keyId: string;
  providerOrderId: string;
  amountPaise: number;
  orderNumber: string;
  prefill: { name: string; email: string; contact: string };
}

declare global {
  interface Window {
    Razorpay?: new (opts: Record<string, unknown>) => { open(): void; on(event: string, cb: (r: { error?: { description?: string } }) => void): void };
  }
}

function loadRazorpay(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Could not load the payment window. Check your connection.'));
    document.head.appendChild(s);
  });
}

export default function Checkout() {
  const items = useStore($cart);
  const coupon = useStore($couponCode);
  const session = useStore($session);
  const [mounted, setMounted] = useState(false);
  const [contact, setContact] = useState({ name: '', email: '', phone: '' });
  const [ship, setShip] = useState<AddressDraft>(emptyAddress());
  const [billingSame, setBillingSame] = useState(true);
  const [bill, setBill] = useState<AddressDraft>(emptyAddress());
  const [method, setMethod] = useState<'razorpay' | 'cod'>('razorpay');
  const [marketing, setMarketing] = useState(false);
  const [whatsapp, setWhatsapp] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [service, setService] = useState<Serviceability | null>(null);
  const [saved, setSaved] = useState<SavedAddress[]>([]);
  const [pending, setPending] = useState<{ orderId: string; guestToken?: string; start: StartPayment } | null>(null);
  const [demo, setDemo] = useState<StartPayment | null>(null);
  const cfg = mounted ? getClientConfig() : null;
  // Online payment is offered only once Razorpay keys are configured (or in the preview/emulator test setups).
  const onlineAvailable = !!cfg && (cfg.dataMode === 'preview' || cfg.emulators || !!cfg.razorpayKeyId);

  const pinOk = /^[1-9][0-9]{5}$/.test(ship.pin);
  const { quote, error: quoteError, loading } = useQuote({ items, couponCode: coupon, pin: pinOk ? ship.pin : null, paymentMethod: method, email: contact.email });
  const idempotencyKey = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const existing = sessionStorage.getItem('sc_checkout_key');
    if (existing) return existing;
    const k = crypto.randomUUID();
    sessionStorage.setItem('sc_checkout_key', k);
    return k;
  }, []);

  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!session) return;
    setContact((c) => ({ name: c.name || session.name || '', email: c.email || session.email || '', phone: c.phone || (session.phone ?? '').replace(/^\+91/, '') }));
    void getApi().then((api) => api.account('profile')).then((r) => {
      const { addresses } = r as { addresses: SavedAddress[] };
      setSaved(addresses);
      const def = addresses.find((a) => a.isDefault) ?? addresses[0];
      if (def) setShip((s) => (s.line1 ? s : { name: def.name, phone: def.phone, line1: def.line1, line2: def.line2 ?? '', landmark: def.landmark ?? '', city: def.city, state: def.state as AddressDraft['state'], pin: def.pin, country: 'IN' }));
    }).catch(() => undefined);
  }, [session]);

  useEffect(() => {
    if (!pinOk) {
      setService(null);
      return;
    }
    void getApi().then((api) => api.store('serviceability', { pin: ship.pin })).then((s) => setService(s as Serviceability)).catch((e) => setService({ serviceable: false, codAvailable: false, estimate: null, message: e instanceof ApiError ? e.message : 'Could not check this PIN code.' }));
  }, [ship.pin, pinOk]);

  useEffect(() => {
    if (!cfg) return;
    if (!onlineAvailable && method === 'razorpay') setMethod('cod');
    else if (onlineAvailable && quote && !quote.codAllowed && method === 'cod') setMethod('razorpay');
  }, [quote, method, cfg, onlineAvailable]);

  if (!mounted) return <div className="h-96 skeleton" aria-busy="true" />;
  if (!items.length && !pending) {
    return (
      <div className="py-20 text-center">
        <h2 className="display-lg">Your bag is empty</h2>
        <a href="/collections/the-new" className="link-underline mt-8">Continue shopping</a>
      </div>
    );
  }

  const finish = (orderId: string, guestToken?: string) => {
    if (guestToken) saveGuestToken(orderId, guestToken);
    sessionStorage.removeItem('sc_checkout_key');
    clearCart();
    window.location.href = `/order-confirmation?order=${encodeURIComponent(orderId)}`;
  };

  const verify = async (orderId: string, guestToken: string | undefined, r: RazorpaySuccess) => {
    const api = await getApi();
    await api.store('verifyPayment', { orderId, guestToken, ...r });
    finish(orderId, guestToken);
  };

  const openPayment = async (orderId: string, guestToken: string | undefined) => {
    const api = await getApi();
    const start = (await api.store('startPayment', { orderId, guestToken })) as StartPayment;
    setPending({ orderId, guestToken, start });
    track('AddPaymentInfo', { valuePaise: start.amountPaise });
    if (start.provider === 'demo') {
      setDemo(start);
      return;
    }
    await loadRazorpay();
    const rzp = new window.Razorpay!({
      key: start.keyId,
      order_id: start.providerOrderId,
      amount: start.amountPaise,
      currency: 'INR',
      name: 'Sassy Chic',
      description: `Order ${start.orderNumber}`,
      prefill: start.prefill,
      theme: { color: '#12151f' },
      handler: (r: RazorpaySuccess) => {
        setBusy(true);
        verify(orderId, guestToken, r).catch((e) => {
          setBusy(false);
          setBanner(e instanceof ApiError ? e.message : 'We could not confirm your payment yet. If money was debited, your order will update automatically within a few minutes.');
        });
      },
      modal: {
        ondismiss: () => {
          setBusy(false);
          void api.store('paymentFailed', { orderId, guestToken, reason: 'Payment window closed by customer' }).catch(() => undefined);
          setBanner('Payment was not completed. Your items are reserved for a short time — you can retry below.');
        },
      },
    });
    rzp.on('payment.failed', (r) => {
      void api.store('paymentFailed', { orderId, guestToken, reason: r.error?.description ?? 'Payment failed' }).catch(() => undefined);
      setBanner(`Payment failed: ${r.error?.description ?? 'please try another method.'}`);
    });
    rzp.open();
  };

  const placeOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    const errs: Record<string, string> = {};
    const c = contactSchema.safeParse(contact);
    if (!c.success) Object.entries(fieldErrors(c.error)).forEach(([k, v]) => (errs[`contact.${k}`] = v));
    const s = addressSchema.safeParse(ship);
    if (!s.success) Object.entries(fieldErrors(s.error)).forEach(([k, v]) => (errs[`ship.${k}`] = v));
    if (!billingSame) {
      const b = addressSchema.safeParse(bill);
      if (!b.success) Object.entries(fieldErrors(b.error)).forEach(([k, v]) => (errs[`bill.${k}`] = v));
    }
    setErrors(errs);
    if (Object.keys(errs).length) {
      setBanner('Please check the highlighted details.');
      document.querySelector('[aria-invalid="true"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (!quote || quote.lines.some((l) => l.problem)) {
      setBanner('Some items need attention in your bag before you can check out.');
      return;
    }
    if (service && !service.serviceable) {
      setBanner(service.message);
      return;
    }
    setBusy(true);
    try {
      const api = await getApi();
      const consent = $consent.get();
      const res = (await api.store('placeOrder', {
        idempotencyKey,
        lines: items.map((i) => ({ productId: i.productId, variantId: i.variantId, quantity: i.quantity })),
        couponCode: coupon,
        paymentMethod: method,
        customer: contact,
        shippingAddress: ship,
        billingSameAsShipping: billingSame,
        ...(billingSame ? {} : { billingAddress: bill }),
        expectedTotalPaise: quote.totalPaise,
        // Cookie choices gate server-side tracking; the checkbox below is only the email opt-in.
        consent: { analytics: consent.analytics, marketing: consent.marketing, whatsapp, emailOffers: marketing },
        attribution: getAttribution(),
        eventId: newEventId(),
      })) as { orderId: string; guestToken: string | null; paymentMethod: 'razorpay' | 'cod' };
      if (res.paymentMethod === 'cod') finish(res.orderId, res.guestToken ?? undefined);
      else await openPayment(res.orderId, res.guestToken ?? undefined);
    } catch (err) {
      setBusy(false);
      if (err instanceof ApiError && err.code === 'aborted') setBanner(`${err.message} Your new total is shown in the summary.`);
      else setBanner(err instanceof ApiError ? err.message : 'Something went wrong placing your order. Please try again.');
      if (err instanceof ApiError && err.code === 'already-exists') sessionStorage.removeItem('sc_checkout_key');
    }
  };

  const e = (prefix: string) => Object.fromEntries(Object.entries(errors).filter(([k]) => k.startsWith(`${prefix}.`)).map(([k, v]) => [k.slice(prefix.length + 1), v]));
  const contactField = (key: 'name' | 'email' | 'phone', label: string, props: React.InputHTMLAttributes<HTMLInputElement>) => (
    <div>
      <label htmlFor={`contact-${key}`} className="field-label">{label}</label>
      <input id={`contact-${key}`} className="input" value={contact[key]} aria-invalid={!!errors[`contact.${key}`]} onChange={(ev) => setContact({ ...contact, [key]: ev.target.value })} {...props} />
      {errors[`contact.${key}`] && <p className="field-error">{errors[`contact.${key}`]}</p>}
    </div>
  );

  return (
    <form onSubmit={placeOrder} noValidate className="grid gap-10 lg:grid-cols-[1fr_420px] lg:items-start">
      <div className="space-y-10">
        {cfg?.testMode && (
          <p className="border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-warning" role="note">
            <strong>Test mode.</strong> {cfg.dataMode === 'preview' ? 'This is the demo preview: no real payment is taken and no order is shipped.' : 'Payments use Razorpay test keys. Use Razorpay test cards/UPI only.'}
          </p>
        )}
        {banner && <p className="border border-error/40 bg-error/5 px-4 py-3 text-sm text-error" role="alert">{banner}</p>}

        <section aria-labelledby="co-contact">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 id="co-contact" className="heading-caps">1. Contact</h2>
            {!session && <a href="/account?next=/checkout" className="text-sm underline underline-offset-4">Sign in for faster checkout</a>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">{contactField('name', 'Full name', { autoComplete: 'name' })}</div>
            {contactField('email', 'Email', { type: 'email', autoComplete: 'email' })}
            {contactField('phone', 'Mobile number', { type: 'tel', autoComplete: 'tel-national', inputMode: 'tel', maxLength: 14 })}
          </div>
          <p className="mt-2 text-xs text-muted">We’ll send order updates to this email and number. Guest checkout — no account needed.</p>
        </section>

        <section aria-labelledby="co-ship">
          <h2 id="co-ship" className="heading-caps mb-4">2. Shipping address</h2>
          {saved.length > 0 && (
            <div className="mb-5 flex flex-wrap gap-2">
              {saved.map((a) => (
                <button key={a.id} type="button" className="chip" onClick={() => setShip({ name: a.name, phone: a.phone, line1: a.line1, line2: a.line2 ?? '', landmark: a.landmark ?? '', city: a.city, state: a.state as AddressDraft['state'], pin: a.pin, country: 'IN' })}>
                  {a.label}: {a.city} {a.pin}
                </button>
              ))}
            </div>
          )}
          <AddressFields prefix="ship" value={ship} errors={e('ship')} onChange={setShip} />
          {service && (
            <p className={`mt-3 text-sm ${service.serviceable ? 'text-success' : 'text-error'}`} aria-live="polite">{service.message}</p>
          )}
          <label className="mt-5 flex items-center gap-3 text-sm">
            <input type="checkbox" checked={billingSame} onChange={(ev) => setBillingSame(ev.target.checked)} className="size-4 accent-ink" />
            Billing address is the same as shipping
          </label>
          {!billingSame && (
            <div className="mt-5">
              <h3 className="heading-caps mb-4">Billing address</h3>
              <AddressFields prefix="bill" value={bill} errors={e('bill')} onChange={setBill} />
            </div>
          )}
        </section>

        <section aria-labelledby="co-delivery">
          <h2 id="co-delivery" className="heading-caps mb-4">3. Delivery</h2>
          <div className="border border-ink p-4 text-sm">
            <p className="flex justify-between font-medium"><span>Standard delivery</span><span>{quote ? (quote.shippingPaise ? formatINR(quote.shippingPaise) : 'Free') : '—'}</span></p>
            <p className="mt-1 text-ink-soft">{service?.estimate ? `Estimated ${service.estimate.minDays}–${service.estimate.maxDays} business days after dispatch.` : 'Delivery estimate is shared when your order ships.'}</p>
          </div>
        </section>

        <section aria-labelledby="co-pay">
          <h2 id="co-pay" className="heading-caps mb-4">4. Payment</h2>
          <div className="space-y-3" role="radiogroup" aria-labelledby="co-pay">
            <label className={`flex gap-3 border p-4 ${onlineAvailable ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'} ${method === 'razorpay' ? 'border-ink' : 'border-line-strong'}`}>
              <input type="radio" name="method" value="razorpay" aria-label="Pay online" checked={method === 'razorpay'} disabled={!onlineAvailable} onChange={() => setMethod('razorpay')} className="mt-1 accent-ink" />
              <span>
                <span className="block font-medium">Pay online</span>
                <span className="text-sm text-ink-soft">{onlineAvailable ? 'UPI, credit & debit cards, net banking and wallets — secured by Razorpay.' : 'Online payment is coming soon. Please choose cash on delivery.'}</span>
              </span>
            </label>
            <label className={`flex gap-3 border p-4 ${quote && !quote.codAllowed ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'} ${method === 'cod' ? 'border-ink' : 'border-line-strong'}`}>
              <input type="radio" name="method" value="cod" aria-label="Cash on delivery" checked={method === 'cod'} disabled={!!quote && !quote.codAllowed} onChange={() => { setMethod('cod'); track('AddPaymentInfo', { valuePaise: quote?.totalPaise }); }} className="mt-1 accent-ink" />
              <span>
                <span className="block font-medium">Cash on delivery</span>
                <span className="text-sm text-ink-soft">{quote && !quote.codAllowed ? quote.codReason : 'Pay in cash or UPI when your order arrives.'}</span>
              </span>
            </label>
          </div>
          <div className="mt-5 space-y-2 text-sm text-ink-soft">
            <label className="flex items-start gap-3"><input type="checkbox" checked={whatsapp} onChange={(ev) => setWhatsapp(ev.target.checked)} className="mt-0.5 size-4 accent-ink" /> Send order updates on WhatsApp</label>
            <label className="flex items-start gap-3"><input type="checkbox" checked={marketing} onChange={(ev) => setMarketing(ev.target.checked)} className="mt-0.5 size-4 accent-ink" /> Email me new arrivals and offers</label>
          </div>
        </section>
      </div>

      <aside className="bg-canvas p-6 lg:sticky lg:top-24" aria-label="Order summary">
        <h2 className="heading-caps mb-5">Order summary</h2>
        <ul className="mb-5 space-y-4">
          {items.map((i) => (
            <li key={i.variantId} className="flex gap-3 text-sm">
              <span className="relative block h-20 w-15 shrink-0 bg-stone">
                {i.image && <img src={i.image} alt="" width={60} height={80} className="size-full object-cover" />}
                <span className="absolute -right-2 -top-2 grid size-5 place-items-center rounded-full bg-ink text-[0.625rem] text-white">{i.quantity}</span>
              </span>
              <span className="flex-1"><span className="block font-medium">{i.name}</span><span className="text-ink-soft">{i.colour} · {i.size}</span></span>
              <span>{formatINR(i.pricePaise * i.quantity)}</span>
            </li>
          ))}
        </ul>
        {coupon && <p className="mb-3 text-sm">{quote?.couponCode ? <span className="text-success">Promo {coupon} applied</span> : <span className="text-error">{quote?.couponMessage}</span>} <button type="button" className="ml-2 text-xs underline" onClick={() => $couponCode.set(null)}>Remove</button></p>}
        <Summary quote={quote as Quote | null} loading={loading} />
        {quoteError && <p className="mt-3 text-sm text-error" role="alert">{quoteError}</p>}
        {pending && !busy ? (
          <button type="button" className="btn mt-6 w-full" onClick={() => { setBusy(true); openPayment(pending.orderId, pending.guestToken).catch((err) => { setBusy(false); setBanner(err instanceof ApiError ? err.message : 'Could not reopen payment.'); }); }}>
            Retry payment · {formatINR(pending.start.amountPaise)}
          </button>
        ) : (
          <button type="submit" className="btn mt-6 w-full" disabled={busy || !quote}>
            <Lock className="size-4" aria-hidden /> {busy ? 'Processing…' : method === 'cod' ? `Place order · ${quote ? formatINR(quote.totalPaise) : ''}` : `Pay ${quote ? formatINR(quote.totalPaise) : ''}`}
          </button>
        )}
        <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-muted"><ShieldCheck className="size-3.5" aria-hidden /> Prices and stock are confirmed securely on our server.</p>
      </aside>

      {demo && pending && (
        <div className="fixed inset-0 z-[80] grid place-items-center bg-ink/60 p-4" role="dialog" aria-modal="true" aria-labelledby="demo-pay-title">
          <div className="w-full max-w-md bg-white p-6">
            <p className="badge !bg-warning !text-white">Demo payment — not real</p>
            <h2 id="demo-pay-title" className="mt-4 section-title">Simulated payment gateway</h2>
            <p className="mt-2 text-sm text-ink-soft">The preview has no payment provider. Choose an outcome to test the order flow. In staging/production this step opens Razorpay Checkout.</p>
            <p className="mt-4 text-lg font-semibold">{formatINR(demo.amountPaise)} · Order {demo.orderNumber}</p>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <button type="button" className="btn btn-outline" onClick={async () => {
                const api = await getApi();
                const r = await api.demoPay!(demo.providerOrderId, demo.amountPaise, 'failure');
                await api.store('verifyPayment', { orderId: pending.orderId, guestToken: pending.guestToken, ...r }).catch(() => undefined);
                setDemo(null);
                setBusy(false);
                setBanner('Payment failed (simulated). Your items are reserved for a short time — retry below.');
              }}>Simulate failure</button>
              <button type="button" className="btn" onClick={async () => {
                const api = await getApi();
                const r = await api.demoPay!(demo.providerOrderId, demo.amountPaise, 'success');
                setDemo(null);
                await verify(pending.orderId, pending.guestToken, r);
              }}>Simulate success</button>
            </div>
            <button type="button" className="mt-4 w-full text-xs underline" onClick={() => { setDemo(null); setBusy(false); setBanner('Payment was not completed. You can retry below.'); }}>Cancel</button>
          </div>
        </div>
      )}
    </form>
  );
}
