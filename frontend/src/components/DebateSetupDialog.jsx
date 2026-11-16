import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { Button } from './Button.jsx';

// Limits mirror backend/src/models/Debate.js (ROUND_LIMITS, ROUND_TIME_LIMITS_SEC)
const ROUND_OPTIONS = [1, 2, 3, 4, 5];
const TIME_OPTIONS = [
  { value: 60, label: '1 min' },
  { value: 120, label: '2 min' },
  { value: 180, label: '3 min' },
  { value: 300, label: '5 min' },
];
const OPPONENT_OPTIONS = [
  { value: 'ai', label: '🤖 AI', hint: 'Debate the AI opponent right now' },
  { value: 'friend', label: '👥 Friend', hint: 'Get a room code to share with a friend' },
  { value: 'random', label: '🎲 Random player', hint: 'Get paired with the next player looking for a match' },
];
const SIDE_OPTIONS = [
  { value: 'for', label: 'For', hint: 'You support the motion' },
  { value: 'against', label: 'Against', hint: 'You oppose the motion' },
  { value: 'random', label: 'Random', hint: 'Let the arena decide' },
];

function Segmented({ label, options, value, onChange, name }) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold">{label}</legend>
      <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label={label}>
        {options.map((o) => {
          const selected = o.value === value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={o.hint ? `${o.label}: ${o.hint}` : o.label}
              name={name}
              title={o.hint}
              onClick={() => onChange(o.value)}
              className={`min-w-[3.5rem] px-4 py-2 rounded-xl text-sm border transition focus-ring ${
                selected
                  ? 'bg-neon-cyan/20 border-neon-cyan/60 text-white'
                  : 'bg-white/5 border-white/10 text-white/75 hover:bg-white/10'
              }`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/**
 * Lets the user pick opponent (AI or a friend), side, number of rounds and
 * time limit before a debate is created.
 * Calls onStart({ opponent, position, maxRounds, roundTimeLimitSec }).
 */
export function DebateSetupDialog({ topic, onCancel, onStart }) {
  const [opponent, setOpponent] = useState('ai');
  const [side, setSide] = useState('for');
  const [maxRounds, setMaxRounds] = useState(3);
  const [roundTimeLimitSec, setRoundTimeLimitSec] = useState(120);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState(null);
  const firstRef = useRef(null);

  useEffect(() => {
    firstRef.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape' && !starting) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel, starting]);

  async function start() {
    setStarting(true);
    setError(null);
    const position = side === 'random' ? (Math.random() < 0.5 ? 'for' : 'against') : side;
    try {
      await onStart({ opponent, position, maxRounds, roundTimeLimitSec });
    } catch (e) {
      setError(e?.message || 'Could not start the debate');
      setStarting(false);
    }
  }

  // Portal to <body>: the page wrapper is transformed and sits in a low
  // stacking context, which would trap a fixed overlay under the footer.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <button
        type="button"
        aria-label="Close"
        className="absolute inset-0 bg-black/60 backdrop-blur-sm cursor-default"
        onClick={() => !starting && onCancel()}
      />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="debate-setup-title"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="relative w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-white/10 bg-[#0b1020] p-6 shadow-2xl"
      >
        <div className="text-xs text-neon-cyan/80 font-semibold uppercase tracking-widest">{topic.category}</div>
        <h2 id="debate-setup-title" className="mt-2 text-xl font-black leading-snug">
          {topic.title}
        </h2>
        {topic.description ? <p className="mt-2 text-sm text-white/70 leading-relaxed">{topic.description}</p> : null}

        <div className="mt-6 space-y-5">
          <div ref={firstRef} tabIndex={-1} className="outline-none">
            <Segmented label="Opponent" name="opponent" options={OPPONENT_OPTIONS} value={opponent} onChange={setOpponent} />
            {opponent === 'friend' ? (
              <div className="mt-2 text-xs text-white/60">You’ll get a 6-character room code to share. The debate starts when your friend joins.</div>
            ) : null}
            {opponent === 'random' ? (
              <div className="mt-3 rounded-xl border border-white/10 bg-white/5 p-3 text-xs text-white/70 leading-relaxed">
                Standard format: <b>3 rounds · 2 min per turn</b>, side assigned at random. You’ll be paired with the next player looking for a
                match on this topic.
              </div>
            ) : null}
          </div>
          <div className={opponent === 'random' ? 'hidden' : ''}>
            <Segmented label="Your side" name="side" options={SIDE_OPTIONS} value={side} onChange={setSide} />
            <div className="mt-2 text-xs text-white/60">
              {side === 'random'
                ? 'You’ll be assigned For or Against when the debate starts.'
                : `${opponent === 'friend' ? 'Your friend' : 'The AI'} will argue ${side === 'for' ? 'against' : 'for'} the motion.`}
              {opponent === 'friend' ? ' FOR speaks first in each round.' : ''}
            </div>
          </div>
          {opponent !== 'random' ? (
            <>
              <Segmented
                label="Rounds"
                name="rounds"
                options={ROUND_OPTIONS.map((n) => ({ value: n, label: String(n) }))}
                value={maxRounds}
                onChange={setMaxRounds}
              />
              <Segmented
                label={opponent === 'friend' ? 'Time per turn' : 'Time per round'}
                name="time"
                options={TIME_OPTIONS}
                value={roundTimeLimitSec}
                onChange={setRoundTimeLimitSec}
              />
            </>
          ) : null}
        </div>

        {error ? <div className="mt-4 text-sm text-red-200 bg-red-500/10 border border-red-500/30 rounded-xl p-3">{error}</div> : null}

        <div className="mt-6 flex flex-col-reverse sm:flex-row gap-3 sm:justify-end">
          <Button variant="ghost" onClick={onCancel} disabled={starting}>
            Cancel
          </Button>
          <Button onClick={start} disabled={starting}>
            {starting ? 'Starting…' : opponent === 'friend' ? '👥 Create Room' : opponent === 'random' ? '🎲 Find Opponent' : '⚔️ Start Debate'}
          </Button>
        </div>
      </motion.div>
    </div>,
    document.body
  );
}
