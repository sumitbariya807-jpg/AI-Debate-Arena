import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { createTopic, fetchTopics } from '../api/topics';
import { createDebate } from '../api/debates';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { API_BASE_URL } from '../lib/env';
import { GlassCard } from '../components/GlassCard.jsx';
import { Button } from '../components/Button.jsx';
import { Input } from '../components/Input.jsx';
import { SectionHeader } from '../components/SectionHeader.jsx';
import { DebateSetupDialog } from '../components/DebateSetupDialog.jsx';

const SHOW_DEBUG = import.meta.env.DEV;

const CATEGORIES = ['Technology', 'Education', 'Business', 'Social Issues', 'Environment'];
const CUSTOM_CATEGORY_VALUE = '__custom__';

function normalizeCategory(value) {
  return String(value || '').trim().toLowerCase();
}

function buildSeedTopics() {
  const now = Date.now();
  return [
    {
      _id: `seed-${now}-1`,
      category: 'Technology',
      title: 'Should AI assistants be mandatory in software teams?',
      createdAt: new Date().toISOString(),
      isLocal: true,
    },
    {
      _id: `seed-${now}-2`,
      category: 'Education',
      title: 'Should coding be compulsory in high school curriculum?',
      createdAt: new Date().toISOString(),
      isLocal: true,
    }
  ];
}

