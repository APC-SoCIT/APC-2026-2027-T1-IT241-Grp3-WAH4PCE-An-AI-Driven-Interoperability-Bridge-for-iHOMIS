'use client';
import SectionCard from './SectionCard';
import { FieldError } from './FormField';

interface ConsentSectionProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  onViewForm: () => void;
  /** Who the record would be sent to, e.g. "DOH". */
  recipient: string;
  error?: string;
}

/** Data privacy consent: the whole row is the tap target for the checkbox. */
export default function ConsentSection({ checked, onChange, onViewForm, recipient, error }: ConsentSectionProps) {
  return (
    <SectionCard title="Privacy Consent" subtitle="Required before the record can be saved.">
      <label className={`flex min-h-[44px] cursor-pointer items-start gap-2 rounded-lg border p-2 ${error ? 'border-error' : 'border-border-input'}`}>
        <span className="consent-checkbox-wrapper">
          <input
            type="checkbox"
            checked={checked}
            onChange={e => onChange(e.target.checked)}
            className="consent-checkbox"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'consent-error' : undefined}
          />
          <span className="consent-checkmark" />
        </span>
        <span className="min-w-0 pt-2">
          <span className="block text-[16px] font-semibold text-text-primary">Patient has read and agreed to the Data Privacy Consent Form</span>
          <span className="block text-[14px] text-text-secondary">Required by the Data Privacy Act of 2012 (Republic Act 10173).</span>
        </span>
      </label>
      {error && <FieldError id="consent-error">{error}</FieldError>}
      <button type="button" onClick={onViewForm} className="consent-view-link mt-2">View Patient Consent Form</button>
      {!checked && (
        <p className="consent-warning mt-2 text-[14px]">
          Without consent, this record cannot be sent to {recipient}.
        </p>
      )}
    </SectionCard>
  );
}
