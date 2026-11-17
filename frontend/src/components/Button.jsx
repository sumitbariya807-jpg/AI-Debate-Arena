import React from 'react';
import { motion } from 'framer-motion';

const VARIANTS = {
  // Solid amber pill with dark text: the main call to action
  primary:
    'bg-ember-400 text-ink border border-ember-300/40 hover:bg-ember-300 shadow-[0_10px_30px_-10px_rgba(232,160,106,0.6)]',
  ghost: 'bg-white/[0.04] border border-white/15 text-white/90 hover:bg-white/[0.08] hover:border-white/25',
  danger: 'bg-ember-600/15 border border-ember-600/40 text-ember-300 hover:bg-ember-600/25',
  light: 'bg-stone-100 text-ink border border-stone-200 hover:bg-white',
  subtle: 'bg-white/[0.06] border border-white/10 text-white hover:bg-white/10',
};

const SIZES = {
  sm: 'px-3 py-1.5 text-xs',
  md: 'px-4 py-2.5 text-sm',
  lg: 'px-6 py-3.5 text-base',
};

export function Button({ className = '', variant = 'primary', size = 'md', children, ...props }) {
  return (
    <motion.button
      whileTap={{ scale: 0.97 }}
      className={`inline-flex items-center justify-center gap-2 rounded-full font-semibold transition duration-200 disabled:opacity-45 disabled:cursor-not-allowed focus-ring ${
        VARIANTS[variant] || VARIANTS.subtle
      } ${SIZES[size] || SIZES.md} ${className}`}
      {...props}
    >
      {children}
    </motion.button>
  );
}
