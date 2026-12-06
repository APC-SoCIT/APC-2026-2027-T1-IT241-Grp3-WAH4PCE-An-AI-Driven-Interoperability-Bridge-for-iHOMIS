import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react';

interface FieldShellProps {
  id: string;
  label: string;
  required?: boolean;
  helper?: string;
  error?: string;
  children: ReactNode;
}

/** Visible label above, optional "required" marker, helper text, and inline error with an icon. */
function FieldShell({ id, label, required, helper, error, children }: FieldShellProps) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1 block text-[16px] font-semibold text-ink">
        {label}
        {required && <span className="ml-1.5 text-[14px] font-normal text-ink-2">required</span>}
      </label>
      {children}
      {error ? (
        <p id={`${id}-msg`} className="mt-1 flex items-start gap-1.5 text-[14px] font-medium text-danger-fg">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mt-0.5 shrink-0">
            <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          {error}
        </p>
      ) : helper ? (
        <p id={`${id}-msg`} className="mt-1 text-[14px] text-ink-2">{helper}</p>
      ) : null}
    </div>
  );
}

type TextFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> & {
  id: string; label: string; helper?: string; error?: string;
  /** Red border without field-level text, when a banner already explains the problem. */
  invalid?: boolean;
};

export function TextField({ id, label, helper, error, invalid, required, ...rest }: TextFieldProps) {
  return (
    <FieldShell id={id} label={label} required={required} helper={helper} error={error}>
      <input
        id={id}
        required={required}
        aria-invalid={error || invalid ? true : undefined}
        aria-describedby={error || helper ? `${id}-msg` : undefined}
        className="ipaas-input"
        {...rest}
      />
    </FieldShell>
  );
}

type SelectFieldProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id'> & {
  id: string; label: string; helper?: string; error?: string;
};

export function SelectField({ id, label, helper, error, required, children, ...rest }: SelectFieldProps) {
  return (
    <FieldShell id={id} label={label} required={required} helper={helper} error={error}>
      <select
        id={id}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || helper ? `${id}-msg` : undefined}
        className="ipaas-input"
        {...rest}
      >
        {children}
      </select>
    </FieldShell>
  );
}

/** Track + thumb. The thumb only animates `left`, so toggling never changes the control's size. */
function SwitchTrack({ checked }: { checked: boolean }) {
  return (
    <span
      className={`relative inline-block h-7 w-12 shrink-0 rounded-full border-2 transition-colors ${checked ? 'border-brand bg-brand' : 'border-line-input bg-line-input'}`}
      aria-hidden="true"
    >
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-[left] motion-reduce:transition-none ${checked ? 'left-[22px]' : 'left-0.5'}`} />
    </span>
  );
}

/**
 * Accessible on/off switch (44px tap area).
 *
 * Two modes:
 *  - Single label (`label` [+ `status`]): the label sits to the right of the track.
 *  - Mode labels (`offLabel` + `onLabel`): both labels are ALWAYS rendered, one on each side of the
 *    track ("Algorithm  [switch]  AI"). Only their color/underline changes with `checked`, never their
 *    text or weight, so toggling cannot shift or reflow anything next to it.
 *    `label` is then used as the accessible name of the group (e.g. "Transformation mode").
 *
 * `busy` keeps the switch focusable and visually steady while a save is in flight (clicks are ignored);
 * `disabled` is for "state not known yet".
 */
export function Switch({ checked, onChange, disabled, busy, label, status, offLabel, onLabel }: {
  checked: boolean; onChange: () => void; disabled?: boolean; busy?: boolean; label: string; status?: string;
  offLabel?: string; onLabel?: string;
}) {
  const handleClick = () => { if (!busy && !disabled) onChange(); };

  if (offLabel && onLabel) {
    // Same weight for both labels (only color + underline differ) so widths never change.
    const labelClass = (active: boolean) =>
      `whitespace-nowrap text-[16px] font-semibold underline decoration-2 underline-offset-4 ${
        active ? 'text-ink decoration-brand' : 'text-ink-2 decoration-transparent'
      }`;
    return (
      <div role="group" aria-label={label} className="flex min-h-[44px] shrink-0 items-center gap-3">
        <span className={labelClass(!checked)}>{offLabel}</span>
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-label={`${label}: ${checked ? onLabel : offLabel}`}
          aria-busy={busy || undefined}
          disabled={disabled}
          onClick={handleClick}
          className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg disabled:opacity-60"
        >
          <SwitchTrack checked={checked} />
        </button>
        <span className={labelClass(checked)}>{onLabel}</span>
      </div>
    );
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-busy={busy || undefined}
      disabled={disabled}
      onClick={handleClick}
      className="flex min-h-[44px] items-center gap-3 rounded-lg pr-2 text-left disabled:opacity-60"
    >
      <SwitchTrack checked={checked} />
      <span className="text-[16px] font-semibold text-ink">
        {label}
        {status && <span className="ml-2 text-[14px] font-medium text-ink-2">{status}</span>}
      </span>
    </button>
  );
}
