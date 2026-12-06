'use client';
import { useEffect } from 'react';
import { toneIcons, type Tone } from './Alert';

const borderClasses: Record<Exclude<Tone, 'warning'>, string> = {
  success: 'border-success-bd text-success-fg',
  error: 'border-danger-bd text-danger-fg',
  info: 'border-info-bd text-info-fg',
};

interface ToastProps {
  tone: Exclude<Tone, 'warning'>;
  title: string;
  message?: string;
  onClose: () => void;
  /** Milliseconds before auto-dismiss. Long enough to read. */
  duration?: number;
}

export default function Toast({ tone, title, message, onClose, duration = 7000 }: ToastProps) {
  useEffect(() => {
    const t = setTimeout(onClose, duration);
    return () => clearTimeout(t);
  }, [onClose, duration]);

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`animate-slide-up fixed inset-x-4 bottom-24 z-50 flex items-start gap-3 rounded-lg border-[1.5px] bg-white p-3 pl-4 shadow-lg sm:left-auto sm:right-6 sm:max-w-sm lg:bottom-6 ${borderClasses[tone]}`}
    >
      {toneIcons[tone]}
      <div className="min-w-0 flex-1">
        <p className="text-[16px] font-bold leading-6 text-ink">{title}</p>
        {message && <p className="text-[14px] leading-5 text-ink-2">{message}</p>}
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Dismiss message"
        className="-my-1 -mr-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-ink hover:bg-canvas"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      </button>
    </div>
  );
}
