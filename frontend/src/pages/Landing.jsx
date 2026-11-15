import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { fetchTopics } from '../api/topics';
import { SectionHeader } from '../components/SectionHeader.jsx';
import { GlassCard } from '../components/GlassCard.jsx';
import { Button } from '../components/Button.jsx';
import { Spinner } from '../components/Spinner.jsx';
import { useAuth } from '../auth/AuthContext.jsx';

function TopicPill({ title, category }) {
  return (
    <div className="flex items-center gap-2 px-3 py-2 rounded-2xl glass border border-white/10">
      <div className="h-2 w-2 rounded-full bg-neon-cyan/80 shadow-[0_0_18px_rgba(34,211,238,.55)]" />
      <div className="text-xs">
        <div className="font-semibold text-white/90">{title}</div>
        <div className="text-[11px] text-white/55">{category}</div>
      </div>
    </div>
  );
}

const featureItems = [
  {
    title: 'Real-time AI Debate',
    desc: 'WebSocket streaming AI responses for a live, engaging arena experience.',
    icon: '⚡',
  },
  {
    title: 'AI Judge Scoring',
    desc: 'Logic, facts, persuasiveness, communication and rebuttal—then a clear winner and feedback.',
    icon: '🏁',
  },
  {
    title: 'Analytics Dashboard',
    desc: 'Track wins, losses, win rate, and score momentum with Chart.js.',
    icon: '📈',
  },
  {
    title: 'Admin Control Plane',
    desc: 'Manage topics, view users, and inspect platform statistics.',
    icon: '🛡️',
  },
];

const howSteps = [
  { step: '01', title: 'Pick a category', desc: 'Choose Technology, Education, Business, Social Issues, or Environment.' },
  { step: '02', title: 'Enter the arena', desc: 'Submit an argument. The AI responds in a streamed rebuttal.' },
  { step: '03', title: 'Finalize the debate', desc: 'End the rounds, then receive judge results and updated history.' },
  { step: '04', title: 'Climb the leaderboard', desc: 'Your wins and score profile determine your rank.' },
];

function getDisplayName(user) {
  const fullName = user?.fullName ?? user?.name ?? '';
  const cleanedFullName = String(fullName).trim();
  if (cleanedFullName) return cleanedFullName;

  const username = user?.username ?? '';
  const cleanedUsername = String(username).trim();
  if (!cleanedUsername) return 'Debater';

  return cleanedUsername.charAt(0).toUpperCase() + cleanedUsername.slice(1);
}

