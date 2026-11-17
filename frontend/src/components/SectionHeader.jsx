import React from 'react';
import { motion } from 'framer-motion';

/**
 * Page header in the reference's style: mono kicker, wide display title,
 * and a softer subtitle. `title` may be an array of lines; later lines fade.
 */
export function SectionHeader({ kicker, title, subtitle, actions }) {
  const lines = Array.isArray(title) ? title : [title];
  return (
    <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: 'easeOut' }}>
        {kicker ? (
          <div className="label-mono flex items-center gap-2 text-ember-400/90">
            <span className="h-1.5 w-1.5 rounded-full bg-ember-400" />
            {kicker}
          </div>
        ) : null}
        <h1 className="mt-3 font-display text-3xl sm:text-4xl font-semibold tracking-tight leading-[1.05] text-balance">
          {lines.map((l, i) => (
            <span key={i} className="block" style={{ opacity: 1 - i * 0.3 }}>
              {l}
            </span>
          ))}
        </h1>
        {subtitle ? <p className="mt-3 text-white/60 max-w-2xl leading-relaxed">{subtitle}</p> : null}
      </motion.div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}
