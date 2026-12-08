'use client';
import type { ButtonHTMLAttributes } from 'react';

interface FilterPillProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> {
  active: boolean;
}

/** Toggle pill. Active adds a checkmark as well as the brand fill. */
export default function FilterPill({ active, children, className = '', ...rest }: FilterPillProps) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border px-4 text-[14px] font-medium transition-colors ${
        active
          ? 'border-accent bg-accent text-white hover:bg-accent-hover'
          : 'border-border-strong bg-white text-text-primary hover:bg-[#f3f4f6]'
      } ${className}`}
      {...rest}
    >
      {active && (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="20 6 9 17 4 12" />
        </svg>
      )}
      {children}
    </button>
  );
}
