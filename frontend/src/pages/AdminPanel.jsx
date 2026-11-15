import React, { useEffect, useMemo, useState } from 'react';
import { fetchAdminTopics, fetchAdminStats, fetchAdminUsers } from '../api/admin';
import { createTopic, deleteTopic } from '../api/topics';
import { GlassCard } from '../components/GlassCard.jsx';
import { Input } from '../components/Input.jsx';
import { SectionHeader } from '../components/SectionHeader.jsx';
import { Button } from '../components/Button.jsx';
import { Toast } from '../components/Toast.jsx';
import { motion } from 'framer-motion';

const CATEGORIES = ['Technology', 'Education', 'Business', 'Social Issues', 'Environment'];

export function AdminPanel() {
  const [users, setUsers] = useState([]);
  const [topics, setTopics] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  const [newCategory, setNewCategory] = useState(CATEGORIES[0]);
  const [newTitle, setNewTitle] = useState('');
  const [msg, setMsg] = useState(null);
  const [panelError, setPanelError] = useState(null);

  function toFriendlyError(err, fallback) {
    if (err?.status === 401) return 'Login required. Please sign in again.';
    if (err?.status === 403) return 'Admin role required. Your account is not an admin.';
    return err?.message || fallback;
  }

  async function refresh() {
    setLoading(true);
    setPanelError(null);
    try {
      const [u, t, s] = await Promise.all([fetchAdminUsers(), fetchAdminTopics(), fetchAdminStats()]);
      setUsers(Array.isArray(u) ? u : []);
      setTopics(Array.isArray(t) ? t : []);
      setStats(s || null);
    } catch (err) {
      console.error('[AdminPanel] refresh failed:', err);
      setUsers([]);
      setTopics([]);
      setStats(null);
      setPanelError(toFriendlyError(err, 'Failed to load admin panel data'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  async function onCreate(e) {
    e.preventDefault();
    setMsg(null);
    try {
      if (!newTitle.trim()) throw new Error('Title is required');
      const topic = await createTopic({ category: newCategory, title: newTitle.trim() });
      setNewTitle('');
      setMsg({ type: 'success', text: `Topic created: ${topic.title}` });
      await refresh();
    } catch (err) {
      console.error('[AdminPanel] create topic failed:', err);
      setMsg({ type: 'error', text: toFriendlyError(err, 'Failed to create topic') });
    }
  }

  async function onDelete(id) {
    setMsg(null);
    try {
      await deleteTopic(id);
      setMsg({ type: 'success', text: 'Topic deleted' });
      await refresh();
    } catch (err) {
      console.error('[AdminPanel] delete topic failed:', err);
      setMsg({ type: 'error', text: toFriendlyError(err, 'Failed to delete topic') });
    }
  }

  const grouped = useMemo(() => {
    const map = new Map();
    for (const c of CATEGORIES) map.set(c, []);
    for (const t of topics) {
      if (!map.has(t.category)) map.set(t.category, []);
      map.get(t.category).push(t);
    }
    return map;
  }, [topics]);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12">
      <SectionHeader kicker="Admin" title="Admin Panel" subtitle="Manage topics, view users, and inspect platform statistics." />

      {msg ? (
        <div className="mb-4">
          <Toast type={msg.type}>{msg.text}</Toast>
        </div>
      ) : null}

      {panelError ? (
        <div className="mb-4">
          <Toast type="error">{panelError}</Toast>
        </div>
      ) : null}

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-1 space-y-4">
          <GlassCard className="p-5">
            <div className="text-sm font-bold">Create Topic</div>
            <form onSubmit={onCreate} className="mt-4 space-y-3">
              <div>
                <div className="text-xs text-white/60 mb-1">Category</div>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-sm outline-none text-white focus:border-neon-purple/40 focus:ring-1 focus:ring-neon-purple/20 transition"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <div className="text-xs text-white/60 mb-1">Topic Title</div>
                <Input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="e.g. Should AI be regulated?" />
              </div>
              <Button type="submit" className="w-full">Add Topic</Button>
            </form>
          </GlassCard>

          <GlassCard className="p-5">
            <div className="text-lg font-black mb-4">Platform Statistics</div>

            {stats ? (
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
                  <div className="text-2xl mb-2">👥</div>
                  <div className="text-2xl font-black">{stats.totalUsers || 0}</div>
                  <div className="text-xs text-white/60">Users</div>
                </div>

                <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
                  <div className="text-2xl mb-2">⚔️</div>
                  <div className="text-2xl font-black">{stats.totalDebates || 0}</div>
                  <div className="text-xs text-white/60">Debates</div>
                </div>

                <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
                  <div className="text-2xl mb-2">📚</div>
                  <div className="text-2xl font-black">{topics.length}</div>
                  <div className="text-xs text-white/60">Topics</div>
                </div>

                <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
                  <div className="text-2xl mb-2">👑</div>
                  <div className="text-2xl font-black">
                    {users.filter(u => u.role === 'admin').length}
                  </div>
                  <div className="text-xs text-white/60">Admins</div>
                </div>
              </div>
            ) : (
              <div className="text-white/60">Loading stats...</div>
            )}
          </GlassCard>
        </div>

        <div className="lg:col-span-2 space-y-4">
          <GlassCard className="p-5">
            <div className="text-sm font-bold">Manage Topics</div>
            {loading ? (
              <div className="mt-3 text-white/60">Loading…</div>
            ) : (
              <div className="mt-4 space-y-4">
                {CATEGORIES.map((cat) => {
                  const list = grouped.get(cat) || [];
                  return (
                    <div key={cat}>
                      <div className="text-xs font-semibold text-white/60 uppercase tracking-widest">{cat}</div>
                      <div className="mt-2 grid sm:grid-cols-2 gap-3">
                        {list.length ? (
                          list.map((t) => (
                            <motion.div
                              key={t._id}
                              whileHover={{ y: -3 }}
                              className="rounded-2xl border border-white/10 bg-white/5 p-4"
                            >
                              <div className="text-sm font-black">{t.title}</div>
                              <div className="mt-3 flex items-center justify-between gap-2">
                                <div className="text-xs text-white/60">{new Date(t.createdAt).toLocaleDateString()}</div>
                                <button
                                  onClick={() => onDelete(t._id)}
                                  className="rounded-xl px-3 py-2 text-xs bg-red-500/15 border border-red-500/30 text-red-100 hover:bg-red-500/25 transition"
                                >
                                  Delete
                                </button>
                              </div>
                            </motion.div>
                          ))
                        ) : (
                          <div className="text-sm text-white/60">No topics.</div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </GlassCard>

          <GlassCard className="p-5">
            <div className="flex items-center justify-between">
              <div className="text-lg font-black">Users</div>

              <div className="px-3 py-1 rounded-xl bg-white/5 border border-white/10 text-xs">
                {users.length} Registered Users
              </div>
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-xs text-white/60 uppercase tracking-widest">
                    <th className="py-3 text-left">Username</th>
                    <th className="py-3 text-left">Email</th>
                    <th className="py-3 text-left">Role</th>
                    <th className="py-3 text-left">Joined</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u._id} className="border-t border-white/5">
                      <td className="py-4 text-white/90 font-semibold">{u.username}</td>
                      <td className="py-4 text-white/70">{u.email}</td>
                      <td className="py-4">
                        <span className={u.role === 'admin' ? 'text-neon-purple font-bold' : 'text-white/70 font-semibold'}>{u.role}</span>
                      </td>
                      <td className="py-4 text-white/60">{new Date(u.createdAt).toLocaleDateString()}</td>
                    </tr>
                  ))}
                  {!users.length && !loading ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-white/60">No users found.</td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </GlassCard>
        </div>
      </div>
    </div>
  );
}

