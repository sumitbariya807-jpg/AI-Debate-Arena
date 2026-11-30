import React, { useEffect, useState } from 'react';
import { apiFetch } from '../api/client';

/** Admin card: emails the app sent, or stored because no SMTP server is set. */
export function AdminOutbox() {
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(null);
  useEffect(() => {
    apiFetch('/api/admin/outbox?limit=20').then(setData).catch(() => setData({ emails: [], failed: true }));
  }, []);
  return (
    <div className="rounded-3xl border border-white/[0.08] p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="text-lg font-black">Email outbox</div>
        {data && !data.failed ? (
          <span className={`text-xs ${data.smtpConfigured ? 'text-sage-300' : 'text-ember-300'}`}>{data.smtpConfigured ? 'SMTP configured: emails are delivered' : 'No SMTP_URL: emails are only stored here'}</span>
        ) : null}
      </div>
      {!data ? (
        <div className="mt-3 text-sm text-white/50">Loading…</div>
      ) : data.failed ? (
        <div className="mt-3 text-sm text-ember-300">Could not load the outbox.</div>
      ) : !data.emails.length ? (
        <div className="mt-3 text-sm text-white/60">No emails yet.</div>
      ) : (
        <ul className="mt-3 divide-y divide-white/[0.06] text-sm">
          {data.emails.map((e) => (
            <li key={e._id} className="py-2">
              <button className="flex w-full items-start gap-3 text-left" onClick={() => setOpen(open === e._id ? null : e._id)} aria-expanded={open === e._id}>
                <span className="w-24 shrink-0 font-mono text-[11px] text-white/40">{new Date(e.createdAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                <span className="min-w-0 flex-1 truncate">{e.subject}</span>
                <span className="shrink-0 truncate text-xs text-white/50">{e.to}</span>
                <span className={`shrink-0 text-xs ${e.delivered === 'failed' ? 'text-ember-300' : 'text-white/40'}`}>{e.delivered}</span>
              </button>
              {open === e._id ? (
                <div className="mt-2 rounded-xl bg-white/[0.04] p-3 text-xs text-white/70">
                  <pre className="whitespace-pre-wrap font-mono">{e.text}</pre>
                  {e.link ? <a href={e.link} className="mt-2 inline-block break-all text-ember-300 underline">{e.link}</a> : null}
                  {e.error ? <div className="mt-2 text-ember-300">{e.error}</div> : null}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
