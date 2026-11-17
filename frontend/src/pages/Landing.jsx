import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Link, useNavigate } from 'react-router-dom';
import { fetchTopics } from '../api/topics';
import { Button } from '../components/Button.jsx';
import { RollingNumber, BigTimer } from '../components/RollingNumber.jsx';
import { Reveal } from '../components/Reveal.jsx';
import { useAuth } from '../auth/AuthContext.jsx';

const FEATURES = [
  { k: '01', title: 'Debate the AI', desc: 'A Gemini-powered opponent argues the other side with the whole debate as context, round after timed round.' },
  { k: '02', title: 'Debate people', desc: 'Share a room code or hit Quick match. Live turns, presence and reconnection over WebSockets.' },
  { k: '03', title: 'Get judged', desc: 'Logic, evidence, persuasion, communication and rebuttal, scored 0–10 with written feedback.' },
  { k: '04', title: 'Practise for work', desc: 'Aptitude drills and mock interviews feed a career-readiness score you can actually move.' },
  { k: '05', title: 'Level up', desc: 'XP, streaks, badges and an Elo rating for live debates, on weekly and all-time boards.' },
  { k: '06', title: 'Know your style', desc: 'Debate DNA and a live communication coach show how you argue and what to fix next.' },
];

const STEPS = [
  { n: '01', title: 'Pick a motion', desc: 'Fifteen starter motions across five categories, or anything your admin adds.' },
  { n: '02', title: 'Choose your opponent', desc: 'The AI, a friend with a code, or a random player.' },
  { n: '03', title: 'Argue in rounds', desc: 'Timed turns. Miss one and it counts against you.' },
  { n: '04', title: 'Read the verdict', desc: 'Scores for both sides, a winner, and what to improve.' },
];

