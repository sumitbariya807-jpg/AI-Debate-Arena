import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { fetchAdminTopics, fetchAdminStats, fetchAdminUsers } from '../api/admin';
import { createTopic, deleteTopic, updateTopic } from '../api/topics';
import { GlassCard } from '../components/GlassCard.jsx';
import { Input } from '../components/Input.jsx';
import { TextArea } from '../components/TextArea.jsx';
import { SectionHeader } from '../components/SectionHeader.jsx';
import { Button } from '../components/Button.jsx';
import { Toast } from '../components/Toast.jsx';
import { CATEGORIES, TOPIC_LIMITS, groupTopicsByCategory } from '../lib/categories';

const CUSTOM = '__custom__';
const selectClass =
  'w-full rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-sm outline-none text-white focus:border-neon-purple/40 focus:ring-1 focus:ring-neon-purple/20 transition';

function toFriendlyError(err, fallback) {
  if (err?.status === 401) return 'Login required. Please sign in again.';
  if (err?.status === 403) return 'Admin role required. Your account is not an admin.';
  const fieldErrors = err?.data?.details?.fieldErrors;
  if (fieldErrors) {
    const first = Object.entries(fieldErrors).find(([, v]) => v?.length);
    if (first) return `${first[0]}: ${first[1][0]}`;
  }
  return err?.message || fallback;
}

