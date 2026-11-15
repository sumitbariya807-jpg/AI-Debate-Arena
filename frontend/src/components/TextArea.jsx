import React from 'react';

export function TextArea({ className = '', ...props }) {
  return (
    <textarea
      className={`w-full rounded-xl bg-white/5 border border-white/12 px-4 py-2.5 text-sm outline-none text-white placeholder:text-white/50 focus-ring transition duration-200 shadow-inner shadow-black/10 ${className}`}
      {...props}
    />
  );
}

