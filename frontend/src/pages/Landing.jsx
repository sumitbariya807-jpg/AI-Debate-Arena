import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Link, useNavigate } from 'react-router-dom';
import { apiFetch } from '../api/client';
import { Button } from '../components/Button.jsx';
import { RollingNumber, BigTimer } from '../components/RollingNumber.jsx';
import { Reveal } from '../components/Reveal.jsx';
import { useAuth } from '../auth/AuthContext.jsx';

const FEATURES = [
  { k: '01', title: 'Aptitude practice', desc: 'Quantitative, logical, verbal, data interpretation and technical, by topic or mixed, with a daily challenge and worked explanations.', to: '/practice/aptitude' },
  { k: '02', title: 'Timed mock exams', desc: 'Placement-style papers with negative marking, a question palette, mark-for-review, auto-submit and proctoring.', to: '/practice/exams' },
  { k: '03', title: 'Coding round', desc: 'Solve problems in JavaScript, Python, C, C++ or Java. Run the samples, then submit against hidden tests.', to: '/practice/coding' },
  { k: '04', title: 'AI mock interviews', desc: 'Technical, behavioural and HR interviews for your role, with follow-up questions, résumé-based questions and scored feedback.', to: '/practice/interview' },
  { k: '05', title: 'A plan that adapts', desc: 'A day-by-day study plan built from your weakest topics, and a career-readiness score that shows what to work on next.', to: '/practice/plan' },
  { k: '06', title: 'Debate to speak better', desc: 'Argue against an AI or a real person and get judged on logic, evidence and clarity — the communication part of every interview.', to: '/topics' },
];

const STEPS = [
  { n: '01', title: 'Take today’s challenge', desc: 'Five quick questions across sections show where you stand.' },
  { n: '02', title: 'Get your study plan', desc: 'Weak topics first, a mock exam every week, coding and interviews in between.' },
  { n: '03', title: 'Practise under pressure', desc: 'Timed, negatively marked papers and a coding round with hidden tests.' },
  { n: '04', title: 'Rehearse the interview', desc: 'AI interviews for your target role, and debates to sharpen how you explain yourself.' },
];

