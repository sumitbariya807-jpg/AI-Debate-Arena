import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { fetchTopics } from '../api/topics';
import { createDebate } from '../api/debates';
import { createRoom, quickMatch } from '../api/rooms';
import { useAuth } from '../auth/AuthContext.jsx';
import { GlassCard } from '../components/GlassCard.jsx';
import { Button } from '../components/Button.jsx';
import { Input } from '../components/Input.jsx';
import { SectionHeader } from '../components/SectionHeader.jsx';
import { DebateSetupDialog } from '../components/DebateSetupDialog.jsx';
import { groupTopicsByCategory } from '../lib/categories';

export function TopicSelect() {
  const { isAuthenticated, role } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isAdmin = role === 'admin';

  const [topics, setTopics] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [q, setQ] = useState(() => searchParams.get('prefill') || '');
  const [showEmptyCategories, setShowEmptyCategories] = useState(false);
  const [setupTopic, setSetupTopic] = useState(null);
  const [quickBusy, setQuickBusy] = useState(false);
  const [quickError, setQuickError] = useState(null);

  // Quick match on any topic, straight from the page header.
  async function quickMatchAny() {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    setQuickBusy(true);
    setQuickError(null);
    try {
      const { room } = await quickMatch(null);
      navigate(`/room/${room.code}`);
    } catch (e) {
      setQuickError(e?.message || 'Could not start quick match');
      setQuickBusy(false);
    }
  }

  const loadTopics = useCallback(async (isMounted = () => true) => {
    setLoading(true);
    setLoadError(null);
    try {
      const ts = await fetchTopics();
      if (isMounted()) setTopics(Array.isArray(ts) ? ts : []);
    } catch (err) {
      if (isMounted()) setLoadError(err?.message || 'Failed to load topics');
    } finally {
      if (isMounted()) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    loadTopics(() => mounted);
    return () => {
      mounted = false;
    };
  }, [loadTopics]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return topics;
    return topics.filter((t) =>
      [t?.title, t?.category, t?.description].some((v) => String(v || '').toLowerCase().includes(s))
    );
  }, [topics, q]);

  const categoryView = useMemo(() => groupTopicsByCategory(filtered), [filtered]);
  const noTopics = !loading && !loadError && topics.length === 0;

  function openSetup(topic) {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    setSetupTopic(topic);
  }

  // Errors propagate to the dialog, which shows them.
  async function startDebate({ opponent, position, maxRounds, roundTimeLimitSec }) {
    if (opponent === 'random') {
      const { room } = await quickMatch(setupTopic._id);
      setSetupTopic(null);
      navigate(`/room/${room.code}`);
      return;
    }
    if (opponent === 'friend') {
      const room = await createRoom({ topicId: setupTopic._id, position, maxRounds, turnTimeLimitSec: roundTimeLimitSec });
      setSetupTopic(null);
      navigate(`/room/${room.code}`);
      return;
    }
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
          <div className="flex flex-col md:flex-row md:items-end gap-3">
            <div className="flex-1">
              <div className="text-sm font-semibold">Search topics</div>
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by title, category or description…" />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="ghost" onClick={() => setShowEmptyCategories((v) => !v)}>
                {showEmptyCategories ? 'Hide empty categories' : 'Show empty categories'}
              </Button>
              <Button variant="ghost" onClick={() => loadTopics()} disabled={loading}>
                🔄 Refresh
              </Button>
              <Button onClick={quickMatchAny} disabled={quickBusy} title="Debate the next player looking for a match, on any topic">
                {quickBusy ? 'Searching…' : '⚡ Quick match'}
              </Button>
              <Button variant="ghost" onClick={() => navigate(isAuthenticated ? '/join' : '/login')}>
                👥 Join a room
              </Button>
              {isAdmin ? <Button onClick={() => navigate('/admin')}>Manage topics</Button> : null}
            </div>
          </div>
          <div className="mt-3 text-xs text-white/60">
            {loading
              ? 'Loading topics…'
              : `${filtered.length} topic${filtered.length === 1 ? '' : 's'} ${q.trim() ? 'match your search' : 'available'}`}
            {!isAdmin && !loading ? ' · Can’t find a topic? Ask an admin to add it.' : null}
          </div>
          {quickError ? <div className="mt-2 text-sm text-red-200">{quickError}</div> : null}
        </GlassCard>
      </motion.div>

      {loadError ? (
        <GlassCard className="p-6 mb-6 border border-red-500/30 bg-red-500/10">
          <div className="text-sm text-red-100 font-semibold">Couldn’t load topics</div>
          <div className="mt-2 text-sm text-red-100/90">{loadError}</div>
          <Button className="mt-4" variant="ghost" onClick={() => loadTopics()}>
            Try again
          </Button>
        </GlassCard>
      ) : null}

      {noTopics ? (
        <GlassCard className="p-10 mb-6 text-center">
          <div className="text-6xl mb-4">🎤</div>
          <h2 className="text-2xl font-bold">No Debate Topics Yet</h2>
          {isAdmin ? (
            <>
              <p className="mt-3 text-white/60 max-w-lg mx-auto">
                Add topics in the Admin Panel, or load the starter set with <code className="text-white/80">npm run seed:topics</code> in the backend folder.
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
      ) : null}

      {!noTopics ? (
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
                    <div className="text-sm text-white/60">
                      {list.length} topic{list.length === 1 ? '' : 's'}
                    </div>
                  </div>

                  <div className="mt-4 grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {list.length ? (
                      list.map((t) => (
                        <GlassCard key={t._id} className="p-4 bg-white/5 border-white/10 flex flex-col">
                          <div className="text-xs text-neon-cyan/80 font-semibold">{t.category}</div>
                          <div className="mt-2 text-sm font-black leading-snug">{t.title}</div>
                          {t.description ? <div className="mt-2 text-xs text-white/65 leading-relaxed line-clamp-3">{t.description}</div> : null}
                          <div className="flex-1" />
                          <Button className="mt-4 w-full" onClick={() => openSetup(t)}>
                            ⚔️ Start Debate
                          </Button>
                        </GlassCard>
                      ))
                    ) : (
                      <div className="col-span-full text-center py-8">
                        <div className="text-3xl mb-2">📭</div>
                        <div className="font-semibold">No topics here yet</div>
                        <div className="text-sm text-white/60 mt-2">{q.trim() ? 'Try another search term.' : 'Check back later.'}</div>
                      </div>
                    )}
                  </div>
                </GlassCard>
              </motion.div>
            ))}
        </div>
      ) : null}

      {setupTopic ? <DebateSetupDialog topic={setupTopic} onCancel={() => setSetupTopic(null)} onStart={startDebate} /> : null}
    </div>
  );
}
