import React, { useMemo } from 'react';

// Live communication coach: instant, local (no network) feedback on the
// argument being typed. Mirrors what the judge rewards.
const FILLERS = /\b(basically|actually|literally|just|really|very|kind of|sort of|you know|like)\b/gi;
const HEDGES = /\b(i think|i feel|maybe|perhaps|probably|i guess|might)\b/gi;

export function analyseArgument(text) {
  const t = String(text || '');
  const words = (t.match(/\S+/g) || []).length;
  const sentences = Math.max(1, (t.match(/[^.!?]+[.!?]+/g) || []).length);
  return {
    words,
    avgSentence: Math.round(words / sentences),
    evidence: /\b\d+(?:[.,]\d+)?%?|\bstud(y|ies)|research|data|according to\b/i.test(t),
    reasoning: /\b(because|therefore|as a result|leads to|so that|consequently)\b/i.test(t),
    counter: /\b(however|although|admittedly|granted|on the other hand)\b/i.test(t),
    question: /\?/.test(t),
    fillers: (t.match(FILLERS) || []).length,
    hedges: (t.match(HEDGES) || []).length,
  };
}

export function coachTips(a) {
  const tips = [];
  if (!a.words) return [{ tone: 'neutral', text: 'Start with your single strongest claim.' }];
  if (a.words < 30) tips.push({ tone: 'warn', text: 'A bit short — add a reason and an example.' });
  if (a.words > 220) tips.push({ tone: 'warn', text: 'Long — lead with your main point and trim.' });
  tips.push(a.evidence ? { tone: 'good', text: 'Evidence spotted (figures or sources).' } : { tone: 'warn', text: 'Add a figure, example or source.' });
  tips.push(a.reasoning ? { tone: 'good', text: 'Clear reasoning (“because”, “therefore”).' } : { tone: 'warn', text: 'Explain why: link claim → reason → impact.' });
  tips.push(a.counter ? { tone: 'good', text: 'You address the other side.' } : { tone: 'neutral', text: 'Pre-empt a counter-argument (“However…”).' });
  if (a.question) tips.push({ tone: 'good', text: 'A pointed question puts pressure on them.' });
  if (a.hedges >= 2) tips.push({ tone: 'warn', text: `Hedging ×${a.hedges} (“I think”, “maybe”) — sound surer.` });
  if (a.fillers >= 3) tips.push({ tone: 'warn', text: `Filler words ×${a.fillers} — cut them.` });
  if (a.avgSentence > 32) tips.push({ tone: 'warn', text: 'Long sentences — split one or two.' });
  return tips.slice(0, 5);
}

const DOT = { good: 'bg-sage-400', warn: 'bg-ember-400', neutral: 'bg-white/30' };

export function CoachPanel({ text, className = '' }) {
  const a = useMemo(() => analyseArgument(text), [text]);
  const tips = coachTips(a);
  const score = [a.evidence, a.reasoning, a.counter, a.words >= 30 && a.words <= 220, a.hedges < 2 && a.fillers < 3].filter(Boolean).length;
  return (
    <div className={`rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 ${className}`} aria-live="polite">
      <div className="flex items-center justify-between">
        <span className="label-mono">Live coach</span>
        <span className="flex gap-1" aria-label={`${score} of 5 good habits`}>
          {Array.from({ length: 5 }, (_, i) => (
            <span key={i} className={`h-1.5 w-4 rounded-full ${i < score ? 'bg-ember-400' : 'bg-white/10'}`} />
          ))}
        </span>
      </div>
      <ul className="mt-3 space-y-1.5">
        {tips.map((t, i) => (
          <li key={i} className="flex items-start gap-2 text-xs text-white/70">
            <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${DOT[t.tone]}`} />
            {t.text}
          </li>
        ))}
      </ul>
      <div className="mt-3 font-mono text-[10px] uppercase tracking-widest text-white/35">{a.words} words</div>
    </div>
  );
}
