import React from 'react';

export function Select({ className = '', children, ...props }) {
  return (
    <select
      className={`w-full rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-sm outline-none text-white focus:border-neon.purple/40 focus:ring-1 focus:ring-neon.purple/20 transition ${className}`}
      {...props}
    >
      {children}
    </select>
  );
}

