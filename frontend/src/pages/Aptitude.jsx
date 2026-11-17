import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { startQuiz, submitQuiz, quizHistory } from '../api/practice';
import { SectionHeader } from '../components/SectionHeader.jsx';
import { Button } from '../components/Button.jsx';
import { BigTimer, RollingNumber } from '../components/RollingNumber.jsx';
import { Pill } from '../components/Bits.jsx';

const CATS = [
  ['mixed', 'Mixed'],
  ['quantitative', 'Quantitative'],
  ['logical', 'Logical'],
  ['verbal', 'Verbal'],
];
const LETTERS = 'ABCD';

export function Aptitude() {
  const [category, setCategory] = useState('mixed');
  const [quiz, setQuiz] = useState(null);
  const [answers, setAnswers] = useState([]);
  const [index, setIndex] = useState(0);
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [now, setNow] = useState(Date.now());
  const startedRef = useRef(0);

  useEffect(() => {
    quizHistory().then(setHistory).catch(() => {});
  }, [result]);
  useEffect(() => {
    if (!quiz || result) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [quiz, result]);

  const left = quiz ? Math.max(0, quiz.timeLimitSec - Math.floor((now - startedRef.current) / 1000)) : null;

  async function begin() {
    setBusy(true);
    setError(null);
    try {
      const q = await startQuiz(category);
      startedRef.current = Date.now();
      setNow(Date.now());
      setQuiz(q);
      setAnswers(q.questions.map(() => -1));
      setIndex(0);
      setResult(null);
    } catch (e) {
      setError(e?.message || 'Could not start the quiz');
    } finally {
      setBusy(false);
    }
  }

  async function finish() {
    setBusy(true);
    try {
      setResult(await submitQuiz(quiz.id, answers));
    } catch (e) {
      setError(e?.message || 'Could not submit');
    } finally {
      setBusy(false);
    }
  }

  // Auto-submit when the clock runs out
  useEffect(() => {
    if (quiz && !result && left === 0 && !busy) finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left]);

  const choose = (opt) => setAnswers((a) => a.map((v, i) => (i === index ? opt : v)));
  const answered = answers.filter((a) => a >= 0).length;

  if (!quiz) {
    return (
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-12">
        <SectionHeader kicker="Aptitude arena" title={['Ten questions.', 'Ten minutes.']} subtitle="Pick a section. You’ll see explanations for every question at the end." />
        <div className="rounded-3xl border border-white/[0.08] p-6">
          <div className="label-mono">Section</div>
          <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Section">
            {CATS.map(([k, label]) => (
              <button
                key={k}
                role="radio"
                aria-checked={category === k}
                onClick={() => setCategory(k)}
                className={`rounded-full border px-4 py-2 text-sm transition focus-ring ${
                  category === k ? 'border-ember-400 bg-ember-400 text-ink' : 'border-white/15 text-white/75 hover:bg-white/[0.06]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <Button className="mt-6" size="lg" onClick={begin} disabled={busy}>
            {busy ? 'Preparing…' : 'Start quiz →'}
          </Button>
          {error ? <div className="mt-3 text-sm text-ember-300">{error}</div> : null}
        </div>
        {history.length ? (
          <div className="mt-8">
            <div className="label-mono">Recent attempts</div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {history.slice(0, 6).map((h) => (
                <div key={h.id} className="flex items-center justify-between rounded-2xl bg-white/[0.03] px-4 py-3 text-sm">
                  <span className="capitalize text-white/70">{h.category}</span>
                  <span className="font-display">
                    {h.status === 'expired' ? 'timed out' : `${h.correct}/${h.total}`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  if (result) {
    return (
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-12">
        <div className="relative overflow-hidden rounded-[32px] bg-stone-100 p-8 text-ink grain">
          <div className="label-mono !text-ink/55">Your score</div>
          <div className="mt-3 text-[clamp(4rem,12vw,8rem)] font-semibold leading-none">
            <RollingNumber value={result.percent} />
            <span className="font-display text-3xl text-ink/40">%</span>
          </div>
          <div className="mt-2 font-display text-xl">
            {result.late ? 'Submitted after the time limit (not scored)' : `${result.correct} of ${result.total} correct · ${Math.floor(result.durationSec / 60)}m ${result.durationSec % 60}s`}
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button variant="light" className="!bg-ink !text-stone-100" onClick={begin}>
              Another quiz
            </Button>
            <Link to="/practice" className="rounded-full border border-ink/20 px-5 py-2.5 text-sm font-semibold">
              Back to practice
            </Link>
          </div>
        </div>
        <ol className="mt-8 space-y-3">
          {result.review.map((r, i) => (
            <li key={r.id} className={`rounded-3xl border p-5 ${r.correct ? 'border-sage-400/25' : 'border-ember-600/30'}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="font-medium">
                  <span className="mr-2 font-mono text-xs text-white/40">{String(i + 1).padStart(2, '0')}</span>
                  {r.q}
                </div>
                <Pill tone={r.correct ? 'sage' : 'ember'}>{r.correct ? 'Correct' : r.given < 0 ? 'Skipped' : 'Wrong'}</Pill>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {r.options.map((o, k) => (
                  <div
                    key={k}
                    className={`rounded-xl px-3 py-2 text-sm ${
                      k === r.answer ? 'bg-sage-400/15 text-sage-300' : k === r.given ? 'bg-ember-600/15 text-ember-300 line-through' : 'bg-white/[0.03] text-white/55'
                    }`}
                  >
                    {LETTERS[k]}. {o}
                  </div>
                ))}
              </div>
              <p className="mt-3 text-sm text-white/60">💡 {r.explain}</p>
            </li>
          ))}
        </ol>
      </div>
    );
  }

  const q = quiz.questions[index];
  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex items-end justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <div className="label-mono">Question</div>
          <div className="mt-2 font-display text-4xl font-semibold leading-none">
            {String(index + 1).padStart(2, '0')}
            <span className="text-white/30"> / {quiz.questions.length}</span>
          </div>
        </div>
        <div className="text-right">
          <div className="label-mono">Time left</div>
          <div className="mt-2 text-4xl font-semibold leading-none">
            <BigTimer seconds={left} warnBelow={60} />
          </div>
        </div>
      </div>
      <div className="mt-3 flex gap-1" aria-hidden="true">
        {quiz.questions.map((_, i) => (
          <button
            key={i}
            onClick={() => setIndex(i)}
            className={`h-1.5 flex-1 rounded-full transition ${i === index ? 'bg-ember-400' : answers[i] >= 0 ? 'bg-white/40' : 'bg-white/10'}`}
          />
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={q.id} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.25 }}>
          <div className="mt-8">
            <Pill tone="amber" className="capitalize">{q.category}</Pill>
            <h2 className="mt-4 font-display text-2xl font-semibold leading-snug text-balance">{q.q}</h2>
          </div>
          <div className="mt-6 grid gap-3" role="radiogroup" aria-label="Answer">
            {q.options.map((o, k) => {
              const selected = answers[index] === k;
              return (
                <button
                  key={k}
                  role="radio"
                  aria-checked={selected}
                  onClick={() => choose(k)}
                  className={`flex items-center gap-4 rounded-2xl border px-5 py-4 text-left transition focus-ring ${
                    selected ? 'border-ember-400 bg-ember-400/10' : 'border-white/10 bg-white/[0.02] hover:bg-white/[0.05]'
                  }`}
                >
                  <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full font-mono text-sm ${selected ? 'bg-ember-400 text-ink' : 'bg-white/[0.07] text-white/70'}`}>
                    {LETTERS[k]}
                  </span>
                  {o}
                </button>
              );
            })}
          </div>
        </motion.div>
      </AnimatePresence>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0}>
          ← Previous
        </Button>
        <span className="font-mono text-xs text-white/45">
          {answered}/{quiz.questions.length} answered
        </span>
        {index < quiz.questions.length - 1 ? (
          <Button onClick={() => setIndex((i) => i + 1)}>Next →</Button>
        ) : (
          <Button onClick={finish} disabled={busy}>
            {busy ? 'Marking…' : 'Submit quiz'}
          </Button>
        )}
      </div>
      {error ? <div className="mt-3 text-sm text-ember-300">{error}</div> : null}
    </div>
  );
}
