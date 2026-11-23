import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { SectionHeader } from '../components/SectionHeader.jsx';
import { Reveal } from '../components/Reveal.jsx';
import { RollingNumber } from '../components/RollingNumber.jsx';
import { fetchCareer } from '../api/practice';
import { Meter } from '../components/Bits.jsx';

const TOOLS = [
  { to: '/practice/plan', k: '01', title: 'Study plan', desc: 'A day-by-day schedule built from your weakest topics, with a weekly mock exam.', cta: 'Open my plan' },
  { to: '/practice/aptitude', k: '02', title: 'Aptitude arena', desc: 'Daily challenge plus topic, random or timed practice across quant, logical, verbal, DI and technical.', cta: 'Practise' },
  { to: '/practice/exams', k: '03', title: 'Mock exams', desc: 'Timed, negatively-marked placement tests with a question palette, mark-for-review and auto-submit.', cta: 'Take an exam' },
  { to: '/practice/coding', k: '04', title: 'Coding round', desc: 'Solve problems in JavaScript or Python. Run the samples, then submit against hidden tests.', cta: 'Write code' },
  { to: '/practice/interview', k: '05', title: 'Mock interview', desc: 'Role-based technical, behavioural or HR interviews with follow-ups and résumé questions.', cta: 'Start interview' },
  { to: '/practice/exhibition', k: '06', title: 'AI vs AI', desc: 'Watch two AI debaters argue a motion, then see how the judge scores them. Learn by example.', cta: 'Watch a match' },
  { to: '/practice/fact-check', k: '07', title: 'Fact-check', desc: 'Paste an argument and see which claims need a source before you use them.', cta: 'Check claims' },
];

export function Practice() {
  const [career, setCareer] = useState(null);
  useEffect(() => {
    fetchCareer().then(setCareer).catch(() => setCareer(null));
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12">
      <SectionHeader kicker="Practice zone" title={['Train between debates.', 'Get career-ready.']} subtitle="Short, focused drills that feed your career-readiness score." />

      <div className="grid gap-4 lg:grid-cols-12">
        <Reveal className="lg:col-span-4">
          <div className="relative h-full overflow-hidden rounded-3xl bg-stone-100 p-6 text-ink grain">
            <div className="label-mono !text-ink/55">Career readiness</div>
            <div className="mt-4 text-7xl font-semibold leading-none">
              <RollingNumber value={career?.score ?? 0} />
              <span className="font-display text-2xl text-ink/40">/100</span>
            </div>
            <div className="mt-2 font-display text-lg">{career?.band || 'Loading…'}</div>
            <div className="mt-6 space-y-3 [&_*]:!text-ink [&_.bg-white\/\[0\.07\]]:!bg-ink/10">
              {(career?.parts || []).map((p) => (
                <Meter key={p.key} label={p.label} value={p.value} max={100} suffix="%" color="bg-ember-600" />
              ))}
            </div>
            <Link to="/dashboard" className="mt-6 inline-block text-sm font-semibold underline underline-offset-4">
              See full breakdown →
            </Link>
          </div>
        </Reveal>

        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-8">
          {TOOLS.map((t, i) => (
            <Reveal key={t.to} delay={i * 0.05}>
              <Link
                to={t.to}
                className="group flex h-full flex-col rounded-3xl border border-white/[0.08] bg-white/[0.02] p-6 transition hover:border-ember-400/40 hover:bg-white/[0.04] focus-ring"
              >
                <div className="font-mono text-xs text-ember-400">{t.k}</div>
                <div className="mt-5 font-display text-xl font-semibold">{t.title}</div>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-white/60">{t.desc}</p>
                <div className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-ember-300">
                  {t.cta} <span className="transition group-hover:translate-x-1">→</span>
                </div>
              </Link>
            </Reveal>
          ))}
        </div>
      </div>

      {career?.nextSteps?.length ? (
        <Reveal className="mt-6 rounded-3xl border border-white/[0.08] p-6">
          <div className="label-mono">Your next steps</div>
          <ul className="mt-4 grid gap-3 md:grid-cols-2">
            {career.nextSteps.map((s, i) => (
              <li key={i}>
                <Link to={s.to} className="flex items-start gap-3 rounded-2xl bg-white/[0.03] p-4 text-sm text-white/75 hover:bg-white/[0.06]">
                  <span className="font-mono text-ember-400">{String(i + 1).padStart(2, '0')}</span>
                  {s.text}
                </Link>
              </li>
            ))}
          </ul>
        </Reveal>
      ) : null}
    </div>
  );
}
