'use client';
import { useId } from 'react';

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
    <div>
      <label htmlFor={id} className="portal-label">
        {label}{required && <span style={{ color: 'var(--color-error)' }}> *</span>}
      </label>
      <input
        id={id}
        type={type}
        className="portal-input"
        value={value ?? ''}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        style={error ? { borderColor: 'var(--color-error)' } : undefined}
      />
      {error && (
        <p id={errorId} role="alert" className="text-xs mt-1" style={{ color: 'var(--color-error)' }}>
          {error}
        </p>
      )}
    </div>
  );
}

/** Non-blocking completeness hint shown in a section heading, e.g. "Optional · 3 of 8 filled". */
export function SectionStatus({ filled, total, optional = false }: { filled: number; total: number; optional?: boolean }) {
  return (
    <span className="ml-auto text-xs font-normal" style={{ color: 'var(--color-text-muted)' }}>
      {optional ? 'Optional · ' : ''}{filled} of {total} filled
    </span>
  );
}

/** Count how many of the given keys hold a non-blank value. Safe for missing keys. */
export function countFilled(form: Record<string, string | undefined>, keys: readonly string[]): number {
  return keys.filter(k => (form[k] ?? '').toString().trim() !== '').length;
}
