import type { ReactNode } from 'react';

const svgProps = {
  width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const,
  'aria-hidden': true, className: 'shrink-0',
};

const icons = {
  check: <svg {...svgProps}><circle cx="12" cy="12" r="10" /><polyline points="8 12.5 11 15.5 16 9" /></svg>,
  clock: <svg {...svgProps}><circle cx="12" cy="12" r="10" /><polyline points="12 6.5 12 12 15.5 14" /></svg>,
  send: <svg {...svgProps}><line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></svg>,
  save: <svg {...svgProps}><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" /><polyline points="17 21 17 13 7 13 7 21" /><polyline points="7 3 7 8 15 8" /></svg>,
  download: <svg {...svgProps}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>,
  warn: <svg {...svgProps}><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" /></svg>,
  x: <svg {...svgProps}><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>,
  dash: <svg {...svgProps}><circle cx="12" cy="12" r="10" /><line x1="8" y1="12" x2="16" y2="12" /></svg>,
};

// Soft background with dark text of the same hue (AA contrast).
const tones = {
  neutral: 'bg-bg-disabled text-[#374151]',
  success: 'bg-success-bg text-success',
  info: 'bg-info-bg text-info',
  warning: 'bg-warning-bg text-warning',
  danger: 'bg-error-bg text-error',
};

const config: Record<string, { label: string; icon: ReactNode; tone: keyof typeof tones }> = {
  PENDING: { label: 'Pending', icon: icons.clock, tone: 'neutral' },
  QUEUED: { label: 'Queued', icon: icons.clock, tone: 'neutral' },
  LOCAL: { label: 'Local', icon: icons.dash, tone: 'neutral' },
  APPROVED: { label: 'Approved', icon: icons.check, tone: 'success' },
  COMPLETED: { label: 'Completed', icon: icons.check, tone: 'success' },
  SENT: { label: 'Sent', icon: icons.send, tone: 'success' },
  SAVED: { label: 'Saved', icon: icons.save, tone: 'info' },
  RECEIVED: { label: 'Received', icon: icons.download, tone: 'info' },
  DENIED: { label: 'Denied', icon: icons.x, tone: 'danger' },
  DECLINED: { label: 'Declined', icon: icons.x, tone: 'danger' },
  FAILED: { label: 'Failed', icon: icons.x, tone: 'danger' },
  REJECTED: { label: 'Rejected', icon: icons.x, tone: 'danger' },
  CONSENT_SIGNED: { label: 'Consent Signed', icon: icons.check, tone: 'success' },
  NO_CONSENT: { label: 'No Consent', icon: icons.warn, tone: 'danger' },
  FILLED: { label: 'Filled', icon: icons.check, tone: 'success' },
  MISSING: { label: 'Missing', icon: icons.dash, tone: 'warning' },
  // Generic outcomes, for use with a custom `label` (e.g. "Reachable", "HTTP 201")
  SUCCESS: { label: 'Success', icon: icons.check, tone: 'success' },
  WARNING: { label: 'Warning', icon: icons.warn, tone: 'warning' },
  ERROR: { label: 'Error', icon: icons.x, tone: 'danger' },
};

/** Full-pill status: colour + icon + text label, so colour is never the only signal. */
export default function StatusBadge({ status, label }: { status: string; label?: string }) {
  // An unknown status keeps its own name rather than being shown as something else.
  const known = config[status?.toUpperCase()];
  const { icon, tone } = known ?? { icon: icons.dash, tone: 'neutral' as const };
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-[14px] font-semibold leading-5 ${tones[tone]}`}>
      {icon}
      {label ?? known?.label ?? status}
    </span>
  );
}
