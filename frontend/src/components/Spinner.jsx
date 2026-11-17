import React from 'react';
import { motion } from 'framer-motion';

export function Spinner({ className = '' }) {
  return (
    <motion.div
      role="status"
      aria-label="Loading"
      className={`h-5 w-5 shrink-0 border-2 border-white/15 border-t-ember-400 rounded-full ${className}`}
      animate={{ rotate: 360 }}
      transition={{ repeat: Infinity, duration: 0.9, ease: 'linear' }}
    />
  );
}
