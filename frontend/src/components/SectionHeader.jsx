import React from 'react';
import { motion } from 'framer-motion';

export function SectionHeader({ kicker, title, subtitle }) {
  return (
    <div className="mb-8">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: 'easeOut' }}
      >
        {kicker ? <div className="text-xs font-semibold text-neon.cyan/80 uppercase tracking-widest">{kicker}</div> : null}
        <h2 className="mt-2 text-2xl sm:text-3xl font-bold bg-gradient-to-r from-neon.cyan via-neon.purple to-neon.pink bg-clip-text text-transparent">
          {title}
        </h2>
        {subtitle ? <p className="mt-3 text-white/65 max-w-2xl">{subtitle}</p> : null}
      </motion.div>
    </div>
  );
}

