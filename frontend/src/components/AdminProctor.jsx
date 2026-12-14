import React, { useCallback, useEffect, useState } from 'react';
import { fetchProctorOverview, fetchUserProctorEvents, unblockUser } from '../api/proctor';
import { GlassCard } from './GlassCard.jsx';
import { Button } from './Button.jsx';

const when = (d) => new Date(d).toLocaleString();

export function AdminProctor({ onMessage }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [open, setOpen] = useState(null); // { userId, username, events }

  const load = useCallback(async () => {
    try { setData(await fetchProctorOverview()); setError(null); } catch (e) { setError(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function review(userId, username) {
    try { setOpen({ userId, username, events: await fetchUserProctorEvents(userId) }); } catch (e) { onMessage?.({ type: 'error', text: e.message }); }
  }
  async function unblock(u) {
    try {
      await unblockUser(u.id);
      onMessage?.({ type: 'success', text: `Unblocked ${u.username}.` });
      load();
    } catch (e) { onMessage?.({ type: 'error', text: e.message }); }
  }

  return (
    <GlassCard className="p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-lg font-black">Proctoring</div>
          <div className="text-xs text-white/55">{data ? `${data.maxWarnings} warnings per session; the next violation blocks the account. Snapshots are kept 30 days.` : 'Loading…'}</div>
        </div>
        <Button variant="ghost" onClick={load}>Refresh</Button>
      </div>
      {error ? <div className="mt-3 text-sm text-red-300">{error}</div> : null}

      <div className="mt-4 text-sm font-semibold">Blocked accounts ({data?.blocked.length ?? 0})</div>
      <div className="mt-2 space-y-2">
        {data?.blocked.length ? data.blocked.map((u) => (
          <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-500/30 bg-red-500/[0.06] px-4 py-3 text-sm">
            <div className="min-w-0">
              <div className="font-semibold">{u.username} <span className="text-white/50">{u.email}</span></div>
              <div className="text-xs text-white/60">{u.reason} · {when(u.blockedAt)}</div>
            </div>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => review(u.id, u.username)}>Review</Button>
              <Button onClick={() => unblock(u)}>Unblock</Button>
            </div>
          </div>
        )) : <div className="text-sm text-white/55">No blocked accounts.</div>}
      </div>

      <div className="mt-6 text-sm font-semibold">Recent violations</div>
      <div className="mt-2 max-h-72 overflow-y-auto">
        <table className="w-full text-sm">
          <tbody>
            {data?.recent.length ? data.recent.map((e) => (
              <tr key={e.id} className="border-t border-white/5">
                <td className="py-2 pr-3 font-semibold">{e.username}</td>
                <td className="py-2 pr-3 text-white/70">{e.label}</td>
                <td className="py-2 pr-3 capitalize text-white/60">{e.kind === 'room' ? 'live debate' : e.kind} · warning {e.strike}</td>
                <td className="py-2 pr-3 whitespace-nowrap text-white/50">{when(e.at)}</td>
                <td className="py-2 text-right">{e.userId ? <button className="text-xs underline text-white/70 hover:text-white" onClick={() => review(e.userId, e.username)}>Review</button> : null}</td>
              </tr>
            )) : <tr><td className="py-4 text-white/55">No violations yet.</td></tr>}
          </tbody>
        </table>
      </div>

      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/90 p-4" role="dialog" aria-modal="true" aria-label={`Proctoring for ${open.username}`}>
          <div className="max-h-[85vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-white/10 bg-ink-700 p-6">
            <div className="flex items-center justify-between">
              <div className="font-display text-xl font-semibold">{open.username} — last 30 days</div>
              <button className="text-white/60 hover:text-white" onClick={() => setOpen(null)} aria-label="Close">✕</button>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {open.events.map((e) => (
                <figure key={e._id} className={`overflow-hidden rounded-xl border ${e.type === 'snapshot' ? 'border-white/10' : 'border-ember-600/60'}`}>
                  {e.snapshot ? <img src={e.snapshot} alt={`${e.type} at ${when(e.createdAt)}`} className="block w-full" /> : <div className="flex h-24 items-center justify-center bg-white/5 text-xs text-white/40">no image</div>}
                  <figcaption className="px-2 py-1 text-[11px] text-white/70">{e.type === 'snapshot' ? 'snapshot' : `⚠ ${e.type.replace('_', ' ')} (#${e.strike})`} · {e.kind}<br />{when(e.createdAt)}</figcaption>
                </figure>
              ))}
              {!open.events.length ? <div className="col-span-full text-sm text-white/55">No proctoring records.</div> : null}
            </div>
          </div>
        </div>
      ) : null}
    </GlassCard>
  );
}
