import React, { useCallback, useEffect, useState } from 'react';
import { fetchUserOverview, blockUserAdmin, deleteUserAdmin, setUserRole } from '../api/admin';
import { fetchUserProctorEvents, unblockUser } from '../api/proctor';
import { Button } from './Button.jsx';

const when = (d) => (d ? new Date(d).toLocaleString() : '—');
const cap = (s) => String(s || '').replace(/_/g, ' ');

function Section({ title, count, children }) {
  return (
    <section className="mt-6">
      <div className="flex items-baseline justify-between">
        <h3 className="text-sm font-semibold">{title}</h3>
        {count !== undefined ? <span className="text-xs text-white/50">{count} total</span> : null}
      </div>
      <div className="mt-2 overflow-x-auto rounded-2xl border border-white/10">{children}</div>
    </section>
  );
}

function Table({ rows, cols, empty }) {
  if (!rows.length) return <div className="px-4 py-3 text-sm text-white/50">{empty}</div>;
  return (
    <table className="w-full text-sm">
      <thead><tr className="text-left text-[11px] uppercase tracking-widest text-white/45">{cols.map((c) => <th key={c[0]} className="px-3 py-2 font-medium">{c[0]}</th>)}</tr></thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={r.id || r.code || i} className="border-t border-white/5">
            {cols.map((c) => <td key={c[0]} className="px-3 py-2 text-white/80 whitespace-nowrap">{c[1](r)}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Admin view of one user: profile, progress, all activity, proctoring, and account actions. */
export function AdminUserDetail({ userId, currentUserId, onClose, onChanged, onMessage }) {
  const [data, setData] = useState(null);
  const [snaps, setSnaps] = useState([]);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState('');

  const load = useCallback(async () => {
    try {
      const [o, ev] = await Promise.all([fetchUserOverview(userId), fetchUserProctorEvents(userId).catch(() => [])]);
      setData(o);
      setSnaps(ev.filter((e) => e.snapshot).slice(0, 12));
      setError(null);
    } catch (e) { setError(e.message); }
  }, [userId]);
  useEffect(() => { load(); }, [load]);

  async function act(fn, success) {
    setBusy(true);
    try { await fn(); onMessage?.({ type: 'success', text: success }); await load(); onChanged?.(); }
    catch (e) { onMessage?.({ type: 'error', text: e.message }); }
    finally { setBusy(false); }
  }

  const u = data?.user;
  const isSelf = u && String(u._id) === String(currentUserId);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/90 p-4 sm:p-8" role="dialog" aria-modal="true" aria-label={u ? `User ${u.username}` : 'User details'}>
      <div className="w-full max-w-5xl rounded-3xl border border-white/10 bg-ink-700 p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="label-mono">User</div>
            <h2 className="mt-1 font-display text-2xl font-semibold">
              {u ? (u.fullName || u.username) : 'Loading…'}
              {u?.blocked ? <span className="ml-3 align-middle rounded-full bg-red-500/20 px-3 py-1 text-xs font-semibold text-red-300">Blocked</span> : null}
              {u?.role === 'admin' ? <span className="ml-3 align-middle rounded-full bg-white/10 px-3 py-1 text-xs font-semibold">Admin</span> : null}
            </h2>
            {u ? <div className="mt-1 text-sm text-white/60">@{u.username} · {u.email} {u.emailVerified ? '· email confirmed' : '· email not confirmed'} · joined {new Date(u.createdAt).toLocaleDateString()}</div> : null}
          </div>
          <button className="text-2xl text-white/60 hover:text-white" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {error ? <div className="mt-4 text-sm text-red-300">{error}</div> : null}

        {u ? (
          <>
            {/* Account actions */}
            <div className="mt-5 flex flex-wrap gap-2">
              {u.blocked ? (
                <Button disabled={busy} onClick={() => act(() => unblockUser(u._id), `Unblocked ${u.username}.`)}>Unblock account</Button>
              ) : (
                <Button variant="danger" disabled={busy || isSelf} onClick={() => act(() => blockUserAdmin(u._id, 'Blocked by an administrator'), `Blocked ${u.username} from interviews, debates and tests.`)}>Block account</Button>
              )}
              {u.role === 'admin' ? (
                <Button variant="ghost" disabled={busy || isSelf} onClick={() => act(() => setUserRole(u._id, 'user'), `${u.username} is no longer an admin.`)}>Remove admin</Button>
              ) : (
                <Button variant="ghost" disabled={busy} onClick={() => act(() => setUserRole(u._id, 'admin'), `${u.username} is now an admin.`)}>Make admin</Button>
              )}
              {!isSelf && u.role !== 'admin' ? (
                <span className="ml-auto flex items-center gap-2">
                  <input value={confirmDelete} onChange={(e) => setConfirmDelete(e.target.value)} placeholder={`Type ${u.username} to delete`} aria-label="Type the username to confirm deletion" className="w-52 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-sm outline-none focus:border-red-400/60" />
                  <Button variant="danger" disabled={busy || confirmDelete !== u.username} onClick={() => act(() => deleteUserAdmin(u._id), `Deleted ${u.username} and all their data.`).then(onClose)}>Delete account</Button>
                </span>
              ) : null}
            </div>
            {u.blocked ? <div className="mt-3 rounded-2xl border border-red-500/30 bg-red-500/[0.06] px-4 py-3 text-sm text-red-200">Blocked {when(u.proctor.blockedAt)} — {u.proctor.blockedReason}</div> : null}

            {/* Progress */}
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
              {[
                ['XP', u.xp ?? 0], ['Live rating', u.elo ?? 1200], ['Streak', `${u.streak?.current ?? 0} (best ${u.streak?.best ?? 0})`],
                ['Badges', u.badges?.length ?? 0], ['AI debates won', `${u.stats?.aiWins ?? 0}/${u.stats?.aiDebates ?? 0}`], ['Exams passed', `${u.stats?.examPasses ?? 0}/${u.stats?.exams ?? 0}`],
                ['Interviews', u.stats?.interviews ?? 0], ['Quizzes', u.stats?.quizzes ?? 0], ['Coding solved', u.stats?.codingSolved ?? 0],
                ['Live debates won', `${u.stats?.hvhWins ?? 0}/${u.stats?.hvhDebates ?? 0}`], ['Best debate score', u.stats?.bestOverall ?? 0], ['Target role', u.targetRole || '—'],
              ].map(([k, v]) => (
                <div key={k} className="rounded-2xl bg-white/[0.04] px-3 py-2">
                  <div className="text-[11px] uppercase tracking-widest text-white/45">{k}</div>
                  <div className="mt-1 font-display text-lg">{v}</div>
                </div>
              ))}
            </div>

            <Section title="Debates vs AI" count={data.totals.debates}>
              <Table rows={data.debates} empty="No debates." cols={[['Topic', (r) => r.topic], ['Side', (r) => r.side], ['Status', (r) => cap(r.status)], ['Result', (r) => (r.winner ? (r.winner === 'user' ? 'Won' : r.winner === 'ai' ? 'Lost' : 'Draw') : '—')], ['Score', (r) => (r.overall ?? '—')], ['When', (r) => when(r.at)]]} />
            </Section>
            <Section title="Live debates (vs people)" count={data.totals.liveDebates}>
              <Table rows={data.liveDebates} empty="No live debates." cols={[['Room', (r) => r.code], ['Topic', (r) => r.topic], ['Opponent', (r) => r.opponent], ['Status', (r) => cap(r.status)], ['Winner', (r) => r.winner || '—'], ['When', (r) => when(r.at)]]} />
            </Section>
            <Section title="Mock interviews" count={data.totals.interviews}>
              <Table rows={data.interviews} empty="No interviews." cols={[['Role', (r) => r.role], ['Type', (r) => (r.category === 'hr' ? 'HR' : cap(r.category))], ['Status', (r) => cap(r.status)], ['Score', (r) => (r.overall !== null ? `${r.overall}/10` : '—')], ['When', (r) => when(r.at)]]} />
            </Section>
            <Section title="Mock exams" count={data.totals.exams}>
              <Table rows={data.exams} empty="No exams." cols={[['Exam', (r) => r.title], ['Status', (r) => cap(r.status)], ['Score', (r) => (r.score !== null ? `${r.score}/${r.maxScore}` : '—')], ['Result', (r) => (r.passed === null ? '—' : r.passed ? 'Pass' : 'Fail')], ['Tab switches', (r) => r.tabSwitches], ['When', (r) => when(r.at)]]} />
            </Section>
            <Section title="Aptitude practice" count={data.totals.quizzes}>
              <Table rows={data.quizzes} empty="No quizzes." cols={[['Mode', (r) => r.mode], ['Category', (r) => r.category], ['Score', (r) => (r.correct !== null ? `${r.correct}/${r.total}` : '—')], ['Status', (r) => cap(r.status)], ['When', (r) => when(r.at)]]} />
            </Section>
            <Section title="Coding submissions" count={data.totals.codeSubmissions}>
              <Table rows={data.code} empty="No submissions." cols={[['Problem', (r) => r.problem], ['Language', (r) => r.language], ['Verdict', (r) => cap(r.status)], ['Tests', (r) => `${r.passed}/${r.total}`], ['When', (r) => when(r.at)]]} />
            </Section>
            <Section title="Proctoring violations">
              <Table rows={data.violations} empty="No violations." cols={[['Activity', (r) => (r.kind === 'room' ? 'live debate' : r.kind)], ['What', (r) => cap(r.type)], ['Warning #', (r) => r.strike], ['When', (r) => when(r.at)]]} />
            </Section>
            {snaps.length ? (
              <section className="mt-6">
                <h3 className="text-sm font-semibold">Camera snapshots (last 30 days)</h3>
                <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {snaps.map((s) => (
                    <figure key={s._id} className={`overflow-hidden rounded-xl border ${s.type === 'snapshot' ? 'border-white/10' : 'border-ember-600/60'}`}>
                      <img src={s.snapshot} alt={`${cap(s.type)} at ${when(s.createdAt)}`} className="block w-full" />
                      <figcaption className="px-1.5 py-1 text-[10px] text-white/60">{s.type === 'snapshot' ? '' : '⚠ '}{cap(s.type)} · {new Date(s.createdAt).toLocaleTimeString()}</figcaption>
                    </figure>
                  ))}
                </div>
              </section>
            ) : null}
          </>
        ) : null}
      </div>
    </div>
  );
}
