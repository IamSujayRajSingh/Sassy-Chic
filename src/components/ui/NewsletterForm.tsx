import { useState } from 'react';
import { getApi, ApiError } from '../../lib/api/client';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * The Sassy List sign-up. The consent wording is the client-approved text (stored with each
 * subscription by the server together with its version and time). Success is shown only after
 * the server confirms the subscription was saved.
 */
export default function NewsletterForm({ ctaLabel = 'Join the list' }: { ctaLabel?: string }) {
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!EMAIL.test(email.trim())) {
      setState('error');
      setMessage('Enter a valid email address.');
      return;
    }
    if (!consent) {
      setState('error');
      setMessage('Please tick the box to agree to marketing emails.');
      return;
    }
    setState('busy');
    try {
      const api = await getApi();
      const r = (await api.store('subscribe', { email: email.trim(), consent: true, source: 'footer' })) as { alreadySubscribed?: boolean };
      setState('done');
      setMessage(r.alreadySubscribed ? 'You’re already on the list — thank you.' : 'You’re on the list. Welcome to Sassy Chic.');
    } catch (err) {
      setState('error');
      setMessage(err instanceof ApiError ? err.message : 'We couldn’t add you right now. Please try again.');
    }
  };

  if (state === 'done') return <p className="text-white lg:justify-self-end" role="status">{message}</p>;

  return (
    <form onSubmit={submit} className="w-full max-w-lg lg:justify-self-end" noValidate aria-describedby="newsletter-msg">
      <label htmlFor="newsletter-email" className="sr-only">Email address</label>
      <div className="flex border-b border-white/40 focus-within:border-white">
        <input id="newsletter-email" type="email" required autoComplete="email" placeholder="Email address" value={email} onChange={(e) => { setEmail(e.target.value); if (state === 'error') setState('idle'); }} aria-invalid={state === 'error' && !EMAIL.test(email.trim())} className="flex-1 bg-transparent py-3 text-white placeholder:text-white/45 outline-none text-base" />
        <button type="submit" disabled={state === 'busy'} className="px-2 text-xs font-semibold uppercase tracking-[0.14em] text-white disabled:opacity-40">
          {state === 'busy' ? 'Joining…' : ctaLabel}
        </button>
      </div>
      <label className="mt-3 flex items-start gap-2 text-xs text-white/70">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 accent-white" />
        <span>I agree to receive marketing emails from Sassy Chic. Unsubscribe anytime. <a href="/pages/privacy-policy" className="underline underline-offset-2">Privacy policy</a>.</span>
      </label>
      <p id="newsletter-msg" className="mt-2 min-h-4 text-xs text-[#ffb4a9]" role="alert">{state === 'error' ? message : ''}</p>
    </form>
  );
}
