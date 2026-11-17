import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';

// Each digit is a vertical strip 0–9 that slides to the right position,
// giving the "rolling" counter from the time-dashboard reference.
function Digit({ value, height }) {
  const reduce = useReducedMotion();
  return (
    <span className="relative inline-block overflow-hidden align-top" style={{ height: `${height}em`, width: '0.72em' }}>
      <motion.span
        className="absolute left-0 top-0 flex flex-col items-center w-full"
        initial={false}
        animate={{ y: `-${value * height}em` }}
        transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 140, damping: 20 }}
      >
        {Array.from({ length: 10 }, (_, d) => (
          <span key={d} className="block text-center" style={{ height: `${height}em`, lineHeight: `${height}em` }}>
            {d}
          </span>
        ))}
      </motion.span>
    </span>
  );
}

/**
 * Animated number. `format` turns the number into a string (default: integer);
 * non-digit characters (".", ":", "%") are rendered statically.
 */
export function RollingNumber({ value, format = (v) => String(Math.round(v)), className = '', lineHeight = 1.05 }) {
  const text = format(Number.isFinite(value) ? value : 0);
  return (
    <span className={`inline-flex font-display tabular-nums ${className}`} aria-label={text}>
      {[...text].map((ch, i) =>
        /\d/.test(ch) ? (
          <Digit key={`${text.length - i}`} value={Number(ch)} height={lineHeight} />
        ) : (
          <span key={`s${i}`} aria-hidden="true" style={{ lineHeight: `${lineHeight}em` }}>
            {ch}
          </span>
        )
      )}
    </span>
  );
}

/** Big mm:ss clock with rolling digits, for round timers. */
export function BigTimer({ seconds, warnBelow = 20, className = '' }) {
  if (seconds === null || seconds === undefined) {
    return <span className={`font-display tabular-nums text-white/40 ${className}`}>--:--</span>;
  }
  const s = Math.max(0, seconds);
  const text = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  return (
    <RollingNumber
      value={s}
      format={() => text}
      className={`${s <= warnBelow ? 'text-ember-500' : 'text-white'} transition-colors ${className}`}
    />
  );
}