// A small self-running mock of the arena for the hero.
function HeroPreview() {
  const [t, setT] = useState(97);
  useEffect(() => {
    const id = setInterval(() => setT((s) => (s <= 1 ? 120 : s - 1)), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="relative rounded-[28px] bg-ink p-5 sm:p-6 text-white shadow-[0_40px_80px_-30px_rgba(36,12,5,0.7)] ring-1 ring-black/5">
      <div className="flex items-center justify-between">
        <span className="label-mono">Round 02 / 03</span>
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-sage-300">
          <span className="h-1.5 w-1.5 rounded-full bg-sage-400 animate-pulse-dot" /> LIVE
        </span>
      </div>
      <div className="mt-3 text-[clamp(2.6rem,7vw,4.2rem)] leading-none">
        <BigTimer seconds={t} />
      </div>
      <div className="mt-5 space-y-3">
        <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-ember-400 px-4 py-3 text-sm text-ink">
          Remote teams cut commuting by ~50 minutes a day, and that time goes back into focused work.
        </div>
        <div className="max-w-[85%] rounded-2xl rounded-bl-md bg-white/[0.07] px-4 py-3 text-sm text-white/85">
          Saved minutes aren’t saved trust. How do juniors learn without overhearing seniors?
        </div>
      </div>
      <div className="mt-5 grid grid-cols-5 gap-1.5">
        {[
          ['Logic', 7.8],
          ['Facts', 6.9],
          ['Persuasion', 8.1],
          ['Clarity', 7.4],
          ['Rebuttal', 6.6],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl bg-white/[0.05] p-2">
            <div className="font-mono text-[9px] uppercase tracking-widest text-white/45 truncate">{k}</div>
            <div className="mt-1 font-display text-sm">{v}</div>
            <div className="mt-1.5 h-1 rounded-full bg-white/10">
              <div className="h-full rounded-full bg-ember-400" style={{ width: `${v * 10}%` }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Landing() {
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();
  const [topics, setTopics] = useState([]);

  useEffect(() => {
    fetchTopics()
      .then((ts) => setTopics(Array.isArray(ts) ? ts : []))
      .catch(() => setTopics([]));
  }, []);

  const start = () => navigate(isAuthenticated ? '/topics' : '/register');
  const categories = new Set(topics.map((t) => t.category)).size;

  return (
    <div className="-mt-px">
      {/* HERO — cream, like the wellbeing reference */}
      <section className="relative overflow-hidden bg-stone-100 text-ink grain">
        <div className="pointer-events-none absolute -top-40 -right-32 h-[520px] w-[520px] rounded-full bg-ember-300/70 blur-3xl animate-slow-pan" />
        <div className="pointer-events-none absolute -bottom-48 -left-24 h-[460px] w-[460px] rounded-full bg-ember-500/25 blur-3xl animate-slow-pan" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-24">
          <div className="lg:col-span-7">
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
              <span className="inline-flex items-center gap-2 rounded-full border border-ink/10 bg-white/60 px-3 py-1 font-mono text-[11px] uppercase tracking-[0.18em] text-ink/70">
                <span className="h-1.5 w-1.5 rounded-full bg-ember-600" />
                {isAuthenticated ? `Welcome back, ${user?.username || 'debater'}` : 'Debate practice, reimagined'}
              </span>
            </motion.div>
            <h1 className="mt-6 font-display text-[clamp(2.4rem,6.2vw,5rem)] font-semibold leading-[0.98] tracking-tight text-balance">
              {['Argue better.', 'Think sharper.', 'Win on proof.'].map((line, i) => (
                <motion.span
                  key={line}
                  className="block"
                  initial={{ opacity: 0, y: 24 }}
                  animate={{ opacity: 1 - i * 0.28, y: 0 }}
                  transition={{ duration: 0.8, delay: 0.1 + i * 0.12, ease: [0.22, 1, 0.36, 1] }}
                >
                  {line}
                </motion.span>
              ))}
            </h1>
            <motion.p
              className="mt-6 max-w-xl text-lg leading-relaxed text-ink/70"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.5, duration: 0.6 }}
            >
              Debate an AI or a real person, get scored on five criteria by an impartial judge, and build the confidence to make your case anywhere.
            </motion.p>
            <motion.div className="mt-8 flex flex-wrap gap-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.65 }}>
              <button
                onClick={start}
                className="rounded-full bg-ink px-6 py-3.5 text-sm font-semibold text-stone-100 transition hover:bg-ink-700 focus-ring"
              >
                {isAuthenticated ? 'Enter the arena →' : 'Start debating free →'}
              </button>
              <Link
                to={isAuthenticated ? '/practice' : '/login'}
                className="rounded-full border border-ink/15 bg-white/50 px-6 py-3.5 text-sm font-semibold text-ink transition hover:bg-white focus-ring"
              >
                {isAuthenticated ? 'Practice zone' : 'I have an account'}
              </Link>
            </motion.div>
          </div>
          <motion.div
            className="lg:col-span-5"
            initial={{ opacity: 0, y: 30, rotate: 1.5 }}
            animate={{ opacity: 1, y: 0, rotate: 0 }}
            transition={{ duration: 0.9, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
            <HeroPreview />
          </motion.div>
        </div>
      </section>

      {/* STATS — dark band with rolling numbers, like the dashboard reference */}
      <section className="relative border-y border-white/[0.07] grid-lines">
        <div className="mx-auto grid max-w-7xl grid-cols-2 md:grid-cols-4 divide-x divide-white/[0.07] px-4 sm:px-6 lg:px-8">
          {[
            ['Motions', topics.length],
            ['Categories', categories],
            ['Criteria judged', 5],
            ['Ways to play', 3],
          ].map(([label, value]) => (
            <div key={label} className="py-10 pl-5 first:pl-0">
              <div className="label-mono">{label}</div>
              <div className="mt-3 text-5xl sm:text-6xl font-semibold leading-none">
                <RollingNumber value={value} format={(v) => String(v).padStart(2, '0')} />
              </div>
            </div>
          ))}
        </div>
        {topics.length ? (
          <div className="overflow-hidden border-t border-white/[0.07] py-4" aria-hidden="true">
            <div className="flex w-max animate-ticker gap-10 whitespace-nowrap font-display text-sm text-white/40">
              {[...topics, ...topics].map((t, i) => (
                <span key={i} className="flex items-center gap-10">
                  {t.title}
                  <span className="text-ember-400">✦</span>
                </span>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      {/* FEATURES */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <Reveal>
          <div className="label-mono text-ember-400/90">What you get</div>
          <h2 className="mt-3 max-w-3xl font-display text-3xl sm:text-4xl font-semibold leading-tight tracking-tight">
            One arena for every kind of argument.
            <span className="block text-white/45">From quick drills to full live debates.</span>
          </h2>
        </Reveal>
        <div className="mt-12 grid gap-px overflow-hidden rounded-3xl border border-white/[0.08] bg-white/[0.08] sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, i) => (
            <Reveal key={f.k} delay={i * 0.05} className="group bg-ink p-7 transition hover:bg-ink-800">
              <div className="font-mono text-xs text-ember-400">{f.k}</div>
              <div className="mt-6 font-display text-xl font-semibold">{f.title}</div>
              <p className="mt-3 text-sm leading-relaxed text-white/60">{f.desc}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-12">
          <Reveal className="lg:col-span-4">
            <div className="label-mono text-ember-400/90">How it works</div>
            <h2 className="mt-3 font-display text-3xl font-semibold leading-tight tracking-tight">
              Four steps.
              <span className="block text-white/45">Every debate.</span>
            </h2>
          </Reveal>
          <ol className="grid gap-4 sm:grid-cols-2 lg:col-span-8">
            {STEPS.map((s, i) => (
              <Reveal as="li" key={s.n} delay={i * 0.06} className="rounded-3xl border border-white/[0.08] p-6">
                <div className="font-display text-4xl font-semibold text-white/15">{s.n}</div>
                <div className="mt-4 font-semibold">{s.title}</div>
                <p className="mt-1.5 text-sm text-white/60">{s.desc}</p>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-7xl px-4 pb-24 sm:px-6 lg:px-8">
        <Reveal className="relative overflow-hidden rounded-[32px] bg-ember-400 px-8 py-14 text-ink sm:px-14 grain">
          <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-ember-300 blur-2xl" />
          <div className="relative flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <h2 className="max-w-2xl font-display text-3xl sm:text-5xl font-semibold leading-[1.02] tracking-tight">
              Your next argument
              <span className="block opacity-60">starts in under a minute.</span>
            </h2>
            <Button variant="light" size="lg" onClick={start} className="bg-ink text-stone-100 border-ink hover:bg-ink-700">
              {isAuthenticated ? 'Pick a motion' : 'Create free account'}
            </Button>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
