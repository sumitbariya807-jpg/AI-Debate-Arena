import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { forgotPassword, resetPassword, verifyEmail } from '../api/account';
import { useAuth } from '../auth/AuthContext.jsx';
import { Button } from '../components/Button.jsx';
import { Input } from '../components/Input.jsx';
import { Spinner } from '../components/Spinner.jsx';

function Card({ kicker, title, children }) {
  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="rounded-3xl border border-white/[0.08] p-6 md:p-8">
        <div className="label-mono">{kicker}</div>
        <h1 className="mt-3 font-display text-3xl font-semibold">{title}</h1>
        <div className="mt-5">{children}</div>
      </div>
    </div>
  );
}

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const [error, setError] = useState(null);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setDone((await forgotPassword(email)).message);
    } catch (err) {
      setError(err?.message || 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card kicker="Account" title="Forgot your password?">
      {done ? (
        <div role="status">
          <p className="text-white/75">{done}</p>
          <p className="mt-3 text-sm text-white/50">Check your spam folder too. On a local setup without email, an admin can find the link under Admin → Outbox.</p>
          <Link to="/login" className="mt-5 inline-block text-sm text-ember-300 underline underline-offset-4">Back to login</Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <p className="text-sm text-white/65">Enter the email you signed up with and we’ll send you a link to choose a new password.</p>
          <label className="block">
            <span className="text-sm font-semibold">Email</span>
            <Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          </label>
          {error ? <div className="text-sm text-ember-300" role="alert">{error}</div> : null}
          <Button type="submit" className="w-full" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</Button>
          <div className="text-sm text-white/55"><Link to="/login" className="underline underline-offset-4">Back to login</Link></div>
        </form>
      )}
    </Card>
  );
}

export function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const { adoptSession } = useAuth();
  const navigate = useNavigate();
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  async function submit(e) {
    e.preventDefault();
    if (pw !== pw2) return setError('The two passwords don’t match.');
    setBusy(true);
    setError(null);
    try {
      await resetPassword(token, pw);
      await adoptSession();
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err?.message || 'Could not reset the password');
      setBusy(false);
    }
  }
  if (!token) {
    return (
      <Card kicker="Account" title="Link is incomplete">
        <p className="text-white/70">Open the full link from your email, or <Link to="/forgot-password" className="underline">request a new one</Link>.</p>
      </Card>
    );
  }
  return (
    <Card kicker="Account" title="Choose a new password">
      <form onSubmit={submit} className="space-y-4">
        <label className="block">
          <span className="text-sm font-semibold">New password</span>
          <Input type="password" autoComplete="new-password" minLength={8} required value={pw} onChange={(e) => setPw(e.target.value)} placeholder="At least 8 characters" />
        </label>
        <label className="block">
          <span className="text-sm font-semibold">Repeat new password</span>
          <Input type="password" autoComplete="new-password" minLength={8} required value={pw2} onChange={(e) => setPw2(e.target.value)} />
        </label>
        {error ? (
          <div className="text-sm text-ember-300" role="alert">
            {error} {/expired|invalid/i.test(error) ? <Link to="/forgot-password" className="underline">Request a new link</Link> : null}
          </div>
        ) : null}
        <Button type="submit" className="w-full" disabled={busy}>{busy ? 'Saving…' : 'Save password and sign in'}</Button>
        <p className="text-xs text-white/45">This signs you out on every other device.</p>
      </form>
    </Card>
  );
}

export function VerifyEmail() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const { refreshUser, isAuthenticated } = useAuth();
  const [state, setState] = useState({ status: token ? 'working' : 'missing' });
  const ran = useRef(false);
  useEffect(() => {
    if (!token || ran.current) return; // the link is single use: don't call twice in StrictMode
    ran.current = true;
    verifyEmail(token)
      .then((r) => {
        setState({ status: 'ok', email: r.email });
        refreshUser();
      })
      .catch((e) => setState({ status: 'error', error: e?.message }));
  }, [token, refreshUser]);
  return (
    <Card kicker="Account" title={state.status === 'ok' ? 'Email confirmed ✓' : 'Confirm your email'}>
      {state.status === 'working' ? <div className="flex items-center gap-3 text-white/60"><Spinner /> Checking your link…</div> : null}
      {state.status === 'ok' ? <p className="text-white/75">Thanks — <span className="font-semibold">{state.email}</span> is confirmed.</p> : null}
      {state.status === 'error' ? <p className="text-ember-300" role="alert">{state.error}</p> : null}
      {state.status === 'missing' ? <p className="text-white/70">Open the full link from your email.</p> : null}
      <Link to={isAuthenticated ? '/dashboard' : '/login'} className="mt-5 inline-block text-sm text-ember-300 underline underline-offset-4">{isAuthenticated ? 'Go to dashboard' : 'Log in'}</Link>
    </Card>
  );
}
