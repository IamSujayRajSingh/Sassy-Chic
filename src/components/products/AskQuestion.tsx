import { useRef, useState } from 'react';
import type { PublicVariant } from '@shared/types';
import { getApi, ApiError } from '../../lib/api/client';

/**
 * Ask a question about a product (revision 3). Stored for the team in Admin → Customer questions; contact
 * details are never shown publicly. Spam protection: honeypot, minimum fill time and a server rate limit.
 */
export default function AskQuestion({ productId, variant }: { productId: string; variant: PublicVariant | null }) {
  const started = useRef(Date.now());
  const [v, setV] = useState({ name: '', email: '', phone: '', question: '', website: '' });
  const [includeVariant, setIncludeVariant] = useState(true);
  const [state, setState] = useState<{ busy?: boolean; error?: string; done?: boolean }>({});
  if (state.done) return <p className="bg-canvas p-4 text-sm" role="status">Thank you — your question has reached our team. We’ll reply to {v.email}.</p>;
  return (
    <form className="grid gap-3 sm:grid-cols-2" data-ask-form onSubmit={async (e) => {
      e.preventDefault();
      setState({ busy: true });
      try {
        await (await getApi()).store('askQuestion', { ...v, productId, variantId: includeVariant && variant ? variant.id : '', source: 'product_page', elapsedMs: Date.now() - started.current });
        setState({ done: true });
      } catch (err) {
        setState({ error: err instanceof ApiError ? err.message : 'Could not send your question. Please try again.' });
      }
    }}>
      <label className="block"><span className="field-label">Name</span><input className="input" name="name" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} autoComplete="name" required maxLength={80} /></label>
      <label className="block"><span className="field-label">Email</span><input className="input" type="email" name="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} autoComplete="email" required maxLength={254} /></label>
      <label className="block sm:col-span-2"><span className="field-label">Mobile (optional)</span><input className="input" type="tel" name="phone" inputMode="tel" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} autoComplete="tel" maxLength={16} /></label>
      <label className="block sm:col-span-2"><span className="field-label">Your question</span><textarea className="input min-h-28 py-2.5" name="question" value={v.question} onChange={(e) => setV({ ...v, question: e.target.value })} required minLength={10} maxLength={1000} /></label>
      {variant && (
        <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" className="size-4 accent-ink" checked={includeVariant} onChange={(e) => setIncludeVariant(e.target.checked)} /> About {variant.colour}, size {variant.size}</label>
      )}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden value={v.website} onChange={(e) => setV({ ...v, website: e.target.value })} />
      <p className="text-xs text-muted sm:col-span-2">We use your details only to answer this question. <a className="link-inline" href="/pages/privacy-policy">Privacy policy</a></p>
      {state.error && <p className="text-sm text-error sm:col-span-2" role="alert">{state.error}</p>}
      <div className="sm:col-span-2"><button type="submit" className="btn w-full sm:w-auto" disabled={state.busy}>{state.busy ? 'Sending…' : 'Send question'}</button></div>
    </form>
  );
}