export function Landing() {
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();
  const [topics, setTopics] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoading(true);
        const list = await fetchTopics();
        if (mounted) setTopics(list);
      } catch (e) {
        if (mounted) setErr(e?.message || 'Failed to load topics');
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const trending = useMemo(() => {
    const picks = topics.slice(0, 6);
    return picks;
  }, [topics]);

  const displayName = useMemo(() => getDisplayName(user), [user]);

  return (
    <div className="relative">
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-12">
        <div className="grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: 'easeOut' }}
              className="relative"
            >
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full glass border border-white/10 text-xs font-semibold">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-neon-cyan/70" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-neon-cyan/90" />
                </span>
                LIVE DEBATE ARENA • AI STREAMING • GLASS UI
              </div>

              <h1 className="mt-6 text-4xl sm:text-5xl lg:text-6xl font-black leading-tight">
                Debate an AI opponent.
                <span className="block mt-2 bg-gradient-to-r from-neon-cyan via-neon-purple to-neon-pink bg-clip-text text-transparent">
                  Get judged. Improve. Win.
                </span>
              </h1>

              <p className="mt-5 text-white/70 text-base sm:text-lg max-w-xl">
                {isAuthenticated && (
                  <div className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-300 font-medium">
                    👋 Welcome back, {displayName}
                  </div>
                )}
                AI Debate Arena is a startup-grade platform for structured arguments—built for real-time rebuttals, transparent scoring, and competitive leaderboard ranking.
              </p>

              <div className="mt-8 flex flex-col sm:flex-row gap-3">
                <Button
                  onClick={() =>
                    navigate(isAuthenticated ? '/topics' : '/register')
                  }
                >
                  {isAuthenticated ? 'Continue Debating' : 'Start Free'}
                </Button><Button variant="ghost" onClick={() => navigate('/topics')}>
                  Explore Topics
                </Button>
              </div>

              <div className="mt-8 grid sm:grid-cols-3 gap-3">
                {[
                  { label: 'Live Rounds', value: 'WebSocket' },
                  { label: 'Scoring', value: '0–10 Metrics' },
                  { label: 'UX', value: 'Glassmorphism' },
                ].map((x) => (
                  <GlassCard key={x.label} className="p-4">
                    <div className="text-xs text-white/55">{x.label}</div>
                    <div className="mt-2 text-sm font-semibold text-white/90">{x.value}</div>
                  </GlassCard>
                ))}
              </div>
            </motion.div>
          </div>

          <div className="lg:col-span-5">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: 'easeOut', delay: 0.1 }}
              className="relative"
            >
              <GlassCard className="p-5 sm:p-6 overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_10%,rgba(34,211,238,.25),transparent_40%),radial-gradient(circle_at_90%_30%,rgba(167,139,250,.18),transparent_40%),radial-gradient(circle_at_40%_90%,rgba(244,114,182,.12),transparent_40%)]" />
                <div className="relative">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs text-white/55">Today’s Arena</div>
                      <div className="text-lg font-bold">Trending Debates</div>
                    </div>
                    <div className="px-3 py-1 rounded-full glass border border-white/10 text-xs font-semibold text-white/80">
                      v1.0
                    </div>
                  </div>

                  <div className="mt-5 space-y-3">
                    {loading ? (
                      <div className="flex items-center justify-center py-8">
                        <Spinner />
                      </div>
                    ) : err ? (
                      <div className="text-sm text-red-200">{err}</div>
                    ) : trending.length ? (
                      trending.map((t) => <TopicPill key={t._id} title={t.title} category={t.category} />)
                    ) : (
                      <div className="text-center py-6">
                        <div className="text-4xl mb-3">🎤</div>
                        <div className="font-semibold">
                          No Debate Topics Available
                        </div>
                        <div className="text-sm text-white/60 mt-2">
                          Ask an admin to add topics or seed sample topics.
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="mt-6">
                    <Button
                      className="w-full"
                      onClick={() =>
                        navigate(isAuthenticated ? '/topics' : '/register')
                      }
                    >
                      {isAuthenticated ? 'Join Debate' : 'Register to Debate'}
                    </Button>
                    <div className="mt-3 text-xs text-white/55 text-center">
                      Glass UI • Dark Futuristic Theme • Mobile Responsive
                    </div>
                  </div>
                </div>
              </GlassCard>
            </motion.div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mt-16">
        <SectionHeader
          kicker="FEATURES"
          title="Built for speed, clarity, and competitive debates"
          subtitle="A SaaS-grade interface designed to keep users in flow: argument → rebuttal → scoring → next round."
        />

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {featureItems.map((f, idx) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.45, delay: idx * 0.05 }}
            >
              <GlassCard className="p-5 h-full hover:bg-white/5 transition">
                <div className="text-2xl">{f.icon}</div>
                <div className="mt-3 text-base font-bold">{f.title}</div>
                <div className="mt-2 text-sm text-white/65">{f.desc}</div>
              </GlassCard>
            </motion.div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mt-16">
        <SectionHeader
          kicker="HOW IT WORKS"
          title="From your first argument to your ranked victory"
          subtitle="Four steps to start debating in seconds—and keep improving with every round."
        />

        <div className="grid sm:grid-cols-2 gap-4 lg:grid-cols-4">
          {howSteps.map((s, idx) => (
            <motion.div
              key={s.step}
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.45, delay: idx * 0.06 }}
            >
              <GlassCard className="p-5">
                <div className="text-xs font-semibold text-neon-cyan/80">{s.step}</div>
                <div className="mt-2 text-base font-bold">{s.title}</div>
                <div className="mt-2 text-sm text-white/65">{s.desc}</div>
              </GlassCard>
            </motion.div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mt-16">
        <div className="grid lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-7">
            <GlassCard className="p-6 h-full">
              <div className="text-xs font-semibold text-neon-purple/80 uppercase tracking-widest">TRENDING TOPICS</div>
              <div className="mt-2 text-2xl font-bold">What the arena is debating right now</div>
              <div className="mt-2 text-sm text-white/65">Topics update from backend. Add more topics in Admin.</div>

              <div className="mt-5 grid sm:grid-cols-2 gap-3">
                {trending.length ? (
                  trending.map((t) => (
                    <div
                      key={t._id}
                      className="p-4 rounded-2xl bg-white/5 border border-white/10"
                    >
                      <div className="text-xs text-white/55">{t.category}</div>
                      <div className="mt-1 text-sm font-semibold text-white/90 line-clamp-2">
                        {t.title}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="col-span-2 text-center py-6">
                    <div className="text-4xl mb-2">🔥</div>

                    <div className="font-semibold text-white">
                      No Trending Topics Yet
                    </div>

                    <div className="text-sm text-white/60 mt-2">
                      Add debate topics from the admin panel.
                    </div>
                  </div>
                )}
              </div>
            </GlassCard>
          </div>

          <div className="lg:col-span-5">
            <GlassCard className="p-6 h-full relative overflow-hidden">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(34,211,238,.22),transparent_45%),radial-gradient(circle_at_80%_70%,rgba(244,114,182,.18),transparent_45%)]" />
              <div className="relative">
                <div className="text-xs font-semibold text-neon-cyan/80 uppercase tracking-widest">CTA</div>
                <div className="mt-2 text-2xl font-bold">Ready to spar?</div>
                <div className="mt-2 text-sm text-white/65">Sign up and enter the arena with streamed rebuttals.</div>

                <div className="mt-6 grid gap-3">
                  {!isAuthenticated ? (
                    <>
                      <Button
                        className="w-full"
                        onClick={() => navigate('/register')}
                      >
                        Create Account
                      </Button>

                      <Button
                        variant="ghost"
                        className="w-full"
                        onClick={() => navigate('/login')}
                      >
                        Sign In
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        className="w-full"
                        onClick={() => navigate('/topics')}
                      >
                        Continue Debating
                      </Button>

                      <Button
                        variant="ghost"
                        className="w-full"
                        onClick={() => navigate('/dashboard')}
                      >
                        Go To Dashboard
                      </Button>
                    </>
                  )}
                </div>

                <div className="mt-6 text-xs text-white/55">
                  By continuing, you agree to platform rules and community standards.
                </div>
              </div>
            </GlassCard>
          </div>
        </div>
      </section>
    </div>
  );
}

