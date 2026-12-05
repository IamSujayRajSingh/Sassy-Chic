import { ArrowUpRight, ChevronDown, Mail, MessageCircle, Phone, SendHorizontal, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ORDER_STATUS_LABEL, FULFILMENT_STATUS_LABEL } from '@shared/order-state';
import { policyAnswer } from '@shared/support';
import type { FulfilmentStatus, OrderStatus, PublicSettings, SupportActionId, SupportSettings } from '@shared/types';
import { getApi, ApiError } from '../../lib/api/client';
import { ruleBasedResponder, type SupportReply } from '../../lib/support/responder';
import { Monogram } from './SupportLauncher';

interface Config {
  support: SupportSettings;
  contact: { email: string; phone: string; whatsapp: string; hours: string; escalationUrl: string };
  settings: PublicSettings;
}
type Widget = 'track' | 'contact' | 'message' | 'product';
interface Msg {
  id: number;
  from: 'bot' | 'user';
  text?: string;
  reply?: SupportReply;
  widget?: Widget;
}

let nextId = 1;

/**
 * "Sassy Chic Concierge" panel (revision 3). Rule-based: answers come from the store's FAQs, live policy
 * settings and catalogue search; order tracking uses the existing verified lookup (order number + the
 * email or phone on the order). Anything it cannot answer goes to a person. It never changes orders,
 * approves refunds or shows another customer's data.
 */
