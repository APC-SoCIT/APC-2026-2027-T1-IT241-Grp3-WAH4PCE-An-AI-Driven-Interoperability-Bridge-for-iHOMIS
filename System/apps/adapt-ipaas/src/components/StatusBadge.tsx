import type { ReactNode } from 'react';

export type TxStatus = 'SUCCESS' | 'PENDING' | 'TRANSFORMING' | 'QUARANTINED' | 'FAILED';

const svgProps = {
  width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const,
  'aria-hidden': true, className: 'shrink-0',
};

const icons = {
  check: <svg {...svgProps}><circle cx="12" cy="12" r="10" /><polyline points="8 12.5 11 15.5 16 9" /></svg>,
  clock: <svg {...svgProps}><circle cx="12" cy="12" r="10" /><polyline points="12 6.5 12 12 15.5 14" /></svg>,
  pulse: <svg {...svgProps}><polyline points="2 12 6 12 9 4 15 20 18 12 22 12" /></svg>,
  warn: <svg {...svgProps}><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" /></svg>,
  x: <svg {...svgProps}><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>,
  dash: <svg {...svgProps}><circle cx="12" cy="12" r="10" /><line x1="8" y1="12" x2="16" y2="12" /></svg>,
};

const config: Record<TxStatus, { label: string; icon: ReactNode; cls: string }> = {
  SUCCESS: { label: 'Success', icon: icons.check, cls: 'bg-success-bg text-success-fg' },
  PENDING: { label: 'Pending', icon: icons.clock, cls: 'bg-pending-bg text-pending-fg' },
  TRANSFORMING: { label: 'Transforming', icon: icons.pulse, cls: 'bg-info-bg text-info-fg' },
  QUARANTINED: { label: 'Quarantined', icon: icons.warn, cls: 'bg-warn-bg text-warn-fg' },
  FAILED: { label: 'Failed', icon: icons.x, cls: 'bg-danger-bg text-danger-fg' },
};

/** Full-pill status: colour + icon + text label, so colour is never the only signal. */
export default function StatusBadge({ status }: { status: TxStatus | string }) {
  const { label, icon, cls } = config[status as TxStatus] ?? config.PENDING;
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-[14px] font-semibold leading-5 ${cls}`}>
      {icon}
      {label}
    </span>
  );
}

const stateConfig = {
  waiting: { label: 'Waiting', icon: icons.clock, cls: 'bg-warn-bg text-warn-fg border-warn-bd' },
  filled: { label: 'Filled', icon: icons.check, cls: 'bg-success-bg text-success-fg border-success-bd' },
  empty: { label: 'Empty', icon: icons.dash, cls: 'bg-warn-bg text-warn-fg border-warn-bd' },
};

/** Compact outlined badge for field or request state (Waiting, Filled, Empty). */
export function StateBadge({ state }: { state: keyof typeof stateConfig }) {
  const { label, icon, cls } = stateConfig[state];
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-[14px] font-semibold leading-5 ${cls}`}>
      {icon}
      {label}
    </span>
  );
}

const formatLabels: Record<string, string> = {
  HL7V2: 'HL7v2',
  FHIR_R4: 'FHIR R4',
  WAHTERMELON_PARTNER: 'Wahtermelon API',
};

export function formatLabel(fmt: string): string {
  return formatLabels[fmt] ?? fmt;
}

/** Message format tag. Plain text on a neutral tint, so it never competes with status colours. */
export function FormatBadge({ format }: { format: string }) {
  return (
    <span className="inline-flex items-center whitespace-nowrap rounded-md bg-lavender px-2 py-0.5 text-[14px] font-semibold leading-5 text-ink">
      {formatLabel(format)}
    </span>
  );
}
