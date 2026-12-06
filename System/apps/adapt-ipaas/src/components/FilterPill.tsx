'use client';
import type { ButtonHTMLAttributes } from 'react';

interface FilterPillProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> {
  active: boolean;
}

/** Toggle pill. Active adds a checkmark as well as the purple fill. */
export default function FilterPill({ active, children, className = '', ...rest }: FilterPillProps) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border px-4 text-[14px] font-medium transition-colors ${
        active
          ? 'border-brand bg-brand text-white hover:bg-brand-hover'
          : 'border-line-strong bg-white text-ink hover:bg-[#f3f4f6]'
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
