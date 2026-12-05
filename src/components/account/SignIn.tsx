import { useState } from 'react';
import { getApi, getClientConfig, ApiError } from '../../lib/api/client';
import type { PhoneVerification } from '../../lib/api/types';

type Mode = 'signin' | 'signup' | 'reset' | 'phone';

/** Firebase Authentication: email + password, password reset, optional Google and phone OTP (reCAPTCHA protected). */
export default function SignIn({ onDone }: { onDone?: () => void }) {
  const cfg = getClientConfig();
  const [mode, setMode] = useState<Mode>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [verification, setVerification] = useState<PhoneVerification | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'error' | 'info'; text: string } | null>(null);

  const run = async (fn: () => Promise<void>, success?: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      if (success) setMsg({ tone: 'info', text: success });
      else onDone?.();
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof ApiError ? e.message : 'Something went wrong. Please try again.' });
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'phone' && !verification) {
      void run(async () => {
        const digits = phone.replace(/\D/g, '').replace(/^91/, '');
        if (!/^[6-9]\d{9}$/.test(digits)) throw new ApiError('invalid-argument', 'Enter a valid 10-digit Indian mobile number.');
        const { auth } = await getApi();
        setVerification(await auth.startPhoneSignIn(`+91${digits}`, 'recaptcha-container'));
      }, 'We sent a 6-digit code by SMS.');
      return;
    }
    void run(async () => {
      const { auth } = await getApi();
      if (mode === 'signin') await auth.signIn(email, password);
      else if (mode === 'signup') {
        if (password.length < 8) throw new ApiError('invalid-argument', 'Use at least 8 characters for your password.');
        await auth.signUp(name, email, password);
      } else if (mode === 'reset') await auth.resetPassword(email);
      else if (mode === 'phone' && verification) await verification.confirm(code);
    }, mode === 'reset' ? 'If an account exists for that email, a reset link is on its way.' : undefined);
  };

  const tabs: { key: Mode; label: string; show: boolean }[] = [
    { key: 'signin', label: 'Sign in', show: true },
    { key: 'signup', label: 'Create account', show: true },
    { key: 'phone', label: 'Mobile OTP', show: cfg.auth.phone },
  ];

  return (
    <div className="mx-auto w-full max-w-md">
      {cfg.dataMode === 'preview' && (
        <p className="mb-6 border border-warning/40 bg-warning/10 p-3 text-xs text-warning">Demo preview: accounts are stored only in this browser. Create any test account to explore the customer dashboard.</p>
      )}
      <div className="mb-6 flex border-b border-line" role="tablist">
        {tabs.filter((t) => t.show).map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={mode === t.key || (t.key === 'signin' && mode === 'reset')} onClick={() => { setMode(t.key); setMsg(null); setVerification(null); }} className={`-mb-px flex-1 border-b-2 py-3 text-sm font-medium ${mode === t.key || (t.key === 'signin' && mode === 'reset') ? 'border-ink' : 'border-transparent text-muted'}`}>
            {t.label}
          </button>
        ))}
      </div>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {mode === 'signup' && (
          <div><label className="field-label" htmlFor="su-name">Full name</label><input id="su-name" className="input" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required /></div>
        )}
        {mode !== 'phone' && (
          <div><label className="field-label" htmlFor="au-email">Email</label><input id="au-email" type="email" className="input" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
        )}
        {(mode === 'signin' || mode === 'signup') && (
          <div>
            <label className="field-label" htmlFor="au-pass">Password</label>
            <input id="au-pass" type="password" className="input" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} />
            {mode === 'signin' && <button type="button" className="mt-2 text-xs underline" onClick={() => setMode('reset')}>Forgot password?</button>}
          </div>
        )}
        {mode === 'phone' && (
          <>
            <div><label className="field-label" htmlFor="au-phone">Mobile number</label><div className="flex"><span className="grid place-items-center border border-r-0 border-line-strong px-3 text-sm">+91</span><input id="au-phone" type="tel" inputMode="numeric" className="input" autoComplete="tel-national" value={phone} onChange={(e) => setPhone(e.target.value)} disabled={!!verification} /></div></div>
            {verification && <div><label className="field-label" htmlFor="au-code">6-digit code</label><input id="au-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="input tracking-[0.4em]" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} /></div>}
            <div id="recaptcha-container" />
          </>
        )}
        {msg && <p className={`text-sm ${msg.tone === 'error' ? 'text-error' : 'text-success'}`} role="alert">{msg.text}</p>}
        <button type="submit" className="btn w-full" disabled={busy}>
          {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : mode === 'reset' ? 'Send reset link' : verification ? 'Verify & sign in' : 'Send code'}
        </button>
        {mode === 'reset' && <button type="button" className="w-full text-xs underline" onClick={() => setMode('signin')}>Back to sign in</button>}
      </form>
      {cfg.auth.google && mode !== 'phone' && (
        <>
          <div className="my-6 flex items-center gap-3 text-xs text-muted"><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></div>
          <button type="button" className="btn btn-outline w-full" disabled={busy} onClick={() => void run(async () => (await getApi()).auth.signInWithGoogle())}>Continue with Google</button>
        </>
      )}
      <p className="mt-6 text-center text-xs text-muted">By continuing you agree to our <a href="/pages/terms-and-conditions" className="underline">terms</a> and <a href="/pages/privacy-policy" className="underline">privacy policy</a>.</p>
    </div>
  );
}
