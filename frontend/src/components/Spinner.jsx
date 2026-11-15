import React from 'react';
import { motion } from 'framer-motion';

export function Spinner({ className = '' }) {
  return (
    <motion.div
      className={`h-6 w-6 border-2 border-white/10 border-t-neon.cyan/70 rounded-full ${className}`}
      animate={{ rotate: 360 }}
      transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}
    />
  );
}

