import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { changePassword, deleteAccount, downloadMyData, resendVerification } from '../api/account';
import { Button } from './Button.jsx';
import { Input } from './Input.jsx';

function Section({ title, children }) {
  return (
    <section className="border-t border-white/[0.06] pt-5 first:border-0 first:pt-0">
      <h3 className="font-semibold">{title}</h3>
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** Profile → Account & privacy: verification, password, sessions, export, deletion. */
export function AccountSettings() {
  const { user, logoutEverywhere, signedOut } = useAuth();
  const navigate = useNavigate();
  const [msg, setMsg] = useState(null);
  const [pw, setPw] = useState({ current: '', next: '' });
  const [del, setDel] = useState({ open: false, password: '', typed: '' });
  const [busy, setBusy] = useState(null);
  const say = (text, ok = true) => setMsg({ text, ok });

  async function run(key, fn) {
    setBusy(key);
    setMsg(null);
    try {
      await fn();
    } catch (e) {
      say(e?.message || 'Something went wrong', false);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-5 rounded-3xl border border-white/[0.08] p-6" aria-labelledby="account-title">
      <h2 id="account-title" className="label-mono">Account & privacy</h2>
      {msg ? <div className={`rounded-2xl px-4 py-3 text-sm ${msg.ok ? 'bg-sage-400/15 text-sage-300' : 'bg-ember-600/15 text-ember-300'}`} role="status">{msg.text}</div> : null}

      <Section title="Email">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span>{user?.email}</span>
          {user?.emailVerified ? (
            <span className="rounded-full bg-sage-400/15 px-2.5 py-1 text-xs text-sage-300">✓ Confirmed</span>
          ) : (
            <>
              <span className="rounded-full bg-ember-400/15 px-2.5 py-1 text-xs text-ember-300">Not confirmed</span>
              <Button size="sm" variant="ghost" disabled={busy === 'verify'} onClick={() => run('verify', async () => { await resendVerification(); say('We sent a new confirmation link to your email.'); })}>Resend link</Button>
            </>
          )}
        </div>
      </Section>

      <Section title="Change password">
        <form
          className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            run('pw', async () => {
              await changePassword(pw.current, pw.next);
              setPw({ current: '', next: '' });
              say('Password changed. Other devices have been signed out.');
            });
          }}
        >
          <label className="block"><span className="sr-only">Current password</span><Input type="password" autoComplete="current-password" required placeholder="Current password" value={pw.current} onChange={(e) => setPw((x) => ({ ...x, current: e.target.value }))} /></label>
          <label className="block"><span className="sr-only">New password</span><Input type="password" autoComplete="new-password" required minLength={8} placeholder="New password (8+ characters)" value={pw.next} onChange={(e) => setPw((x) => ({ ...x, next: e.target.value }))} /></label>
          <Button type="submit" disabled={busy === 'pw'}>{busy === 'pw' ? 'Saving…' : 'Change'}</Button>
        </form>
      </Section>

      <Section title="Sessions">
        <p className="text-sm text-white/60">Signed in on a shared or lost device? Sign out everywhere, including here.</p>
        <Button className="mt-3" size="sm" variant="ghost" disabled={busy === 'out'} onClick={() => run('out', async () => { navigate('/login', { replace: true }); await logoutEverywhere(); })}>Sign out everywhere</Button>
      </Section>

      <Section title="Your data">
        <p className="text-sm text-white/60">Download a copy of everything stored about you (JSON), or read how we use it in the <a href="/privacy" className="underline">Privacy Policy</a>.</p>
        <Button className="mt-3" size="sm" variant="ghost" disabled={busy === 'export'} onClick={() => run('export', async () => { await downloadMyData(); say('Your data download has started.'); })}>{busy === 'export' ? 'Preparing…' : 'Download my data'}</Button>
      </Section>

      <Section title="Delete account">
        {!del.open ? (
          <>
            <p className="text-sm text-white/60">Permanently deletes your account, debates, practice, exams, interviews, code and study plan. This can’t be undone.</p>
            <Button className="mt-3" size="sm" variant="danger" onClick={() => setDel((d) => ({ ...d, open: true }))}>Delete my account…</Button>
          </>
        ) : (
          <form
            className="space-y-3 rounded-2xl border border-ember-600/40 bg-ember-600/[0.06] p-4"
            onSubmit={(e) => {
              e.preventDefault();
              run('delete', async () => {
                await deleteAccount(del.password);
                signedOut('/'); // the profile guard then sends us home
                navigate('/', { replace: true });
              });
            }}
          >
            <p className="text-sm">This permanently deletes <b>@{user?.username}</b> and all its data. Type <b>DELETE</b> and enter your password to confirm.</p>
            <label className="block"><span className="sr-only">Type DELETE</span><Input value={del.typed} onChange={(e) => setDel((d) => ({ ...d, typed: e.target.value }))} placeholder="DELETE" autoComplete="off" /></label>
            <label className="block"><span className="sr-only">Password</span><Input type="password" autoComplete="current-password" value={del.password} onChange={(e) => setDel((d) => ({ ...d, password: e.target.value }))} placeholder="Your password" /></label>
            <div className="flex gap-2">
              <Button type="submit" variant="danger" disabled={del.typed !== 'DELETE' || !del.password || busy === 'delete'}>{busy === 'delete' ? 'Deleting…' : 'Permanently delete'}</Button>
              <Button type="button" variant="ghost" onClick={() => setDel({ open: false, password: '', typed: '' })}>Cancel</Button>
            </div>
          </form>
        )}
      </Section>
    </div>
  );
}
