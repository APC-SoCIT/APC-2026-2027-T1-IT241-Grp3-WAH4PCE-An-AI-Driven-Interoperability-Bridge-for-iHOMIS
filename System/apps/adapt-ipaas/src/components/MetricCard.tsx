import type { ReactNode } from 'react';

interface MetricCardProps {
  label: string;
  value: string | number;
  icon: ReactNode;
  hint?: string;
}

/** StatTile: white card, lavender icon tile, bold figure, readable label. */
export default function MetricCard({ label, value, icon, hint }: MetricCardProps) {
  return (
    <div className="ipaas-card flex items-center gap-3 p-4">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-lavender text-brand-hover" aria-hidden="true">
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-2xl font-bold leading-7 text-ink">{value}</p>
        <p className="text-[14px] leading-5 text-ink-2">{label}</p>
        {hint && <p className="text-[14px] leading-5 text-ink-2">{hint}</p>}
      </div>
    </div>
  );
}
