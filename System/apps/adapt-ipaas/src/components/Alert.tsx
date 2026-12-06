import type { ReactNode } from 'react';

export type Tone = 'info' | 'success' | 'warning' | 'error';

const svgProps = {
  width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const,
  'aria-hidden': true, className: 'mt-0.5 shrink-0',
};

export const toneIcons: Record<Tone, ReactNode> = {
  info: <svg {...svgProps}><circle cx="12" cy="12" r="10" /><line x1="12" y1="16" x2="12" y2="12" /><line x1="12" y1="8" x2="12.01" y2="8" /></svg>,
  success: <svg {...svgProps}><circle cx="12" cy="12" r="10" /><polyline points="8 12.5 11 15.5 16 9" /></svg>,
  warning: <svg {...svgProps}><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" /></svg>,
  error: <svg {...svgProps}><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" /></svg>,
};

const toneClasses: Record<Tone, string> = {
  info: 'bg-info-bg text-info-fg border-info-bd',
  success: 'bg-success-bg text-success-fg border-success-bd',
  warning: 'bg-warn-bg text-warn-fg border-warn-bd',
  error: 'bg-danger-bg text-danger-fg border-danger-bd',
};

interface AlertProps {
  tone: Tone;
  title: string;
  children?: ReactNode;
  className?: string;
}

/** Inline banner: tinted background, dark border, icon, bold title, plain text. */
export default function Alert({ tone, title, children, className = '' }: AlertProps) {
  return (
    <div
      role={tone === 'error' || tone === 'warning' ? 'alert' : 'status'}
      className={`flex gap-3 rounded-lg border-[1.5px] p-3 sm:p-4 ${toneClasses[tone]} ${className}`}
    >
      {toneIcons[tone]}
      <div className="min-w-0">
        <p className="text-[16px] font-bold leading-6">{title}</p>
        {children && <div className="text-[14px] leading-5 break-words">{children}</div>}
      </div>
    </div>
  );
}