export function TopicSelect() {
  const { isAuthenticated, role } = useAuth();
  const navigate = useNavigate();
  const [topics, setTopics] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [loadError, setLoadError] = useState(null);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newCategory, setNewCategory] = useState(CATEGORIES[0]);
  const [customCategory, setCustomCategory] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [addMsg, setAddMsg] = useState(null);
  const [showEmptyCategories, setShowEmptyCategories] = useState(false);
  const [showDebug, setShowDebug] = useState(false);
  const [setupTopic, setSetupTopic] = useState(null);

  async function loadTopics() {
    setLoading(true);
    setLoadError(null);
    try {
      const ts = await fetchTopics();
      const safeTopics = Array.isArray(ts) ? ts : [];
      setTopics(safeTopics.length ? safeTopics : buildSeedTopics());
    } catch (err) {
      setTopics(buildSeedTopics());
      setLoadError(err?.message || 'Failed to load topics');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let mounted = true;
    (async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const ts = await fetchTopics();
        const safeTopics = Array.isArray(ts) ? ts : [];
        if (mounted) setTopics(safeTopics.length ? safeTopics : buildSeedTopics());
      } catch (err) {
        if (mounted) {
          setTopics(buildSeedTopics());
          setLoadError(err?.message || 'Failed to load topics');
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const prefill = params.get('prefill');
    if (prefill) setQ(prefill);
  }, []);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    const safeTopics = Array.isArray(topics) ? topics : [];
    return safeTopics.filter((t) => {
      const title = String(t?.title || '').toLowerCase();
      const category = String(t?.category || '').toLowerCase();
      if (!s) return true;
      return title.includes(s) || category.includes(s);
    });
  }, [topics, q]);

  const categoryView = useMemo(() => {
    const canonicalByNormalized = new Map(CATEGORIES.map((c) => [normalizeCategory(c), c]));
    const map = new Map();

    for (const canonical of CATEGORIES) {
      map.set(canonical, []);
    }

    for (const t of filtered) {
      const rawCategory = String(t?.category || '').trim();
      const normalized = normalizeCategory(rawCategory);
      const bucket = canonicalByNormalized.get(normalized) || rawCategory || 'Uncategorized';
      if (!map.has(bucket)) map.set(bucket, []);
      map.get(bucket).push(t);
    }

    const canonicalEntries = CATEGORIES
      .filter((c) => map.has(c))
      .map((category) => [category, map.get(category) || []]);

    const customEntries = Array.from(map.entries()).filter(([category]) => !CATEGORIES.includes(category));

    const sortItems = (list) => [...list].sort((a, b) => {
      const aTime = Date.parse(a?.createdAt || '') || 0;
      const bTime = Date.parse(b?.createdAt || '') || 0;
      return bTime - aTime;
    });

    return [...canonicalEntries, ...customEntries].map(([category, list]) => [category, sortItems(list)]);
  }, [filtered]);

  const noTopics = topics.length === 0 && !loading;

  async function onAddTopic(e) {
    e.preventDefault();
    setAddMsg(null);

    const title = newTitle.trim();
    const chosenCategory = newCategory === CUSTOM_CATEGORY_VALUE ? customCategory.trim() : newCategory;

    if (!chosenCategory) {
      setAddMsg({ type: 'error', text: 'Please select or enter a category.' });
      return;
    }

    if (!title) {
      setAddMsg({ type: 'error', text: 'Please enter a topic title.' });
      return;
    }

    if (role === 'admin') {
      try {
        await createTopic({ category: chosenCategory, title });
        setAddMsg({ type: 'success', text: 'Topic added successfully.' });
        setNewTitle('');
        setCustomCategory('');
        await loadTopics();
      } catch (err) {
        setAddMsg({ type: 'error', text: err?.message || 'Failed to add topic.' });
      }
      return;
    }

    const localTopic = {
      _id: `local-${Date.now()}`,
      category: chosenCategory,
      title,
      createdAt: new Date().toISOString(),
      isLocal: true,
    };
    setTopics((prev) => [localTopic, ...prev]);
    setNewTitle('');
    setCustomCategory('');
    setAddMsg({ type: 'success', text: 'Topic added on this page only. An admin needs to add it before it can be debated.' });
  }

  function openSetup(topic) {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    if (topic.isLocal) return; // not saved on the server; can't be debated yet
    setSetupTopic(topic);
  }

  // Errors propagate to the dialog, which shows them.
  async function startDebate({ position, maxRounds, roundTimeLimitSec }) {
    const debate = await createDebate({ topicId: setupTopic._id, position, maxRounds, roundTimeLimitSec });
    setSetupTopic(null);
    navigate(`/debate/${debate._id}`);
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12">
      <SectionHeader
        kicker="Choose your battleground"
        title="Start with a topic"
        subtitle="Pick a category and begin. Each debate is recorded with round history and judge results."
      />

      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="mb-6">
        <GlassCard className="p-4 sm:p-5">
          <div className="flex flex-col md:flex-row md:items-center gap-3">
            <div className="flex-1">
              <div className="text-sm font-semibold">Search topics</div>
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by title or category…" />
            </div>
            <div className="text-xs text-white/60">
              {loading
                ? 'Loading topics...'
                : filtered.length === 0
                  ? 'No topics found'
                  : `${filtered.length} topic${filtered.length === 1 ? '' : 's'} available`}
            </div>
          </div>
        </GlassCard>
      </motion.div>

      <GlassCard className="p-4 mb-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <div className="text-sm font-semibold">Can’t find your debate topic?</div>
            <div className="text-xs text-white/70 mt-1">Add your own topic and start debating immediately.</div>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            <Button onClick={() => setShowAddForm((v) => !v)}>
              {showAddForm ? 'Close Topic Form' : '➕ Add Your Topic'}
            </Button>
            <Button onClick={() => setShowEmptyCategories((v) => !v)}>
              {showEmptyCategories ? 'Hide Empty Categories' : 'Show Empty Categories'}
            </Button>
            <Button onClick={loadTopics}>🔄 Refresh Topics</Button>
            {SHOW_DEBUG ? (
              <Button onClick={() => setShowDebug((v) => !v)}>
                {showDebug ? 'Hide Debug' : 'Show Debug'}
              </Button>
            ) : null}
          </div>
        </div>

        {showAddForm ? (
          <form onSubmit={onAddTopic} className="mt-4 grid gap-3 md:grid-cols-[220px_1fr]">
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-sm outline-none text-white"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
              <option value={CUSTOM_CATEGORY_VALUE}>Custom category...</option>
            </select>

            <Input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. Should social media platforms verify all users?"
            />

            {newCategory === CUSTOM_CATEGORY_VALUE ? (
              <Input
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                placeholder="Enter custom category..."
              />
            ) : null}

            <div className="md:col-span-2">
              <Button type="submit">Save Topic</Button>
            </div>
          </form>
        ) : null}

        {addMsg ? (
          <div className={`mt-3 text-sm ${addMsg.type === 'error' ? 'text-red-300' : 'text-emerald-300'}`}>
            {addMsg.text}
          </div>
        ) : null}

        {SHOW_DEBUG && showDebug ? (
          <div className="mt-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-white/70">
            <div>Debug: API Base URL = {API_BASE_URL}</div>
            <div>Debug: fetched topics = {Array.isArray(topics) ? topics.length : 0}</div>
            <div>
              Debug: categories seen = {Array.from(new Set((Array.isArray(topics) ? topics : []).map((t) => String(t?.category || '').trim()).filter(Boolean))).join(', ') || 'none'}
            </div>
            {loadError ? <div className="text-red-300 mt-1">Debug: last fetch error = {loadError}</div> : null}
          </div>
        ) : null}
      </GlassCard>

      {loadError ? (
        <GlassCard className="p-6 mb-6 border border-red-500/30 bg-red-500/10">
          <div className="text-sm text-red-100 font-semibold">Failed to load topics</div>
          <div className="mt-2 text-sm text-red-100/90">{loadError}</div>
        </GlassCard>
      ) : null}

      {noTopics && (
        <GlassCard className="p-10 mb-6 text-center">
          <div className="text-6xl mb-4">🎤</div>
          <h2 className="text-2xl font-bold">No Debate Topics Yet</h2>
          {role === 'admin' ? (
            <>
              <p className="mt-3 text-white/60 max-w-lg mx-auto">
                No topics have been created yet. Add some from the Admin Panel.
              </p>
              <div className="mt-6">
                <Button onClick={() => navigate('/admin')}>Open Admin Panel</Button>
              </div>
            </>
          ) : (
            <p className="mt-3 text-white/60 max-w-lg mx-auto">
              No topics are available yet. Please check back once an admin has added some.
            </p>
          )}
        </GlassCard>
      )}

      <div className="space-y-6">
        {categoryView
          .filter(([, list]) => showEmptyCategories || list.length > 0)
          .map(([cat, list], idx) => (
            <motion.div key={cat} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: idx * 0.03 }}>
              <GlassCard className="p-5">
                <div className="flex items-baseline justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-white/60 uppercase tracking-widest">Category</div>
                    <div className="mt-1 text-xl font-black">{cat}</div>
                  </div>
                  <div className="text-sm text-white/60">{list.length} topics</div>
                </div>

                <div className="mt-4 grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {list.length ? (
                    list.slice(0, 9).map((t) => (
                      <GlassCard key={t._id} className="p-4 bg-white/5 border-white/10">
                        <div className="text-xs text-neon-cyan/80 font-semibold">{t.category}</div>
                        <div className="mt-2 text-sm font-black leading-snug">{t.title}</div>
                        {t.isLocal ? (
                          <>
                            <Button className="mt-4 w-full" disabled>
                              Not available yet
                            </Button>
                            <div className="mt-2 text-xs text-white/50">
                              This topic isn’t saved on the server. An admin needs to add it before it can be debated.
                            </div>
                          </>
                        ) : (
                          <Button className="mt-4 w-full" onClick={() => openSetup(t)}>
                            ⚔️ Start Debate
                          </Button>
                        )}
                      </GlassCard>
                    ))
                  ) : (
                    <div className="col-span-full text-center py-8">
                      <div className="text-3xl mb-2">📭</div>
                      <div className="font-semibold">No Topics Found</div>
                      <div className="text-sm text-white/60 mt-2">Try another search term or add new topics.</div>
                    </div>
                  )}
                </div>
              </GlassCard>
            </motion.div>
          ))}
      </div>

      {setupTopic ? (
        <DebateSetupDialog topic={setupTopic} onCancel={() => setSetupTopic(null)} onStart={startDebate} />
      ) : null}
    </div>
  );
}
