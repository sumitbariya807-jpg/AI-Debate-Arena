import React from 'react';

export function Toast({ type = 'info', children }) {
  const style =
    type === 'error'
      ? 'bg-red-500/15 border border-red-500/30 text-red-100'
      : type === 'success'
        ? 'bg-green-500/15 border border-green-500/30 text-green-100'
        : 'bg-white/5 border border-white/10 text-white/90';

  return (
    <div className={`rounded-xl px-4 py-3 text-sm ${style}`}>{children}</div>
  );
}

