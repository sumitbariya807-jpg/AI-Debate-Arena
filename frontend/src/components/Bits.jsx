import React from 'react';
import { motion } from 'framer-motion';

// Small shared UI pieces for the Ember & Stone design.

const AVATAR = {
  amber: 'bg-ember-400 text-ink',
  ember: 'bg-ember-600 text-stone-100',
  sage: 'bg-sage-400 text-ink',
  stone: 'bg-stone-200 text-ink',
  peach: 'bg-ember-300 text-ink',
  olive: 'bg-sage-600 text-stone-100',
};
export const AVATAR_COLORS = Object.keys(AVATAR);

export function Avatar({ name = '?', color = 'amber', size = 36, className = '' }) {
  const initials = String(name).replace(/[^a-z0-9]/gi, ' ').trim().split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase() || '?';
  return (
    <span
      className={`inline-grid shrink-0 place-items-center rounded-full font-display font-semibold ${AVATAR[color] || AVATAR.amber} ${className}`}
      style={{ width: size, height: size, fontSize: size * 0.36 }}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}

/** Circular progress (0–1) with content in the middle. */
export function Ring({ value = 0, size = 120, stroke = 9, children, color = 'var(--amber)' }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(244,237,228,0.08)" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - Math.max(0, Math.min(1, value))) }}
          transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

/** Thin labelled bar. */
export function Meter({ label, value, max = 10, suffix = '', color = 'bg-ember-400' }) {
  const pct = value === null || value === undefined ? 0 : Math.max(0, Math.min(1, value / max)) * 100;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="text-white/70">{label}</span>
        <span className="font-display">{value === null || value === undefined ? '—' : `${value}${suffix}`}</span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
        <motion.div className={`h-full rounded-full ${color}`} initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.9, ease: 'easeOut' }} />
      </div>
    </div>
  );
}

/** Mono label + big display value, for stat tiles. */
export function Stat({ label, children, hint }) {
  return (
    <div>
      <div className="label-mono">{label}</div>
      <div className="mt-2 font-display text-3xl font-semibold leading-none">{children}</div>
      {hint ? <div className="mt-2 text-xs text-white/50">{hint}</div> : null}
    </div>
  );
}

export function Pill({ children, tone = 'neutral', className = '' }) {
  const tones = {
    neutral: 'border-white/12 bg-white/[0.05] text-white/75',
    amber: 'border-ember-400/30 bg-ember-400/10 text-ember-300',
    sage: 'border-sage-400/30 bg-sage-400/10 text-sage-300',
    ember: 'border-ember-600/40 bg-ember-600/15 text-ember-300',
  };
  return <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${tones[tone]} ${className}`}>{children}</span>;
}

export function EmptyState({ title, children, action }) {
  return (
    <div className="rounded-3xl border border-dashed border-white/12 p-8 text-center">
      <div className="font-display text-lg">{title}</div>
      {children ? <p className="mt-2 text-sm text-white/55">{children}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
