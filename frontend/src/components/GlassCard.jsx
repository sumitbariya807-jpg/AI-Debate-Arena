import React from 'react';

export function GlassCard({ className = '', children }) {
  return (
    <div className={`glass rounded-2xl shadow-[0_12px_35px_rgba(0,0,0,0.25)] ring-1 ring-white/5 ${className}`}>
      {children}
    </div>
  );
}