// Category picker: suggested + existing custom categories, or type a new one.
function CategoryField({ value, onChange, knownCategories, id }) {
  const isKnown = knownCategories.includes(value);
  const [custom, setCustom] = useState(!isKnown && value !== '');
  return (
    <div className="space-y-2">
      <select
        id={id}
        value={custom ? CUSTOM : value}
        onChange={(e) => {
          if (e.target.value === CUSTOM) {
            setCustom(true);
            onChange('');
          } else {
            setCustom(false);
            onChange(e.target.value);
          }
        }}
        className={selectClass}
      >
        {knownCategories.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
        <option value={CUSTOM}>Custom category…</option>
      </select>
      {custom ? (
        <Input value={value} maxLength={TOPIC_LIMITS.category.max} onChange={(e) => onChange(e.target.value)} placeholder="New category name" />
      ) : null}
    </div>
  );
}

function TopicForm({ initial, knownCategories, submitLabel, onSubmit, onCancel, idPrefix }) {
  const [category, setCategory] = useState(initial.category);
  const [title, setTitle] = useState(initial.title);
  const [description, setDescription] = useState(initial.description || '');
  const [saving, setSaving] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await onSubmit({ category: category.trim(), title: title.trim(), description: description.trim() });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div>
        <label htmlFor={`${idPrefix}-category`} className="block text-xs text-white/60 mb-1">
          Category
        </label>
        <CategoryField id={`${idPrefix}-category`} value={category} onChange={setCategory} knownCategories={knownCategories} />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-title`} className="block text-xs text-white/60 mb-1">
          Motion / title
        </label>
        <Input
          id={`${idPrefix}-title`}
          value={title}
          maxLength={TOPIC_LIMITS.title.max}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Should AI be regulated?"
        />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-description`} className="text-xs text-white/60 mb-1 flex justify-between">
          <span>Description (optional)</span>
          <span>
            {description.length}/{TOPIC_LIMITS.description.max}
          </span>
        </label>
        <TextArea
          id={`${idPrefix}-description`}
          className="h-24"
          value={description}
          maxLength={TOPIC_LIMITS.description.max}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Context or angles to consider. Shown to debaters and given to the AI opponent and judge."
        />
      </div>
      <div className="flex gap-2">
        <Button type="submit" className="flex-1" disabled={saving || title.trim().length < TOPIC_LIMITS.title.min || category.trim().length < TOPIC_LIMITS.category.min}>
          {saving ? 'Saving…' : submitLabel}
        </Button>
        {onCancel ? (
          <Button type="button" variant="ghost" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}

export function AdminPanel() {
  const [users, setUsers] = useState([]);
  const [topics, setTopics] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState(null);
  const [panelError, setPanelError] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [createKey, setCreateKey] = useState(0); // remounts the create form to clear it

  async function refresh() {
    setLoading(true);
    setPanelError(null);
    try {
      const [u, t, s] = await Promise.all([fetchAdminUsers(), fetchAdminTopics(), fetchAdminStats()]);
      setUsers(Array.isArray(u) ? u : []);
      setTopics(Array.isArray(t) ? t : []);
      setStats(s || null);
    } catch (err) {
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

  const grouped = useMemo(() => groupTopicsByCategory(topics), [topics]);
  const knownCategories = useMemo(() => grouped.map(([c]) => c).filter((c) => c !== 'Uncategorized'), [grouped]);
  const customCount = knownCategories.length - CATEGORIES.length;

  async function onCreate(values) {
    setMsg(null);
    try {
      const topic = await createTopic(values);
      setMsg({ type: 'success', text: `Topic created: ${topic.title}` });
      setCreateKey((k) => k + 1);
      await refresh();
    } catch (err) {
      setMsg({ type: 'error', text: toFriendlyError(err, 'Failed to create topic') });
    }
  }

  async function onUpdate(id, values) {
    setMsg(null);
    try {
      const topic = await updateTopic(id, values);
      setMsg({ type: 'success', text: `Topic updated: ${topic.title}` });
      setEditingId(null);
      await refresh();
    } catch (err) {
      setMsg({ type: 'error', text: toFriendlyError(err, 'Failed to update topic') });
    }
  }

  async function onDelete(topic) {
    // Existing debates keep their transcript; they just lose the topic link.
    if (!window.confirm(`Delete “${topic.title}”? Past debates on it will show no topic title.`)) return;
    setMsg(null);
    try {
      await deleteTopic(topic._id);
      setMsg({ type: 'success', text: 'Topic deleted' });
      await refresh();
    } catch (err) {
      setMsg({ type: 'error', text: toFriendlyError(err, 'Failed to delete topic') });
    }
  }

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
            <div className="mt-4">
              <TopicForm
                key={createKey}
                idPrefix="new-topic"
                initial={{ category: CATEGORIES[0], title: '', description: '' }}
                knownCategories={knownCategories}
                submitLabel="Add Topic"
                onSubmit={onCreate}
              />
            </div>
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
                  <div className="text-xs text-white/60">Completed debates</div>
                </div>

                <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
                  <div className="text-2xl mb-2">📚</div>
                  <div className="text-2xl font-black">{topics.length}</div>
                  <div className="text-xs text-white/60">Topics</div>
                </div>

                <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
                  <div className="text-2xl mb-2">👑</div>
                  <div className="text-2xl font-black">{users.filter((u) => u.role === 'admin').length}</div>
                  <div className="text-xs text-white/60">Admins</div>
                </div>
              </div>
            ) : (
              <div className="text-white/60">{loading ? 'Loading stats…' : '—'}</div>
            )}
          </GlassCard>
        </div>

        <div className="lg:col-span-2 space-y-4">
          <GlassCard className="p-5">
            <div className="flex items-baseline justify-between gap-3">
              <div className="text-sm font-bold">Manage Topics</div>
              <div className="text-xs text-white/60">
                {topics.length} topic{topics.length === 1 ? '' : 's'}
                {customCount > 0 ? ` · ${customCount} custom categor${customCount === 1 ? 'y' : 'ies'}` : ''}
              </div>
            </div>
            {loading && !topics.length ? (
              <div className="mt-3 text-white/60">Loading…</div>
            ) : (
              <div className="mt-4 space-y-5">
                {grouped.map(([cat, list]) => (
                  <div key={cat}>
                    <div className="text-xs font-semibold text-white/60 uppercase tracking-widest">
                      {cat}
                      {!CATEGORIES.includes(cat) ? <span className="ml-2 normal-case tracking-normal text-neon-purple/80">custom</span> : null}
                    </div>
                    <div className="mt-2 grid sm:grid-cols-2 gap-3">
                      {list.length ? (
                        list.map((t) => (
                          <motion.div key={t._id} layout className="rounded-2xl border border-white/10 bg-white/5 p-4">
                            {editingId === t._id ? (
                              <TopicForm
                                idPrefix={`edit-${t._id}`}
                                initial={t}
                                knownCategories={knownCategories}
                                submitLabel="Save"
                                onSubmit={(values) => onUpdate(t._id, values)}
                                onCancel={() => setEditingId(null)}
                              />
                            ) : (
                              <>
                                <div className="text-sm font-black">{t.title}</div>
                                {t.description ? <div className="mt-2 text-xs text-white/65 leading-relaxed line-clamp-3">{t.description}</div> : null}
                                <div className="mt-3 flex items-center justify-between gap-2">
                                  <div className="text-xs text-white/60">{new Date(t.createdAt).toLocaleDateString()}</div>
                                  <div className="flex gap-2">
                                    <button
                                      onClick={() => setEditingId(t._id)}
                                      className="rounded-xl px-3 py-2 text-xs bg-white/10 border border-white/15 hover:bg-white/15 transition"
                                    >
                                      Edit
                                    </button>
                                    <button
                                      onClick={() => onDelete(t)}
                                      className="rounded-xl px-3 py-2 text-xs bg-red-500/15 border border-red-500/30 text-red-100 hover:bg-red-500/25 transition"
                                    >
                                      Delete
                                    </button>
                                  </div>
                                </div>
                              </>
                            )}
                          </motion.div>
                        ))
                      ) : (
                        <div className="text-sm text-white/60">No topics.</div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </GlassCard>

          <GlassCard className="p-5">
            <div className="flex items-center justify-between">
              <div className="text-lg font-black">Users</div>

              <div className="px-3 py-1 rounded-xl bg-white/5 border border-white/10 text-xs">{users.length} Registered Users</div>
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
                      <td colSpan={4} className="py-8 text-white/60">
                        No users found.
                      </td>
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
