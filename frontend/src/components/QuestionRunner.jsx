import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Pill } from './Bits.jsx';

export const LETTERS = 'ABCDEF';

/** One MCQ with optional data passage. Used by practice and exams. */
export function QuestionCard({ q, selected, onSelect, disabled }) {
  return (
    <AnimatePresence mode="wait">
      <motion.div key={q.id} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.22 }}>
        <div className="flex flex-wrap gap-2">
          <Pill tone="amber" className="capitalize">{q.category.replace('_', ' ')}</Pill>
          <Pill className="capitalize">{q.topic}</Pill>
          <Pill className="capitalize">{q.difficulty}</Pill>
        </div>
        {q.passage ? (
          <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4 font-mono text-[13px] leading-relaxed text-white/80">
            {q.passage.split(' · ').map((line, i) => (
              <div key={i}>{line}</div>
            ))}
          </div>
        ) : null}
        <h2 className="mt-4 font-display text-xl sm:text-2xl font-semibold leading-snug text-balance">{q.text}</h2>
        <div className="mt-6 grid gap-3" role="radiogroup" aria-label="Answer">
          {q.options.map((o, k) => {
            const on = selected === k;
            return (
              <button
                key={k}
                role="radio"
                aria-checked={on}
                disabled={disabled}
                onClick={() => onSelect(on ? -1 : k)}
                className={`flex items-center gap-4 rounded-2xl border px-5 py-4 text-left transition focus-ring disabled:opacity-60 ${
                  on ? 'border-ember-400 bg-ember-400/10' : 'border-white/10 bg-white/[0.02] hover:bg-white/[0.05]'
                }`}
              >
                <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full font-mono text-sm ${on ? 'bg-ember-400 text-ink' : 'bg-white/[0.07] text-white/70'}`}>{LETTERS[k]}</span>
                {o}
              </button>
            );
          })}
        </div>
        <div className="mt-2 text-xs text-white/40">Tap a selected answer again to clear it.</div>
      </motion.div>
    </AnimatePresence>
  );
}

/** Review list after a practice set or exam. */
export function ReviewList({ items }) {
  return (
    <ol className="space-y-3">
      {items.map((r, i) => {
        const correct = r.given === r.answer;
        return (
          <li key={r.id || i} className={`rounded-3xl border p-5 ${correct ? 'border-sage-400/25' : r.given < 0 ? 'border-white/10' : 'border-ember-600/30'}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="font-medium">
                <span className="mr-2 font-mono text-xs text-white/40">{String(i + 1).padStart(2, '0')}</span>
                {r.text}
              </div>
              <Pill tone={correct ? 'sage' : r.given < 0 ? 'neutral' : 'ember'}>{correct ? 'Correct' : r.given < 0 ? 'Skipped' : 'Wrong'}</Pill>
            </div>
            {r.passage ? <div className="mt-2 font-mono text-xs text-white/50">{r.passage}</div> : null}
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {r.options.map((o, k) => (
                <div
                  key={k}
                  className={`rounded-xl px-3 py-2 text-sm ${k === r.answer ? 'bg-sage-400/15 text-sage-300' : k === r.given ? 'bg-ember-600/15 text-ember-300 line-through' : 'bg-white/[0.03] text-white/55'}`}
                >
                  {LETTERS[k]}. {o}
                </div>
              ))}
            </div>
            {r.explanation ? <p className="mt-3 text-sm text-white/60">💡 {r.explanation}</p> : null}
          </li>
        );
      })}
    </ol>
  );
}