// A small self-running mock of a mock exam for the hero.
function HeroPreview() {
  const [t, setT] = useState(17 * 60 + 42);
  const [pick, setPick] = useState(null);
  useEffect(() => {
    const id = setInterval(() => setT((s) => (s <= 1 ? 25 * 60 : s - 1)), 1000);
    const p = setTimeout(() => setPick(1), 1800);
    return () => {
      clearInterval(id);
      clearTimeout(p);
    };
  }, []);
  const palette = ['a', 'a', 'm', 'a', 'c', 'a', 'u', 'u', 'm', 'u'];
  return (
    <div className="relative rounded-[28px] bg-ink p-5 sm:p-6 text-white shadow-[0_40px_80px_-30px_rgba(36,12,5,0.7)] ring-1 ring-black/5" aria-hidden="true">
      <div className="flex items-center justify-between">
        <span className="label-mono">Campus placement mock · Q05 / 20</span>
        <span className="font-mono text-[11px] text-sage-300">● saved</span>
      </div>
      <div className="mt-3 text-[clamp(2.4rem,6.5vw,3.8rem)] leading-none">
        <BigTimer seconds={t} />
      </div>
      <div className="mt-4 rounded-2xl bg-white/[0.05] p-4">
        <div className="text-sm text-white/85">A train covers 180 km in 2.5 hours. What is its average speed?</div>
        <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
          {['64 km/h', '72 km/h', '70 km/h', '75 km/h'].map((o, i) => (
            <div key={o} className={`rounded-xl border px-3 py-2 transition ${pick === i ? 'border-ember-400 bg-ember-400 text-ink' : 'border-white/10 text-white/70'}`}>
              <span className="mr-2 font-mono text-[11px] opacity-60">{String.fromCharCode(65 + i)}</span>
              {o}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between gap-4">
        <div className="grid grid-cols-10 gap-1">
          {palette.map((p, i) => (
            <span key={i} className={`h-2 w-4 rounded-full ${i === 4 ? 'bg-ember-400' : p === 'a' ? 'bg-white/45' : p === 'm' ? 'bg-ember-600' : 'bg-white/10'}`} />
          ))}
        </div>
        <div className="text-right">
          <div className="font-mono text-[9px] uppercase tracking-widest text-white/45">Readiness</div>
          <div className="font-display text-lg">72 <span className="text-xs text-white/40">/ 100</span></div>
        </div>
      </div>
    </div>
  );
}

export function Landing() {
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();
  const [stats, setStats] = useState(null);

  useEffect(() => {
    apiFetch('/api/public/stats').then(setStats).catch(() => setStats(null));
  }, []);

  const start = () => navigate(isAuthenticated ? '/practice' : '/register');

  return (
    <div className="-mt-px">
      {/* HERO */}
      <section className="relative overflow-hidden bg-stone-100 text-ink grain">
        <div className="pointer-events-none absolute -top-40 -right-32 h-[520px] w-[520px] rounded-full bg-ember-300/70 blur-3xl animate-slow-pan" />
        <div className="pointer-events-none absolute -bottom-48 -left-24 h-[460px] w-[460px] rounded-full bg-ember-500/25 blur-3xl animate-slow-pan" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-24">
          <div className="lg:col-span-7">
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
              <span className="inline-flex items-center gap-2 rounded-full border border-ink/10 bg-white/60 px-3 py-1 font-mono text-[11px] uppercase tracking-[0.18em] text-ink/70">
                <span className="h-1.5 w-1.5 rounded-full bg-ember-600" />
                {isAuthenticated ? `Welcome back, ${user?.username || ''}` : 'Placement preparation, with AI'}
              </span>
            </motion.div>
            <h1 className="mt-6 font-display text-[clamp(2.4rem,6.2vw,5rem)] font-semibold leading-[0.98] tracking-tight text-balance">
              {['Practise the test.', 'Rehearse the interview.', 'Get placed.'].map((line, i) => (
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
            <motion.p className="mt-6 max-w-xl text-lg leading-relaxed text-ink/70" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5, duration: 0.6 }}>
              Aptitude practice, timed mock exams, a coding round and AI mock interviews in one place — with a study plan built from your own results, and debates to sharpen how you speak.
            </motion.p>
            <motion.div className="mt-8 flex flex-wrap gap-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.65 }}>
              <button onClick={start} className="rounded-full bg-ink px-6 py-3.5 text-sm font-semibold text-stone-100 transition hover:bg-ink-700 focus-ring">
                {isAuthenticated ? 'Continue preparing →' : 'Start preparing free →'}
              </button>
              <Link
                to={isAuthenticated ? '/practice/plan' : '/login'}
                className="rounded-full border border-ink/15 bg-white/50 px-6 py-3.5 text-sm font-semibold text-ink transition hover:bg-white focus-ring"
              >
                {isAuthenticated ? 'My study plan' : 'I have an account'}
              </Link>
            </motion.div>
          </div>
          <motion.div className="lg:col-span-5" initial={{ opacity: 0, y: 30, rotate: 1.5 }} animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ duration: 0.9, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}>
            <HeroPreview />
          </motion.div>
        </div>
      </section>

      {/* STATS: real counts from the question bank */}
      <section className="relative border-y border-white/[0.07] grid-lines">
        <div className="mx-auto grid max-w-7xl grid-cols-2 md:grid-cols-4 divide-x divide-white/[0.07] px-4 sm:px-6 lg:px-8">
          {[
            ['Practice questions', stats?.questions ?? 0],
            ['Coding problems', stats?.codingProblems ?? 0],
            ['Mock exam papers', stats?.mockExams ?? 0],
            ['Interview roles', stats?.interviewRoles ?? 0],
          ].map(([label, value]) => (
            <div key={label} className="py-10 pl-5 first:pl-0">
              <div className="label-mono">{label}</div>
              <div className="mt-3 text-5xl sm:text-6xl font-semibold leading-none">
                <RollingNumber value={value} format={(v) => String(v).padStart(2, '0')} />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* FEATURES */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <Reveal>
          <div className="label-mono text-ember-400/90">Everything for placement season</div>
          <h2 className="mt-3 max-w-3xl font-display text-3xl sm:text-4xl font-semibold leading-tight tracking-tight">
            Every round of the process.
            <span className="block text-white/45">Aptitude, coding, interview, communication.</span>
          </h2>
        </Reveal>
        <div className="mt-12 grid gap-px overflow-hidden rounded-3xl border border-white/[0.08] bg-white/[0.08] sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, i) => (
            <Reveal key={f.k} delay={i * 0.05} className="group bg-ink transition hover:bg-ink-800">
              <Link to={isAuthenticated ? f.to : '/register'} className="block h-full p-7 focus-ring">
                <div className="font-mono text-xs text-ember-400">{f.k}</div>
                <div className="mt-6 font-display text-xl font-semibold">{f.title}</div>
                <p className="mt-3 text-sm leading-relaxed text-white/60">{f.desc}</p>
              </Link>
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
              <span className="block text-white/45">Fifteen minutes a day.</span>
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
              Your first mock test
              <span className="block opacity-60">takes under a minute to start.</span>
            </h2>
            <Button variant="light" size="lg" onClick={start} className="bg-ink text-stone-100 border-ink hover:bg-ink-700">
              {isAuthenticated ? 'Go to practice' : 'Create free account'}
            </Button>
          </div>
          <p className="relative mt-6 text-sm text-ink/70">Free · export or delete your data any time · <Link to="/privacy" className="underline">Privacy</Link></p>
        </Reveal>
      </section>
    </div>
  );
}
