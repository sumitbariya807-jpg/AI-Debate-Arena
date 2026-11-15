import React from 'react';
import { motion } from 'framer-motion';

export function Button({
  className = '',
  variant = 'primary',
  children,
  ...props
}) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition duration-200 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed focus-ring';
  const styles =
    variant === 'primary'
      ? 'bg-gradient-to-r from-neon.cyan/30 via-neon.purple/30 to-neon.pink/30 border border-white/15 text-white hover:from-neon.cyan/45 hover:via-neon.purple/45 hover:to-neon.pink/45 hover:shadow-[0_8px_30px_rgba(34,211,238,0.18)]'
      : variant === 'ghost'
        ? 'bg-white/5 border border-white/10 text-white/90 hover:bg-white/10 hover:border-white/20'
        : variant === 'danger'
          ? 'bg-red-500/15 border border-red-500/30 text-red-100 hover:bg-red-500/25 hover:border-red-400/40'
          : 'bg-white/10 border border-white/15 text-white hover:bg-white/15';

  return (
    <motion.button
      whileTap={{ scale: 0.98 }}
      className={`${base} ${styles} ${className}`}
      {...props}
    >
      {children}
    </motion.button>
  );
}

