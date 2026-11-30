import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { acceptTerms, resendVerification } from '../api/account';

// Banners shown under the header for signed-in users:
//  - accounts created before the Terms existed are asked to accept them once
//  - unconfirmed emails get a reminder (dismissible for this visit)
export function AccountNotices() {
  const { user, isAuthenticated, refreshUser } = useAuth();
  const [hideVerify, setHideVerify] = useState(false);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!isAuthenticated || !user) return null;

  if (!user.termsAcceptedAt) {
    return (
      <div className="border-b border-ember-400/30 bg-ember-400/[0.08]" role="region" aria-label="Terms update">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3 text-sm sm:px-6 lg:px-8">
          <span className="flex-1">We’ve added <Link to="/terms" className="underline">Terms</Link> and a <Link to="/privacy" className="underline">Privacy Policy</Link>, including how AI features use Google Gemini. Please review and accept to continue.</span>
          <button
            className="rounded-full bg-ember-400 px-4 py-1.5 font-semibold text-ink focus-ring disabled:opacity-50"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await acceptTerms().catch(() => {});
              await refreshUser();
              setBusy(false);
            }}
          >
            I accept
          </button>
        </div>
      </div>
    );
  }

  if (!user.emailVerified && !hideVerify) {
    return (
      <div className="border-b border-white/10 bg-white/[0.03]" role="region" aria-label="Email confirmation">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-2.5 text-sm text-white/75 sm:px-6 lg:px-8">
          <span className="flex-1">{sent ? 'Sent! Check your inbox for the confirmation link.' : `Please confirm your email (${user.email}) so you can reset your password if you forget it.`}</span>
          {!sent ? (
            <button className="rounded-full border border-white/15 px-3 py-1 text-xs focus-ring" onClick={() => resendVerification().then(() => setSent(true)).catch(() => setSent(true))}>Resend link</button>
          ) : null}
          <button className="px-2 text-white/50 hover:text-white focus-ring" aria-label="Dismiss" onClick={() => setHideVerify(true)}>✕</button>
        </div>
      </div>
    );
  }
  return null;
}
