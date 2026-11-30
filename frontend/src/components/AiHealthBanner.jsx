import React, { useEffect, useState } from 'react';
import { apiFetch } from '../api/client';

const TONE = {
  ok: 'border-sage-400/30 bg-sage-400/[0.08] text-sage-300',
  unknown: 'border-white/10 bg-white/[0.03] text-white/70',
  not_configured: 'border-ember-400/30 bg-ember-400/[0.08] text-ember-300',
  degraded: 'border-ember-400/40 bg-ember-400/[0.1] text-ember-300',
  down: 'border-ember-600/50 bg-ember-600/[0.15] text-ember-300',
};
const LABEL = { ok: 'AI healthy', unknown: 'AI: no calls yet', not_configured: 'AI not configured', degraded: 'AI degraded', down: 'AI down' };

/** Admin: live Gemini status, so silent fallbacks get noticed. */
export function AiHealthBanner() {
  const [h, setH] = useState(null);
  useEffect(() => {
    const load = () => apiFetch('/api/admin/ai-health').then(setH).catch(() => {});
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, []);
  if (!h) return null;
  return (
    <div className={`mb-6 flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-3 text-sm ${TONE[h.status] || TONE.unknown}`} role="status">
      <span className="font-semibold">{LABEL[h.status] || h.status}</span>
      <span className="flex-1 text-white/75">{h.message}</span>
      {h.model ? <span className="font-mono text-xs text-white/50">{h.model}</span> : null}
      {h.failureRate !== null && h.failureRate !== undefined ? <span className="font-mono text-xs text-white/50">{h.failureRate}% failed · last {h.recent}</span> : null}
    </div>
  );
}
