import type { ReactNode } from 'react';

interface SectionCardProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  /** Remove the content padding, e.g. for edge-to-edge tables. */
  flush?: boolean;
  /** Allow floating popovers/dropdowns to extend beyond the card bounds. */
  allowOverflow?: boolean;
  className?: string;
}

/** White card with the signature purple accent bar beside the title. */
export default function SectionCard({ title, subtitle, actions, children, flush = false, allowOverflow = false, className = '' }: SectionCardProps) {
  return (
    <section className={`ipaas-card min-w-0 ${allowOverflow ? 'overflow-visible' : 'overflow-hidden'} ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-soft px-4 py-4 sm:px-5">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 h-6 w-1 shrink-0 rounded-full bg-brand" aria-hidden="true" />
          <div className="min-w-0">
            <h2 className="text-[18px] font-bold leading-6 text-ink">{title}</h2>
            {subtitle && <p className="text-[14px] text-ink-2">{subtitle}</p>}
          </div>
        </div>
        {actions}
      </div>
      <div className={flush ? '' : 'p-4 sm:p-5'}>{children}</div>
    </section>
  );
}
