import { useState } from 'react';
import { getApi, ApiError } from '../../lib/api/client';

export default function NewsletterForm() {
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setState('busy');
    try {
      const api = await getApi();
      await api.store('subscribe', { email, consent });
      setState('done');
      setMessage('You’re on the list. Welcome to Sassy Chic.');
    } catch (err) {
      setState('error');
      setMessage(err instanceof ApiError ? err.message : 'Could not subscribe right now. Please try again.');
    }
  };

  if (state === 'done') return <p className="text-white" role="status">{message}</p>;

  return (
    <form onSubmit={submit} className="w-full max-w-lg lg:justify-self-end" noValidate>
      <label htmlFor="newsletter-email" className="sr-only">Email address</label>
      <div className="flex border-b border-white/40 focus-within:border-white">
        <input id="newsletter-email" type="email" required autoComplete="email" placeholder="Email address" value={email} onChange={(e) => setEmail(e.target.value)} className="flex-1 bg-transparent py-3 text-white placeholder:text-white/45 outline-none text-base" />
        <button type="submit" disabled={state === 'busy' || !consent} className="px-2 text-xs font-semibold uppercase tracking-[0.14em] text-white disabled:opacity-40">
          {state === 'busy' ? 'Joining…' : 'Subscribe'}
        </button>
      </div>
      <label className="mt-3 flex items-start gap-2 text-xs text-white/65">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 accent-white" />
        <span>I agree to receive marketing emails from Sassy Chic. See our <a href="/policies/privacy" className="underline">privacy policy</a>.</span>
      </label>
      {state === 'error' && <p className="mt-2 text-xs text-[#ffb4a9]" role="alert">{message}</p>}
    </form>
  );
}
