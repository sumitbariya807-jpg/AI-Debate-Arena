import React, { useCallback, useEffect, useState } from 'react';
import { fetchAdminUsers, setUserRole } from '../api/admin';
import { GlassCard } from './GlassCard.jsx';
import { Input } from './Input.jsx';
import { Button } from './Button.jsx';
import { AdminUserDetail } from './AdminUserDetail.jsx';

const PAGE_SIZE = 20;

/**
 * Searchable, paginated user list with role management.
 * `currentUserId` disables self-demotion in the UI (the server enforces it too).
 */
export function AdminUsers({ currentUserId, onMessage, onRolesChanged }) {
  const [viewId, setViewId] = useState(null);
  const [q, setQ] = useState('');
  const [query, setQuery] = useState(''); // debounced copy of q
  const [role, setRole] = useState('all');
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ users: [], total: 0, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busyId, setBusyId] = useState(null);

  // Debounce typing so we don't query on every keystroke
  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(q);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await fetchAdminUsers({ q: query, role, page, limit: PAGE_SIZE }));
    } catch (err) {
      setError(err?.message || 'Failed to load users');
    } finally {
      setLoading(false);
    }
  }, [query, role, page]);

  useEffect(() => {
    load();
  }, [load]);

  async function changeRole(u, nextRole) {
    const verb = nextRole === 'admin' ? 'Make' : 'Remove';
    const text =
      nextRole === 'admin'
        ? `Make ${u.username} an admin? They will be able to manage topics and users.`
        : `Remove admin rights from ${u.username}?`;
    if (!window.confirm(text)) return;
    setBusyId(u._id);
    try {
      await setUserRole(u._id, nextRole);
      onMessage?.({ type: 'success', text: `${verb === 'Make' ? 'Promoted' : 'Demoted'} ${u.username} to ${nextRole}.` });
      await load();
      onRolesChanged?.();
    } catch (err) {
      onMessage?.({ type: 'error', text: err?.message || 'Failed to change role' });
    } finally {
      setBusyId(null);
    }
  }

  const from = data.total ? (page - 1) * PAGE_SIZE + 1 : 0;
  const to = Math.min(page * PAGE_SIZE, data.total);

  return (
    <GlassCard className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-lg font-black">Users</div>
        <div className="px-3 py-1 rounded-xl bg-white/5 border border-white/10 text-xs">
          {data.total} {query || role !== 'all' ? 'matching' : 'registered'} user{data.total === 1 ? '' : 's'}
        </div>
      </div>

      <div className="mt-4 flex flex-col sm:flex-row gap-3">
        <div className="flex-1">
          <label htmlFor="user-search" className="sr-only">
            Search users
          </label>
          <Input id="user-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search username, email or name…" />
        </div>
        <label htmlFor="user-role-filter" className="sr-only">
          Filter by role
        </label>
        <select
          id="user-role-filter"
          value={role}
          onChange={(e) => {
            setRole(e.target.value);
            setPage(1);
          }}
          className="rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-sm outline-none text-white"
        >
          <option value="all">All roles</option>
          <option value="admin">Admins</option>
          <option value="user">Users</option>
        </select>
      </div>

      {error ? <div className="mt-3 text-sm text-red-200">{error}</div> : null}

      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-white/60 uppercase tracking-widest">
              <th className="py-3 text-left">User</th>
              <th className="py-3 text-left">Role</th>
              <th className="py-3 text-left">Debates</th>
              <th className="py-3 text-left">Joined</th>
              <th className="py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className={loading ? 'opacity-60' : ''}>
            {data.users.map((u) => {
              const isSelf = u._id === currentUserId;
              return (
                <tr key={u._id} className="border-t border-white/5 align-top">
                  <td className="py-3 pr-3">
                    <div className="text-white/90 font-semibold">
                      {u.username}
                      {isSelf ? <span className="ml-2 text-xs text-white/50">(you)</span> : null}
                    </div>
                    <div className="text-xs text-white/60 break-all">{u.email}</div>
                  </td>
                  <td className="py-3 pr-3">
                    <span className={u.role === 'admin' ? 'text-neon-purple font-bold' : 'text-white/70 font-semibold'}>{u.role}</span>{u.proctor?.blockedAt ? <span className="ml-2 rounded-full bg-red-500/20 px-2 py-0.5 text-xs font-semibold text-red-300" title={u.proctor.blockedReason}>Blocked</span> : null}
                  </td>
                  <td className="py-3 pr-3 text-white/70">
                    {u.debates?.completed ?? 0}
                    <span className="text-white/40"> / {u.debates?.total ?? 0}</span>
                  </td>
                  <td className="py-3 pr-3 text-white/60 whitespace-nowrap">{new Date(u.createdAt).toLocaleDateString()}</td>
                  <td className="py-3 text-right">
                    <button onClick={() => setViewId(u._id)} className="mr-2 rounded-xl px-3 py-2 text-xs bg-white text-ink font-semibold hover:bg-white/90 transition whitespace-nowrap">View</button>
                    {u.role === 'admin' ? (
                      <button
                        onClick={() => changeRole(u, 'user')}
                        disabled={isSelf || busyId === u._id}
                        title={isSelf ? 'You can’t remove your own admin role' : undefined}
                        className="rounded-xl px-3 py-2 text-xs bg-white/10 border border-white/15 hover:bg-white/15 transition disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                      >
                        Remove admin
                      </button>
                    ) : (
                      <button
                        onClick={() => changeRole(u, 'admin')}
                        disabled={busyId === u._id}
                        className="rounded-xl px-3 py-2 text-xs bg-neon-purple/15 border border-neon-purple/30 hover:bg-neon-purple/25 transition disabled:opacity-40 whitespace-nowrap"
                      >
                        Make admin
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
            {!data.users.length && !loading ? (
              <tr>
                <td colSpan={5} className="py-8 text-white/60">
                  No users found.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      <div className="mt-1 text-xs text-white/50">Debates: completed / started.</div>

      <div className="mt-4 flex items-center justify-between gap-3">
        <div className="text-xs text-white/60">{data.total ? `Showing ${from}–${to} of ${data.total}` : ''}</div>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1 || loading}>
            Previous
          </Button>
          <Button variant="ghost" onClick={() => setPage((p) => Math.min(data.pages, p + 1))} disabled={page >= data.pages || loading}>
            Next
          </Button>
        </div>
      </div>
      {viewId ? <AdminUserDetail userId={viewId} currentUserId={currentUserId} onClose={() => setViewId(null)} onMessage={onMessage} onChanged={() => { load(); onRolesChanged?.(); }} /> : null}
    </GlassCard>
  );
}
