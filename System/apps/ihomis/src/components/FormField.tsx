'use client';
import { useId, type ReactNode } from 'react';

/** Inline error: icon + text, so colour is never the only signal. */
export function FieldError({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} className="mt-1 flex items-start gap-1.5 text-[14px] font-medium text-error">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mt-0.5 shrink-0">
        <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
      </svg>
      {children}
    </p>
  );
}

function FieldLabel({ htmlFor, label, required }: { htmlFor: string; label: string; required?: boolean }) {
  return (
    <label htmlFor={htmlFor} className="portal-label">
      {label}
      {required && <span className="ml-1.5 text-[14px] font-normal text-text-secondary">required</span>}
    </label>
  );
}

/**
 * Controlled text/number/date input used by the save form.
 *
 * IMPORTANT: this must stay a module-level component. Declaring it inside a page
 * component gives it a new identity on every render, so React remounts the <input>
 * on each keystroke and focus is lost after one character.
 */
interface FormFieldProps {
  label: string;
  value: string | undefined;
  onChange: (value: string) => void;
  type?: string;
  required?: boolean;
  placeholder?: string;
  error?: string;
}

export default function FormField({
  label, value, onChange, type = 'text', required = false, placeholder = '', error,
}: FormFieldProps) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className="min-w-0">
      <FieldLabel htmlFor={id} label={label} required={required} />
      <input
        id={id}
        type={type}
        className="portal-input"
        value={value ?? ''}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        aria-required={required || undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
      />
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </div>
  );
}

/** Dropdown with a linked, visible label. */
export function SelectField({ label, value, onChange, required = false, options }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  /** [stored value, displayed text] pairs */
  options: ReadonlyArray<readonly [string, string]>;
}) {
  const id = useId();
  return (
    <div className="min-w-0">
      <FieldLabel htmlFor={id} label={label} required={required} />
      <select id={id} className="portal-input" value={value} onChange={e => onChange(e.target.value)} aria-required={required || undefined}>
        {options.map(([optionValue, text]) => <option key={optionValue} value={optionValue}>{text}</option>)}
      </select>
    </div>
  );
}

/** Non-blocking completeness hint shown in a section heading, e.g. "Optional · 3 of 8 filled". */
export function SectionStatus({ filled, total, optional = false }: { filled: number; total: number; optional?: boolean }) {
  return (
    <span className="text-[14px] text-text-secondary">
      {optional ? 'Optional · ' : ''}{filled} of {total} filled
    </span>
  );
}

/** Count how many of the given keys hold a non-blank value. Safe for missing keys. */
export function countFilled(form: Record<string, string | undefined>, keys: readonly string[]): number {
  return keys.filter(k => (form[k] ?? '').toString().trim() !== '').length;
}