export default function SupportPanel({ hidden, onMinimise, onClose }: { hidden: boolean; onMinimise: () => void; onClose: () => void }) {
  const [config, setConfig] = useState<Config | null | 'error'>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const onProductPage = typeof document !== 'undefined' && !!document.querySelector('[data-ask-question]');

  useEffect(() => {
    fetch('/api/support').then(async (r) => setConfig(r.ok ? ((await r.json()) as Config) : 'error')).catch(() => setConfig('error'));
  }, []);
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' });
  }, [messages]);
  useEffect(() => {
    if (!hidden) field.current?.focus({ preventScroll: true });
  }, [hidden]);
  useEffect(() => {
    if (hidden) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !document.body.dataset.dialogOpen && onMinimise();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [hidden, onMinimise]);

  const responder = useMemo(() => (config && config !== 'error' ? ruleBasedResponder(config.support, config.settings, async (q) => {
    const r = await fetch(`/api/suggest?q=${encodeURIComponent(q.slice(0, 60))}`);
    return r.ok ? ((await r.json()) as { suggestions: { label: string; href: string; image?: string; type: string }[] }).suggestions : [];
  }) : null), [config]);

  const push = (...m: Omit<Msg, 'id'>[]) => setMessages((cur) => [...cur, ...m.map((x) => ({ ...x, id: nextId++ }))]);

  const runAction = (id: SupportActionId, label: string) => {
    if (!config || config === 'error') return;
    const s = config.settings;
    push({ from: 'user', text: label });
    switch (id) {
      case 'track':
        return push({ from: 'bot', text: 'Enter your order number and the email or mobile number used at checkout.', widget: 'track' });
      case 'returns':
        return push({ from: 'bot', reply: { text: policyAnswer('returns', s), links: [{ label: 'Start from your orders', href: '/account' }, { label: 'Returns & exchanges policy', href: '/pages/shipping-and-returns-policy#returns-policy' }] } });
      case 'shipping':
        return push({ from: 'bot', reply: { text: policyAnswer('shipping', s), links: [{ label: 'Shipping policy', href: '/pages/shipping-and-returns-policy' }] } });
      case 'fit':
        return push({ from: 'bot', reply: { text: onProductPage ? 'Use “Discover your size” on this product for a suggestion from its own size chart, or see our measuring guide.' : 'Our measuring guide and size finder compare your measurements with our size charts.', links: [{ label: 'Find your fit', href: '/find-your-fit' }, { label: 'Size guide', href: '/size-guide' }] } });
      case 'productQuestions':
        return push({ from: 'bot', text: onProductPage ? 'Ask our team about this product — we reply by email.' : 'Open any product and choose “Ask a question”, or send us a message here.', widget: onProductPage ? 'product' : 'message' });
      case 'contact':
        return push({ from: 'bot', text: 'Here’s how to reach the Sassy Chic team.', widget: 'contact' });
    }
  };

  const ask = async (e: FormEvent) => {
    e.preventDefault();
    const q = input.trim();
    if (!q || !responder || busy) return;
    setInput('');
    push({ from: 'user', text: q });
    setBusy(true);
    const reply = await responder.answer(q);
    setBusy(false);
    push({ from: 'bot', reply, ...(reply.action === 'track' ? { widget: 'track' as const } : {}) });
  };

  const cfg = config && config !== 'error' ? config : null;
  const name = cfg?.support.name ?? 'Sassy Chic Concierge';

  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-label={name}
      hidden={hidden}
      className="sc-pop fixed inset-x-2 bottom-2 z-[66] flex h-[min(82dvh,640px)] flex-col overflow-hidden border border-line bg-white shadow-[0_24px_60px_-20px_rgba(14,23,48,0.45)] sm:inset-x-auto sm:bottom-6 sm:right-6 sm:w-[380px]"
      data-support-panel
    >
      <header className="flex items-center gap-3 bg-canvas px-4 py-3">
        <Monogram logoUrl={cfg?.support.logoUrl} className="size-10" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{name}</p>
          <p className="text-[0.6875rem] text-muted">Automated help · our team replies by email</p>
        </div>
        <button type="button" onClick={onMinimise} className="grid size-9 place-items-center hover:bg-white" aria-label="Minimise"><ChevronDown className="size-5" strokeWidth={1.6} aria-hidden /></button>
        <button type="button" onClick={onClose} className="grid size-9 place-items-center hover:bg-white" aria-label="Close and end conversation"><X className="size-5" strokeWidth={1.6} aria-hidden /></button>
      </header>

      <div ref={list} className="flex-1 space-y-4 overflow-y-auto px-4 py-4" aria-live="polite">
        {config === null && <div className="skeleton h-16 w-4/5" role="status" aria-label="Loading" />}
        {config === 'error' && <Bubble>Help is unavailable right now. Please try again shortly, or visit <a className="link-inline" href="/contact">Contact us</a>.</Bubble>}
        {cfg && (
          <>
            <Bubble>{cfg.support.welcomeMessage}</Bubble>
            <div>
              <p className="mb-2 text-xs font-medium text-muted">Quick actions</p>
              <div className="grid grid-cols-2 gap-2">
                {cfg.support.quickActions.filter((a) => a.enabled).map((a) => (
                  <button key={a.id} type="button" onClick={() => runAction(a.id, a.label)} className="relative min-h-16 bg-canvas p-3 pr-8 text-left text-[0.8125rem] font-medium leading-snug hover:bg-stone">
                    {a.label}
                    <span className="absolute right-2 top-2 grid size-5 place-items-center rounded-full bg-ink text-white" aria-hidden><ArrowUpRight className="size-3" /></span>
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
        {cfg && messages.map((m) => (m.from === 'user' ? (
          <p key={m.id} className="ml-auto w-fit max-w-[85%] bg-ink px-3 py-2 text-sm text-white">{m.text}</p>
        ) : (
          <div key={m.id} className="space-y-2">
            {(m.text || m.reply) && <Bubble reply={m.reply}>{m.text ?? m.reply?.text}</Bubble>}
            {m.reply?.escalate && <EscalateRow onContact={() => runAction('contact', 'Contact customer support')} />}
            {m.widget === 'track' && <TrackWidget />}
            {m.widget === 'contact' && <ContactWidget config={cfg} />}
            {m.widget === 'message' && <MessageForm />}
            {m.widget === 'product' && (
              <button type="button" className="btn btn-sm" onClick={() => { window.dispatchEvent(new CustomEvent('sc:open-ask')); onMinimise(); }}>Ask about this product</button>
            )}
          </div>
        )))}
        {busy && <p className="text-xs text-muted" role="status">Looking that up…</p>}
      </div>

      <form onSubmit={ask} className="flex items-center gap-2 border-t border-line p-3">
        <label htmlFor="support-q" className="sr-only">Type your question</label>
        <input ref={field} id="support-q" className="input h-11 flex-1" placeholder="Type your question…" maxLength={300} value={input} onChange={(e) => setInput(e.target.value)} disabled={!cfg} autoComplete="off" />
        <button type="submit" className="grid size-11 shrink-0 place-items-center bg-ink text-white disabled:opacity-40" disabled={!cfg || !input.trim() || busy} aria-label="Send question"><SendHorizontal className="size-4" aria-hidden /></button>
      </form>
    </section>
  );
}

function Bubble({ children, reply }: { children: ReactNode; reply?: SupportReply }) {
  return (
    <div className="max-w-[90%] space-y-2 bg-canvas px-3 py-2.5 text-sm leading-relaxed text-ink">
      <p className="whitespace-pre-line">{children}</p>
      {reply?.products && reply.products.length > 0 && (
        <ul className="space-y-1.5">
          {reply.products.map((p) => (
            <li key={p.href}><a href={p.href} className="flex items-center gap-2 hover:underline">{p.image && <img src={p.image} alt="" width={32} height={42} className="h-10 w-8 object-cover" />}<span>{p.label}</span></a></li>
          ))}
        </ul>
      )}
      {reply?.links && reply.links.length > 0 && (
        <p className="flex flex-wrap gap-x-4 gap-y-1">{reply.links.map((l) => <a key={l.href} href={l.href} className="link-inline text-[0.8125rem]">{l.label}</a>)}</p>
      )}
    </div>
  );
}

function EscalateRow({ onContact }: { onContact: () => void }) {
  return <button type="button" onClick={onContact} className="text-[0.8125rem] underline underline-offset-4">Talk to our team</button>;
}

interface Tracking {
  number: string;
  orderStatus: OrderStatus;
  fulfilmentStatus: FulfilmentStatus;
  shipment: { courier: string; awb: string; trackingUrl: string; estimatedDelivery: string } | null;
}

/** Uses the existing secure lookup: the order number must match the email or phone on the order. */
function TrackWidget() {
  const [orderNumber, setOrderNumber] = useState('');
  const [contact, setContact] = useState('');
  const [state, setState] = useState<{ busy?: boolean; error?: string; result?: Tracking }>({});
  return (
    <div className="border border-line p-3">
      {state.result ? (
        <div className="space-y-1 text-sm">
          <p className="font-semibold">{state.result.number}</p>
          <p>{ORDER_STATUS_LABEL[state.result.orderStatus]} · {FULFILMENT_STATUS_LABEL[state.result.fulfilmentStatus]}</p>
          {state.result.shipment && <p className="text-ink-soft">{state.result.shipment.courier} · AWB {state.result.shipment.awb}{state.result.shipment.estimatedDelivery ? ` · Estimated ${state.result.shipment.estimatedDelivery}` : ''}</p>}
          <p className="flex gap-4 pt-1">{state.result.shipment?.trackingUrl && <a className="link-inline" href={state.result.shipment.trackingUrl} target="_blank" rel="noopener noreferrer">Courier tracking</a>}<a className="link-inline" href="/track-order">Full details</a></p>
        </div>
      ) : (
        <form className="space-y-2" onSubmit={async (e) => {
          e.preventDefault();
          setState({ busy: true });
          try {
            setState({ result: (await (await getApi()).store('trackOrder', { orderNumber, contact })) as Tracking });
          } catch (err) {
            setState({ error: err instanceof ApiError ? err.message : 'Could not look up this order right now.' });
          }
        }}>
          <label className="block"><span className="field-label">Order number</span><input className="input h-10 uppercase" value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} placeholder="SC-…" required maxLength={20} /></label>
          <label className="block"><span className="field-label">Email or mobile used at checkout</span><input className="input h-10" value={contact} onChange={(e) => setContact(e.target.value)} autoComplete="email" required maxLength={120} /></label>
          {state.error && <p className="text-xs text-error" role="alert">{state.error}</p>}
          <button type="submit" className="btn btn-sm w-full" disabled={state.busy}>{state.busy ? 'Checking…' : 'Track order'}</button>
        </form>
      )}
    </div>
  );
}

function ContactWidget({ config }: { config: Config }) {
  const c = config.contact;
  const [form, setForm] = useState(false);
  const wa = c.whatsapp.replace(/[^0-9]/g, '');
  const any = c.email || c.phone || wa || c.escalationUrl;
  return (
    <div className="space-y-3 border border-line p-3 text-sm">
      {any ? (
        <ul className="space-y-2">
          {c.email && <li><a className="flex items-center gap-2 hover:underline" href={`mailto:${c.email}`}><Mail className="size-4" aria-hidden /> {c.email}</a></li>}
          {c.phone && <li><a className="flex items-center gap-2 hover:underline" href={`tel:${c.phone.replace(/\s/g, '')}`}><Phone className="size-4" aria-hidden /> {c.phone}</a></li>}
          {wa && <li><a className="flex items-center gap-2 hover:underline" href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer"><MessageCircle className="size-4" aria-hidden /> WhatsApp</a></li>}
          {c.escalationUrl && <li><a className="link-inline" href={c.escalationUrl}>Contact our team</a></li>}
          {c.hours && <li className="text-xs text-muted">{c.hours}</li>}
        </ul>
      ) : null}
      {form ? <MessageForm /> : <button type="button" className="btn btn-outline btn-sm w-full" onClick={() => setForm(true)}>Send us a message</button>}
    </div>
  );
}

/** General support message (stored for the team in Admin → Customer questions). */
export function MessageForm() {
  const started = useRef(Date.now());
  const [v, setV] = useState({ name: '', email: '', question: '', website: '' });
  const [state, setState] = useState<{ busy?: boolean; error?: string; done?: boolean }>({});
  if (state.done) return <p className="bg-canvas p-3 text-sm">Thank you — your message has reached our team. We’ll reply to {v.email}.</p>;
  return (
    <form className="space-y-2" onSubmit={async (e) => {
      e.preventDefault();
      setState({ busy: true });
      try {
        await (await getApi()).store('askQuestion', { ...v, source: 'assistant', elapsedMs: Date.now() - started.current });
        setState({ done: true });
      } catch (err) {
        setState({ error: err instanceof ApiError ? err.message : 'Could not send your message. Please try again.' });
      }
    }}>
      <label className="block"><span className="field-label">Your name</span><input className="input h-10" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} autoComplete="name" required maxLength={80} /></label>
      <label className="block"><span className="field-label">Email</span><input className="input h-10" type="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} autoComplete="email" required maxLength={254} /></label>
      <label className="block"><span className="field-label">Message</span><textarea className="input min-h-20 py-2" value={v.question} onChange={(e) => setV({ ...v, question: e.target.value })} required minLength={10} maxLength={1000} /></label>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden value={v.website} onChange={(e) => setV({ ...v, website: e.target.value })} />
      <p className="text-[0.6875rem] text-muted">We use these details only to reply. <a className="link-inline" href="/pages/privacy-policy">Privacy policy</a></p>
      {state.error && <p className="text-xs text-error" role="alert">{state.error}</p>}
      <button type="submit" className="btn btn-sm w-full" disabled={state.busy}>{state.busy ? 'Sending…' : 'Send message'}</button>
    </form>
  );
}
