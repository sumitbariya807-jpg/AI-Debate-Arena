import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { fetchAdminTopics, fetchAdminStats } from '../api/admin';
import { useAuth } from '../auth/AuthContext.jsx';
import { AdminUsers } from '../components/AdminUsers.jsx';
import { ClientErrors } from '../components/ClientErrors.jsx';
import { AdminOutbox } from '../components/AdminOutbox.jsx';
import { AdminProctor } from '../components/AdminProctor.jsx';
import { AiHealthBanner } from '../components/AiHealthBanner.jsx';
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

const FALLBACK_REASON_LABELS = {
  not_configured: 'no API key',
  no_arguments: 'all rounds missed',
  invalid_output: 'unusable AI output',
  rate_limited: 'rate limited',
  timeout: 'timed out',
  unavailable: 'service unavailable',
  auth: 'API key rejected',
  config: 'bad model / request',
  blocked: 'blocked by safety filter',
  empty: 'empty reply',
  unknown: 'unknown error',
};

function AiHealth({ ai }) {
  if (!ai) return null;
  const replies = (ai.opponentReplies?.gemini || 0) + (ai.opponentReplies?.mock || 0);
  const live = ai.liveSinceRestart || {};
  const liveFailures = Object.entries(live.failures || {}).filter(([, n]) => n > 0);
  const reasons = Object.entries(ai.judgeFallbackReasons || {});
  return (
    <GlassCard className="p-5">
      <div className="flex items-baseline justify-between gap-3">
        <div className="text-lg font-black">AI Health</div>
        <span
          className={`rounded-full px-3 py-1 text-xs border ${
            ai.configured ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-100' : 'border-amber-400/30 bg-amber-500/10 text-amber-100'
          }`}
        >
          {ai.configured ? `Gemini on · ${ai.model}` : 'No API key: offline fallbacks'}
        </span>
      </div>
      <dl className="mt-4 space-y-3 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-white/60">Opponent replies (all time)</dt>
          <dd className="text-right">
            {ai.opponentReplies?.gemini || 0} AI · {ai.opponentReplies?.mock || 0} offline
            {replies ? <span className="text-white/50"> ({Math.round(((ai.opponentReplies?.mock || 0) / replies) * 100)}% fallback)</span> : null}
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-white/60">Debates judged</dt>
          <dd className="text-right">
            {ai.judged?.gemini || 0} AI · {ai.judged?.heuristic || 0} heuristic
          </dd>
        </div>
        {reasons.length ? (
          <div>
            <dt className="text-white/60">Why the judge fell back</dt>
            <dd className="mt-1 flex flex-wrap gap-2">
              {reasons.map(([k, n]) => (
                <span key={k} className="rounded-lg bg-white/5 border border-white/10 px-2 py-1 text-xs">
                  {FALLBACK_REASON_LABELS[k] || k}: {n}
                </span>
              ))}
            </dd>
          </div>
        ) : null}
        <div className="pt-3 border-t border-white/10">
          <dt className="text-white/60">
            Gemini API calls since restart
            {live.serverStartedAt ? <span className="text-white/40"> ({new Date(live.serverStartedAt).toLocaleString()})</span> : null}
          </dt>
          <dd className="mt-1">
            {live.calls || 0} attempts · {live.successes || 0} OK
            {liveFailures.length ? (
              <div className="mt-1 flex flex-wrap gap-2">
                {liveFailures.map(([k, n]) => (
                  <span key={k} className="rounded-lg bg-red-500/10 border border-red-500/30 px-2 py-1 text-xs text-red-100">
                    {FALLBACK_REASON_LABELS[k] || k}: {n}
                  </span>
                ))}
              </div>
            ) : null}
            {live.lastErrorAt ? (
              <div className="mt-1 text-xs text-white/50">
                Last error: {FALLBACK_REASON_LABELS[live.lastErrorKind] || live.lastErrorKind} at {new Date(live.lastErrorAt).toLocaleString()}
              </div>
            ) : null}
          </dd>
        </div>
      </dl>
    </GlassCard>
  );
}

export function AdminPanel() {
  const { user } = useAuth();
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
      const [t, s] = await Promise.all([fetchAdminTopics(), fetchAdminStats()]);
      setTopics(Array.isArray(t) ? t : []);
      setStats(s || null);
    } catch (err) {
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
      <AiHealthBanner />
      <SectionHeader kicker="Admin" title="Admin Panel" subtitle="Full control: every user and their activity, blocking and unblocking, roles, topics, assessments and platform health." actions={<Link to="/admin/assessments"><Button>Assessments admin →</Button></Link>} />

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
                  <div className="text-2xl font-black">{stats.totalTopics ?? topics.length}</div>
                  <div className="text-xs text-white/60">Topics</div>
                </div>

                <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
                  <div className="text-2xl mb-2">👑</div>
                  <div className="text-2xl font-black">{stats.admins ?? 0}</div>
                  <div className="text-xs text-white/60">Admins</div>
                </div>

                <div className="col-span-2 rounded-2xl bg-white/5 border border-white/10 p-4 flex items-center justify-between">
                  <div className="text-xs text-white/60">Debates in progress</div>
                  <div className="text-xl font-black">{stats.activeDebates ?? 0}</div>
                </div>
                {stats.activity ? (
                  <div className="col-span-2 grid grid-cols-2 gap-2 text-sm">
                    {[
                      ['Active today', stats.activity.activeToday],
                      ['New users (7 days)', stats.activity.newUsersWeek],
                      ['Interviews done', stats.activity.interviews],
                      ['Live debates', stats.activity.liveDebates],
                      ['Mock exams', `${stats.activity.exams} (${stats.activity.examPasses} passed)`],
                      ['Aptitude quizzes', stats.activity.quizzes],
                      ['Code submissions', `${stats.activity.codeSubmissions} (${stats.activity.codeAccepted} accepted)`],
                      ['Blocked accounts', stats.activity.blockedUsers],
                    ].map(([k, v]) => (
                      <div key={k} className={`rounded-xl border px-3 py-2 ${k === 'Blocked accounts' && v ? 'border-red-500/40 bg-red-500/[0.06]' : 'border-white/10 bg-white/[0.03]'}`}>
                        <div className="text-[11px] text-white/55">{k}</div>
                        <div className="font-black">{v}</div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="text-white/60">{loading ? 'Loading stats…' : '—'}</div>
            )}
          </GlassCard>

          <AiHealth ai={stats?.ai} />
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

          <AdminUsers currentUserId={user?._id} onMessage={setMsg} onRolesChanged={refresh} />
          <ClientErrors />
          <AdminProctor onMessage={setMsg} />
          <AdminOutbox />
        </div>
      </div>
    </div>
  );
}
