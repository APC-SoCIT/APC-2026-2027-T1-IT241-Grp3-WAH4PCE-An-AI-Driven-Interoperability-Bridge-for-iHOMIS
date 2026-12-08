import type { ReactNode } from 'react';

interface StatTileProps {
  label: string;
  /** `undefined` while loading, `null` when the count could not be loaded. */
  value: number | null | undefined;
  icon: ReactNode;
  hint?: string;
}

/** White card, tinted icon tile, bold figure, readable label. */
export default function StatTile({ label, value, icon, hint }: StatTileProps) {
  return (
    <div className="wah-card flex items-center gap-3 p-4" aria-busy={value === undefined}>
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-accent-tint text-accent-hover" aria-hidden="true">
        {icon}
      </div>
      <div className="min-w-0">
        {value === undefined ? (
          <p className="flex h-7 items-center">
            <span className="h-5 w-12 rounded bg-bg-disabled motion-safe:animate-pulse" aria-hidden="true" />
            <span className="sr-only">Loading</span>
          </p>
        ) : (
          <p className="text-2xl font-bold leading-7 text-text-primary">
            {value === null ? <><span aria-hidden="true">—</span><span className="sr-only">Unavailable</span></> : value.toLocaleString()}
          </p>
        )}
        <p className="text-[14px] leading-5 text-text-secondary">{label}</p>
        {hint && value !== undefined && value !== null && <p className="text-[14px] leading-5 text-text-secondary">{hint}</p>}
      </div>
    </div>
  );
}
