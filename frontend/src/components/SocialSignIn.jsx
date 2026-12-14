import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api/client';
import { API_BASE_URL } from '../lib/env';

const LABELS = { google: 'Google', microsoft: 'Microsoft' };

/**
 * "Continue with Google / Microsoft". Each button appears only when that
 * provider is configured on the server (GOOGLE_* / MICROSOFT_* variables).
 * The backend handles the whole sign-in and sends the user back signed in.
 */
export function SocialSignIn({ next = '/dashboard', mode = 'login' }) {
  const [providers, setProviders] = useState(null);
  useEffect(() => {
    apiFetch('/api/auth/providers').then(setProviders).catch(() => setProviders({}));
  }, []);
  const enabled = Object.keys(LABELS).filter((k) => providers?.[k]);
  if (!enabled.length) return null;

  return (
    <div className="space-y-3">
      {enabled.map((k) => (
        <a
          key={k}
          href={`${API_BASE_URL}/api/auth/oauth/${k}?next=${encodeURIComponent(next)}`}
          className="flex w-full items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/10 focus-ring"
        >
          Continue with {LABELS[k]}
        </a>
      ))}
      {mode === 'register' ? (
        <p className="text-center text-xs text-white/50">
          By continuing you agree to the <Link to="/terms" className="underline">Terms</Link> and <Link to="/privacy" className="underline">Privacy Policy</Link>.
        </p>
      ) : null}
      <div className="flex items-center gap-3 text-xs text-white/40" aria-hidden="true">
        <span className="h-px flex-1 bg-white/10" />or use your {mode === 'register' ? 'details' : 'password'}<span className="h-px flex-1 bg-white/10" />
      </div>
    </div>
  );
}
