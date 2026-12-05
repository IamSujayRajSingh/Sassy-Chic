import { useStore } from '@nanostores/react';
import { useCallback, useEffect, useState } from 'react';
import { formatINR } from '@shared/money';
import { customerCanCancel, ORDER_STATUS_LABEL } from '@shared/order-state';
import { formatDateIST, returnPolicyForOrder } from '@shared/settings';
import type { CustomerOrder, ReturnRequest, SavedAddress } from '@shared/types';
import { $session } from '../../stores/auth';
import { getApi, ApiError } from '../../lib/api/client';
import { toast } from '../../stores/ui';
import SignIn from './SignIn';
import OrderView, { orderTone, StatusPill } from './OrderView';
import AddressFields, { emptyAddress, type AddressDraft } from '../checkout/AddressFields';
import { address as addressSchema, fieldErrors } from '@shared/schemas';

type Tab = 'orders' | 'profile' | 'addresses' | 'returns' | 'privacy';
interface Profile {
  name: string;
  email: string | null;
  phone: string;
  preferences: { emailOffers: boolean; whatsappUpdates: boolean; smsUpdates: boolean };
  deletionRequestedAt: number | null;
}

export default function AccountApp() {
  const session = useStore($session);
  const [tab, setTab] = useState<Tab>('orders');
  const [orders, setOrders] = useState<CustomerOrder[] | null>(null);
  const [selected, setSelected] = useState<CustomerOrder | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [returns, setReturns] = useState<ReturnRequest[]>([]);

  const load = useCallback(async () => {
    const api = await getApi();
    const [o, p, r] = await Promise.all([api.account('orders'), api.account('profile'), api.account('returns')]);
    setOrders(o as CustomerOrder[]);
    const pr = p as { profile: Profile; addresses: SavedAddress[] };
    setProfile(pr.profile);
    setAddresses(pr.addresses);
    setReturns(r as ReturnRequest[]);
  }, []);

  useEffect(() => {
    if (!session) return;
    const next = new URLSearchParams(location.search).get('next');
    if (next && /^\/[a-z-/]*$/.test(next)) {
      location.href = next;
      return;
    }
    void load().catch(() => toast('Could not load your account. Please refresh.', 'error'));
  }, [session, load]);

  if (session === undefined) return <div className="h-64 skeleton" aria-busy="true" />;
  if (!session) return <SignIn />;

  const tabs: { key: Tab; label: string }[] = [
    { key: 'orders', label: 'Orders' },
    { key: 'returns', label: 'Returns & exchanges' },
    { key: 'profile', label: 'Profile & preferences' },
    { key: 'addresses', label: 'Addresses' },
    { key: 'privacy', label: 'Privacy' },
  ];

  return (
    <div className="grid gap-10 lg:grid-cols-[220px_1fr]">
      <nav aria-label="Account" className="lg:border-r lg:border-line lg:pr-6">
        <p className="mb-1 text-sm font-semibold">{profile?.name || session.name || 'Welcome'}</p>
        <p className="mb-6 truncate text-xs text-muted">{session.email ?? session.phone}</p>
        {session.email && !session.emailVerified && (
          <p className="mb-4 bg-warning/10 p-2 text-xs text-warning">Please verify your email. <button type="button" className="underline" onClick={async () => { await (await getApi()).auth.resendVerification(); toast('Verification email sent', 'success'); }}>Resend</button></p>
        )}
        <ul className="flex gap-4 overflow-x-auto lg:block lg:space-y-1">
          {tabs.map((t) => (
            <li key={t.key}>
              <button type="button" aria-current={tab === t.key} onClick={() => { setTab(t.key); setSelected(null); }} className={`whitespace-nowrap py-1.5 text-sm ${tab === t.key ? 'font-semibold underline underline-offset-4' : 'text-ink-soft hover:text-ink'}`}>{t.label}</button>
            </li>
          ))}
          <li><a href="/wishlist" className="block whitespace-nowrap py-1.5 text-sm text-ink-soft hover:text-ink">Wishlist</a></li>
          {session.role && <li><a href="/admin" className="block whitespace-nowrap py-1.5 text-sm text-ink-soft hover:text-ink">Store admin</a></li>}
          <li><button type="button" className="whitespace-nowrap py-1.5 text-sm text-ink-soft hover:text-ink" onClick={async () => { await (await getApi()).auth.signOut(); location.href = '/'; }}>Sign out</button></li>
        </ul>
      </nav>

      <div>
        {tab === 'orders' && (selected ? (
          <OrderDetail order={selected} onBack={() => setSelected(null)} onChanged={async () => { await load(); setSelected(null); }} />
        ) : (
          <section aria-labelledby="orders-title">
            <h2 id="orders-title" className="section-title mb-6">Your orders</h2>
            {!orders ? <div className="h-40 skeleton" /> : orders.length === 0 ? (
              <p className="text-ink-soft">No orders yet. <a href="/collections/the-new" className="link-inline">Start shopping</a></p>
            ) : (
              <ul className="divide-y divide-line border-y border-line">
                {orders.map((o) => (
                  <li key={o.id}>
                    <button type="button" onClick={() => setSelected(o)} className="flex w-full flex-wrap items-center gap-4 py-4 text-left hover:bg-canvas sm:flex-nowrap">
                      <span className="flex -space-x-3">{o.lines.slice(0, 3).map((l) => <img key={l.variantId} src={l.image} alt="" width={40} height={53} className="h-[53px] w-10 border-2 border-white object-cover bg-stone" />)}</span>
                      <span className="flex-1"><span className="block font-medium">{o.number}</span><span className="text-xs text-muted">{formatDateIST(o.createdAt)} · {o.lines.reduce((a, l) => a + l.quantity, 0)} items</span></span>
                      <StatusPill tone={orderTone(o.orderStatus)}>{ORDER_STATUS_LABEL[o.orderStatus]}</StatusPill>
                      <span className="w-24 text-right font-medium">{formatINR(o.totalPaise)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}

        {tab === 'returns' && (
          <section>
            <h2 className="section-title mb-2">Returns & exchanges</h2>
            <p className="mb-6 text-sm text-ink-soft">Request a return or exchange from a delivered order in the Orders tab.</p>
            {returns.length === 0 ? <p className="text-ink-soft">No return or exchange requests.</p> : (
              <ul className="divide-y divide-line border-y border-line">
                {returns.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-4 text-sm">
                    <span><span className="font-medium capitalize">{r.type}</span> · Order {r.orderNumber}<span className="block text-xs text-muted">{formatDateIST(r.createdAt)} · {r.lines.length} item(s)</span></span>
                    <StatusPill>{r.status.replace(/_/g, ' ')}</StatusPill>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {tab === 'profile' && profile && <ProfileForm profile={profile} onSaved={setProfile} />}
        {tab === 'addresses' && <Addresses addresses={addresses} onChange={setAddresses} />}
        {tab === 'privacy' && profile && (
          <section className="max-w-xl space-y-4">
            <h2 className="section-title">Privacy & account deletion</h2>
            <p className="text-sm text-ink-soft">You can ask us to delete your account and personal data. Order records we must keep for tax and legal reasons are retained for the legally required period and then removed.</p>
            {profile.deletionRequestedAt ? (
              <p className="bg-canvas p-4 text-sm">Deletion requested on {formatDateIST(profile.deletionRequestedAt)}. Our team will confirm by email.</p>
            ) : (
              <button type="button" className="btn btn-outline" onClick={async () => {
                if (!confirm('Request deletion of your Sassy Chic account?')) return;
                const r = (await (await getApi()).account('requestDeletion')) as { requestedAt: number };
                setProfile({ ...profile, deletionRequestedAt: r.requestedAt });
                toast('Deletion request received', 'success');
              }}>Request account deletion</button>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

function OrderDetail({ order, onBack, onChanged }: { order: CustomerOrder; onBack: () => void; onChanged: () => Promise<void> }) {
  const [returning, setReturning] = useState(false);
  const [type, setType] = useState<'return' | 'exchange' | 'issue'>('exchange');
  const policy = returnPolicyForOrder(order);
  const [picked, setPicked] = useState<Record<string, { qty: number; reason: string }>>({});
  const [busy, setBusy] = useState(false);
  const canCancel = customerCanCancel(order, 24, Date.now());
  const delivered = order.fulfilmentStatus === 'delivered';

  const submitReturn = async () => {
    const lines = Object.entries(picked).filter(([, v]) => v.qty > 0).map(([variantId, v]) => ({ variantId, quantity: v.qty, reason: v.reason || (type === 'issue' ? 'Damaged, defective or incorrect item' : 'Size or fit') }));
    if (!lines.length) return toast('Choose at least one item', 'error');
    setBusy(true);
    try {
      await (await getApi()).account('requestReturn', { orderId: order.id, type, lines, note: '' });
      toast(type === 'issue' ? 'Thank you. Our team will review your report and contact you.' : `${type === 'exchange' ? 'Exchange' : 'Return'} requested`, 'success');
      await onChanged();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Could not submit your request', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section>
      <button type="button" onClick={onBack} className="mb-6 text-sm underline underline-offset-4">← All orders</button>
      <OrderView
        order={order}
        actions={
          <div className="flex flex-wrap gap-3 border-t border-line pt-6">
            {canCancel && (
              <button type="button" className="btn btn-outline" disabled={busy} onClick={async () => {
                if (!confirm('Cancel this order?')) return;
                setBusy(true);
                try {
                  await (await getApi()).store('cancelOrder', { orderId: order.id, reason: 'Cancelled by customer' });
                  toast('Order cancelled', 'success');
                  await onChanged();
                } catch (e) {
                  toast(e instanceof ApiError ? e.message : 'Could not cancel', 'error');
                } finally {
                  setBusy(false);
                }
              }}>Cancel order</button>
            )}
            {delivered && !returning && <button type="button" className="btn btn-outline" onClick={() => setReturning(true)}>Return or exchange</button>}
            <a href="/contact" className="btn btn-outline">Need help?</a>
          </div>
        }
      />
      {returning && (
        <div className="mt-8 border border-line p-5">
          <h3 className="heading-caps mb-4">Request a return or exchange</h3>
          <fieldset className="mb-4 flex flex-col gap-2 text-sm sm:flex-row sm:flex-wrap sm:gap-5">
            <legend className="sr-only">Request type</legend>
            <label className="flex items-center gap-2"><input type="radio" name="request-type" checked={type === 'exchange'} onChange={() => setType('exchange')} /> Exchange (another size or product)</label>
            {policy.changeOfMindRefunds && <label className="flex items-center gap-2"><input type="radio" name="request-type" checked={type === 'return'} onChange={() => setType('return')} /> Return for refund</label>}
            <label className="flex items-center gap-2"><input type="radio" name="request-type" checked={type === 'issue'} onChange={() => setType('issue')} /> Damaged, defective or incorrect item</label>
          </fieldset>
          <p className="mb-4 max-w-2xl text-xs text-muted">
            {type === 'issue'
              ? 'Please report problems as soon as possible, preferably within 48 hours of delivery, and email photographs with your order number. This does not affect your rights under consumer law.'
              : `Requests must be made within ${type === 'exchange' ? policy.exchangeDays : policy.returnDays} days of delivery. Items must be unused, unworn and unwashed with tags and packaging intact. Please wait for our instructions before sending anything back.`}{' '}
            <a className="link-inline" href="/pages/shipping-and-returns-policy">Shipping &amp; Returns Policy</a>
          </p>
          <ul className="space-y-3">
            {order.lines.map((l) => (
              <li key={l.variantId} className="grid gap-2 text-sm sm:grid-cols-[1fr_90px_1fr] sm:items-center">
                <span>{l.name} · {l.size}</span>
                <select className="input" value={picked[l.variantId]?.qty ?? 0} aria-label={`Quantity to ${type} for ${l.name}`} onChange={(e) => setPicked({ ...picked, [l.variantId]: { qty: Number(e.target.value), reason: picked[l.variantId]?.reason ?? '' } })}>
                  {Array.from({ length: l.quantity + 1 }, (_, i) => <option key={i} value={i}>{i}</option>)}
                </select>
                <input className="input" placeholder={type === 'issue' ? 'What is wrong with the item?' : 'Reason (e.g. too small)'} value={picked[l.variantId]?.reason ?? ''} onChange={(e) => setPicked({ ...picked, [l.variantId]: { qty: picked[l.variantId]?.qty ?? 0, reason: e.target.value } })} />
              </li>
            ))}
          </ul>
          <div className="mt-5 flex gap-3">
            <button type="button" className="btn" disabled={busy} onClick={submitReturn}>Submit request</button>
            <button type="button" className="btn btn-outline" onClick={() => setReturning(false)}>Cancel</button>
          </div>
        </div>
      )}
    </section>
  );
}

function ProfileForm({ profile, onSaved }: { profile: Profile; onSaved: (p: Profile) => void }) {
  const [draft, setDraft] = useState(profile);
  const [busy, setBusy] = useState(false);
  const pref = (key: keyof Profile['preferences'], label: string) => (
    <label className="flex items-center gap-3 text-sm"><input type="checkbox" className="size-4 accent-ink" checked={draft.preferences[key]} onChange={(e) => setDraft({ ...draft, preferences: { ...draft.preferences, [key]: e.target.checked } })} /> {label}</label>
  );
  return (
    <form className="max-w-xl space-y-5" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      try {
        const r = (await (await getApi()).account('saveProfile', { name: draft.name, phone: draft.phone, preferences: draft.preferences })) as { profile: Profile };
        onSaved(r.profile);
        toast('Profile saved', 'success');
      } catch (err) {
        toast(err instanceof ApiError ? err.message : 'Could not save', 'error');
      } finally {
        setBusy(false);
      }
    }}>
      <h2 className="section-title">Profile & preferences</h2>
      <div><label className="field-label" htmlFor="pf-name">Full name</label><input id="pf-name" className="input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></div>
      <div><label className="field-label" htmlFor="pf-email">Email</label><input id="pf-email" className="input bg-canvas" value={draft.email ?? ''} disabled /></div>
      <div><label className="field-label" htmlFor="pf-phone">Mobile number</label><input id="pf-phone" className="input" inputMode="tel" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} /></div>
      <fieldset className="space-y-2"><legend className="field-label">Notifications</legend>{pref('emailOffers', 'Email me new arrivals and offers')}{pref('whatsappUpdates', 'Order updates on WhatsApp')}{pref('smsUpdates', 'Order updates by SMS')}</fieldset>
      <button type="submit" className="btn" disabled={busy}>Save changes</button>
    </form>
  );
}

function Addresses({ addresses, onChange }: { addresses: SavedAddress[]; onChange: (a: SavedAddress[]) => void }) {
  const [editing, setEditing] = useState<{ id?: string; label: string; isDefault: boolean; address: AddressDraft } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = async () => {
    if (!editing) return;
    const p = addressSchema.safeParse(editing.address);
    if (!p.success) return setErrors(fieldErrors(p.error));
    try {
      const r = (await (await getApi()).account('saveAddress', { ...(editing.id ? { id: editing.id } : {}), label: editing.label || 'Home', isDefault: editing.isDefault, address: editing.address })) as { addresses: SavedAddress[] };
      onChange(r.addresses);
      setEditing(null);
      toast('Address saved', 'success');
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Could not save', 'error');
    }
  };
  return (
    <section>
      <div className="mb-6 flex items-center justify-between"><h2 className="section-title">Saved addresses</h2>{!editing && <button type="button" className="btn btn-outline btn-sm" onClick={() => { setErrors({}); setEditing({ label: 'Home', isDefault: addresses.length === 0, address: emptyAddress() }); }}>Add address</button>}</div>
      {editing ? (
        <div className="max-w-2xl space-y-4">
          <div><label className="field-label" htmlFor="ad-label">Label</label><input id="ad-label" className="input" value={editing.label} onChange={(e) => setEditing({ ...editing, label: e.target.value })} placeholder="Home, Work…" /></div>
          <AddressFields prefix="acct" value={editing.address} errors={errors} onChange={(a) => setEditing({ ...editing, address: a })} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={editing.isDefault} onChange={(e) => setEditing({ ...editing, isDefault: e.target.checked })} /> Default address</label>
          <div className="flex gap-3"><button type="button" className="btn" onClick={save}>Save address</button><button type="button" className="btn btn-outline" onClick={() => setEditing(null)}>Cancel</button></div>
        </div>
      ) : addresses.length === 0 ? <p className="text-ink-soft">No saved addresses yet.</p> : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {addresses.map((a) => (
            <li key={a.id} className="border border-line p-4 text-sm">
              <p className="font-semibold">{a.label}{a.isDefault && <span className="ml-2 text-xs font-normal text-muted">Default</span>}</p>
              <p className="mt-1">{a.name} · {a.phone}</p>
              <p className="text-ink-soft">{a.line1}{a.line2 ? `, ${a.line2}` : ''}, {a.city}, {a.state} {a.pin}</p>
              <div className="mt-3 flex gap-4 text-xs">
                <button type="button" className="underline" onClick={() => { setErrors({}); setEditing({ id: a.id, label: a.label, isDefault: a.isDefault, address: { name: a.name, phone: a.phone, line1: a.line1, line2: a.line2 ?? '', landmark: a.landmark ?? '', city: a.city, state: a.state as AddressDraft['state'], pin: a.pin, country: 'IN' } }); }}>Edit</button>
                <button type="button" className="underline" onClick={async () => { const r = (await (await getApi()).account('deleteAddress', { id: a.id })) as { addresses: SavedAddress[] }; onChange(r.addresses); }}>Remove</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
