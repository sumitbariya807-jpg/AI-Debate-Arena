import React from 'react';

export function GlassCard({ className = '', children, as: Tag = 'div', ...props }) {
  return (
    <Tag className={`glass rounded-3xl shadow-[0_20px_60px_-20px_rgba(0,0,0,0.6)] ${className}`} {...props}>
      {children}
    </Tag>
  );
}
