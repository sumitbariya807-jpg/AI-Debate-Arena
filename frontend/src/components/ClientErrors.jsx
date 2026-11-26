import React, { useEffect, useState } from 'react';
import { apiFetch } from '../api/client';

/** Admin card: the latest browser errors reported by users' sessions. */
export function ClientErrors() {
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(null);
  useEffect(() => {
    apiFetch('/api/admin/client-errors?limit=20').then(setData).catch(() => setData({ errors: [], last24h: 0, failed: true }));
  }, []);
  return (
    <div className="rounded-3xl border border-white/[0.08] p-5">
      <div className="flex items-baseline justify-between">
        <div className="text-lg font-black">Browser errors</div>
        {data ? <span className="text-xs text-white/50">{data.last24h} in the last 24 h</span> : null}
      </div>
      {!data ? (
        <div className="mt-3 text-sm text-white/50">Loading…</div>
      ) : data.failed ? (
        <div className="mt-3 text-sm text-ember-300">Could not load error reports.</div>
      ) : !data.errors.length ? (
        <div className="mt-3 text-sm text-white/60">No errors reported. 🎉</div>
      ) : (
        <ul className="mt-3 divide-y divide-white/[0.06] text-sm">
          {data.errors.map((e) => (
            <li key={e._id} className="py-2">
              <button className="flex w-full items-start gap-3 text-left" onClick={() => setOpen(open === e._id ? null : e._id)} aria-expanded={open === e._id}>
                <span className="w-24 shrink-0 font-mono text-[11px] text-white/40">{new Date(e.createdAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                <span className="min-w-0 flex-1 truncate">{e.message}</span>
                <span className="shrink-0 font-mono text-[11px] text-white/40">{e.path}</span>
              </button>
              {open === e._id ? <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded-xl bg-white/[0.04] p-3 font-mono text-[11px] text-white/60">{e.kind} · {e.userAgent}{'\n\n'}{e.stack || e.componentStack || '(no stack)'}</pre> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
