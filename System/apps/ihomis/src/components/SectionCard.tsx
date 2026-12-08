import type { ReactNode } from 'react';

interface SectionCardProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}

/** White card with the brand accent bar beside the title. */
export default function SectionCard({ title, subtitle, actions, children }: SectionCardProps) {
  return (
    <section className="portal-card min-w-0 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-4 sm:px-5">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 h-6 w-1 shrink-0 rounded-full bg-accent" aria-hidden="true" />
          <div className="min-w-0">
            <h2 className="text-[18px] font-bold leading-6 text-text-primary">{title}</h2>
            {subtitle && <p className="text-[14px] text-text-secondary">{subtitle}</p>}
          </div>
        </div>
        {actions}
      </div>
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  );
}
