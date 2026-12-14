import React, { useEffect, useRef, useState } from 'react';
import { Proctored } from '../components/Proctored.jsx';
import { Link, useSearchParams } from 'react-router-dom';
import { fetchAptitudeCatalog, startQuiz, submitQuiz, quizHistory, fetchAnalytics } from '../api/practice';
import { SectionHeader } from '../components/SectionHeader.jsx';
import { Button } from '../components/Button.jsx';
import { BigTimer, RollingNumber } from '../components/RollingNumber.jsx';
import { Meter, Pill, EmptyState } from '../components/Bits.jsx';
import { QuestionCard, ReviewList } from '../components/QuestionRunner.jsx';

const MODES = [
  { key: 'topic', label: 'Topic-wise', hint: 'One topic, untimed' },
  { key: 'random', label: 'Random', hint: 'Mixed questions, untimed' },
  { key: 'timed', label: 'Timed', hint: '60 seconds per question' },
];
const chip = (on) => `rounded-full border px-4 py-2 text-sm transition focus-ring ${on ? 'border-ember-400 bg-ember-400 text-ink' : 'border-white/15 text-white/75 hover:bg-white/[0.06]'}`;

export function Aptitude() {
  const [catalog, setCatalog] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [history, setHistory] = useState([]);
  // Study-plan links prefill the builder: ?mode=topic&category=…&topic=…
  const [params] = useSearchParams();
  const initialMode = ['topic', 'random', 'timed'].includes(params.get('mode')) ? params.get('mode') : 'random';
  const [mode, setMode] = useState(initialMode);
  const [category, setCategory] = useState(params.get('category') || '');
  const [topic, setTopic] = useState(params.get('topic') || '');
  const [difficulty, setDifficulty] = useState('');
  const [count, setCount] = useState(10);

  const [quiz, setQuiz] = useState(null);
  const [answers, setAnswers] = useState([]);
  const [index, setIndex] = useState(0);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [now, setNow] = useState(Date.now());
  const startedRef = useRef(0);

  const loadMeta = () => {
    fetchAptitudeCatalog().then(setCatalog).catch((e) => setError(e?.message));
    fetchAnalytics().then(setAnalytics).catch(() => {});
    quizHistory().then(setHistory).catch(() => {});
  };
  useEffect(loadMeta, []);
  useEffect(() => {
    if (!quiz?.timeLimitSec || result) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [quiz, result]);

  const left = quiz?.timeLimitSec ? Math.max(0, quiz.timeLimitSec - Math.floor((now - startedRef.current) / 1000)) : null;
  const cat = catalog?.categories.find((c) => c.key === category);

  async function begin(opts) {
    setBusy(true);
    setError(null);
    try {
      const q = await startQuiz(opts);
      startedRef.current = Date.now();
      setNow(Date.now());
      setQuiz(q);
      setAnswers(q.questions.map(() => -1));
      setIndex(0);
      setResult(null);
    } catch (e) {
      setError(e?.message || 'Could not start');
    } finally {
      setBusy(false);
    }
  }

  async function finish() {
    setBusy(true);
    try {
      setResult(await submitQuiz(quiz.id, answers));
      loadMeta();
    } catch (e) {
      setError(e?.message || 'Could not submit');
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (quiz && !result && left === 0 && !busy) finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left]);

  // ---------------------------------------------------------- setup screen
  if (!quiz) {
    const daily = catalog?.daily;
    return (
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-12">
        <SectionHeader kicker="Smart aptitude preparation" title={['Practise by topic.', 'Improve where it counts.']} subtitle="Quantitative, logical, verbal, data interpretation and technical aptitude, with explanations for every question." />

        <div className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-8 space-y-4">
            {/* Daily challenge */}
            <div className="relative overflow-hidden rounded-3xl bg-stone-100 p-6 text-ink grain">
              <div className="label-mono !text-ink/55">Daily challenge · {daily?.date || '…'}</div>
              <div className="mt-2 font-display text-2xl font-semibold">5 questions. Same for everyone. Once a day.</div>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                {daily?.status === 'available' ? (
                  <Button variant="light" className="!bg-ink !text-stone-100" onClick={() => begin({ mode: 'daily' })} disabled={busy}>Take today’s challenge →</Button>
                ) : daily?.status === 'in_progress' ? (
                  <Button variant="light" className="!bg-ink !text-stone-100" onClick={() => begin({ mode: 'daily' })} disabled={busy}>Resume today’s challenge →</Button>
                ) : daily ? (
                  <span className="font-display text-lg">Done today: {daily.correct}/{daily.total} ✓ Come back tomorrow.</span>
                ) : null}
                <span className="text-sm text-ink/60">+15 bonus XP</span>
              </div>
            </div>

            {/* Builder */}
            <div className="rounded-3xl border border-white/[0.08] p-6 space-y-5">
              <div>
                <div className="label-mono">Mode</div>
                <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Mode">
                  {MODES.map((m) => (
                    <button key={m.key} role="radio" aria-checked={mode === m.key} title={m.hint} onClick={() => setMode(m.key)} className={chip(mode === m.key)}>{m.label}</button>
                  ))}
                </div>
              </div>
              <div>
                <div className="label-mono">Section {mode === 'topic' ? '' : '(optional)'}</div>
                <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Section">
                  {mode !== 'topic' ? <button role="radio" aria-checked={!category} onClick={() => { setCategory(''); setTopic(''); }} className={chip(!category)}>All sections</button> : null}
                  {(catalog?.categories || []).map((c) => (
                    <button key={c.key} role="radio" aria-checked={category === c.key} onClick={() => { setCategory(c.key); setTopic(''); }} className={chip(category === c.key)}>
                      {c.name} <span className="opacity-60">· {c.count}</span>
                    </button>
                  ))}
                </div>
              </div>
              {mode === 'topic' && cat ? (
                <div>
                  <div className="label-mono">Topic</div>
                  <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Topic">
                    {cat.topics.map((t) => (
                      <button key={t.topic} role="radio" aria-checked={topic === t.topic} onClick={() => setTopic(t.topic)} className={`${chip(topic === t.topic)} capitalize`}>
                        {t.topic} <span className="opacity-60">· {t.count}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
              <div className="flex flex-wrap gap-6">
                <div>
                  <div className="label-mono">Difficulty</div>
                  <div className="mt-2 flex gap-2">
                    {['', 'easy', 'medium', 'hard'].map((d) => (
                      <button key={d || 'any'} onClick={() => setDifficulty(d)} aria-pressed={difficulty === d} className={`${chip(difficulty === d)} capitalize`}>{d || 'Any'}</button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="label-mono">Questions</div>
                  <div className="mt-2 flex gap-2">
                    {[5, 10, 15, 20].map((n) => (
                      <button key={n} onClick={() => setCount(n)} aria-pressed={count === n} className={chip(count === n)}>{n}</button>
                    ))}
                  </div>
                </div>
              </div>
              <Button
                size="lg"
                disabled={busy || (mode === 'topic' && (!category || !topic))}
                onClick={() => begin({ mode, category: category || undefined, topic: mode === 'topic' ? topic : undefined, difficulty: difficulty || undefined, count })}
              >
                {busy ? 'Preparing…' : 'Start practice →'}
              </Button>
              {error ? <div className="text-sm text-ember-300">{error}</div> : null}
            </div>
          </div>

          {/* Analytics side */}
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-3xl border border-white/[0.08] p-6">
              <div className="label-mono">Accuracy by section</div>
              <div className="mt-4 space-y-3">
                {(catalog?.categories || []).map((c) => (
                  <Meter key={c.key} label={c.name} value={analytics?.categories?.[c.key]?.accuracy ?? null} max={100} suffix="%" />
                ))}
              </div>
            </div>
            <div className="rounded-3xl border border-white/[0.08] p-6">
              <div className="label-mono">Recommended for you</div>
              {analytics?.recommendations?.length ? (
                <ul className="mt-3 space-y-2">
                  {analytics.recommendations.map((r, i) => (
                    <li key={i}>
                      {r.type === 'exam' ? (
                        <Link to="/practice/exams" className="block w-full rounded-2xl bg-white/[0.03] p-3 text-left text-sm text-white/75 hover:bg-white/[0.06] focus-ring">
                          {r.text}
                          <span className="ml-1 text-ember-300">Open exams →</span>
                        </Link>
                      ) : (
                        <button
                          className="w-full rounded-2xl bg-white/[0.03] p-3 text-left text-sm text-white/75 hover:bg-white/[0.06] focus-ring"
                          onClick={() => (r.type === 'topic' ? begin({ mode: 'topic', category: r.category, topic: r.topic, count: 10 }) : begin({ mode: 'random', category: r.category, count: 10 }))}
                        >
                          {r.text}
                          <span className="ml-1 text-ember-300">Start →</span>
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-sm text-white/55">Do a few sets and we’ll point out your weakest topics.</p>
              )}
            </div>
            {history.length ? (
              <div className="rounded-3xl border border-white/[0.08] p-6">
                <div className="label-mono">Recent sessions</div>
                <div className="mt-3 space-y-2">
                  {history.slice(0, 6).map((h) => (
                    <div key={h.id} className="flex items-center justify-between text-sm">
                      <span className="capitalize text-white/65">{h.mode} · {h.topic || h.category.replace('_', ' ')}</span>
                      <span className="font-display">{h.status === 'expired' ? 'timed out' : `${h.correct}/${h.total}`}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------- results
  if (result) {
    return (
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-12">
        <div className="relative overflow-hidden rounded-[32px] bg-stone-100 p-8 text-ink grain">
          <div className="label-mono !text-ink/55 capitalize">{result.mode} practice · result</div>
          <div className="mt-3 text-[clamp(4rem,12vw,8rem)] font-semibold leading-none">
            <RollingNumber value={result.percent} />
            <span className="font-display text-3xl text-ink/40">%</span>
          </div>
          <div className="mt-2 font-display text-xl">
            {result.late ? 'Submitted after the time limit (not scored)' : `${result.correct} of ${result.total} correct · ${Math.floor(result.durationSec / 60)}m ${result.durationSec % 60}s`}
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button variant="light" className="!bg-ink !text-stone-100" onClick={() => setQuiz(null)}>Practise again</Button>
            <Link to="/practice/exams" className="rounded-full border border-ink/20 px-5 py-2.5 text-sm font-semibold">Try a mock exam</Link>
          </div>
        </div>
        <div className="mt-8"><ReviewList items={result.review} /></div>
      </div>
    );
  }

  // ---------------------------------------------------------- runner
  const q = quiz.questions[index];
  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-10">
      <Proctored kind="aptitude" refId={quiz.id} active={!result} />
      <div className="flex items-end justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <div className="label-mono capitalize">{quiz.mode} practice</div>
          <div className="mt-2 font-display text-4xl font-semibold leading-none">
            {String(index + 1).padStart(2, '0')}<span className="text-white/30"> / {quiz.questions.length}</span>
          </div>
        </div>
        {left !== null ? (
          <div className="text-right">
            <div className="label-mono">Time left</div>
            <div className="mt-2 text-4xl font-semibold leading-none"><BigTimer seconds={left} warnBelow={30} /></div>
          </div>
        ) : (
          <Pill>Untimed</Pill>
        )}
      </div>
      <div className="mt-3 flex gap-1">
        {quiz.questions.map((_, i) => (
          <button key={i} aria-label={`Question ${i + 1}`} onClick={() => setIndex(i)} className={`h-1.5 flex-1 rounded-full transition ${i === index ? 'bg-ember-400' : answers[i] >= 0 ? 'bg-white/40' : 'bg-white/10'}`} />
        ))}
      </div>
      <div className="mt-8">
        <QuestionCard q={q} selected={answers[index]} onSelect={(k) => setAnswers((a) => a.map((v, i) => (i === index ? k : v)))} />
      </div>
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0}>← Previous</Button>
        <span className="font-mono text-xs text-white/45">{answers.filter((a) => a >= 0).length}/{quiz.questions.length} answered</span>
        {index < quiz.questions.length - 1 ? (
          <Button onClick={() => setIndex((i) => i + 1)}>Next →</Button>
        ) : (
          <Button onClick={finish} disabled={busy}>{busy ? 'Marking…' : 'Submit'}</Button>
        )}
      </div>
      {error ? <div className="mt-3 text-sm text-ember-300">{error}</div> : null}
    </div>
  );
}
