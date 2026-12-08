interface FormActionsProps {
  saving: boolean;
  onSave: () => void;
  onSample: () => void;
  onClear: () => void;
  /** Number of problems stopping the save. */
  problems: number;
}

/** Bottom action bar: what is blocking the save, then the primary and secondary actions. */
export default function FormActions({ saving, onSave, onSample, onClear, problems }: FormActionsProps) {
  return (
    <div className="portal-card !border-border-strong p-4">
      <div role="alert">
        {problems > 0 && (
          <p className="mb-3 rounded-lg bg-error-bg px-3 py-2 text-[16px] font-semibold text-error">
            Not saved yet. Please fix the {problems === 1 ? 'highlighted item' : `${problems} highlighted items`} above.
          </p>
        )}
      </div>
      <div className="flex flex-col gap-3 sm:flex-row-reverse sm:flex-wrap">
        <button type="button" onClick={onSave} disabled={saving} className="portal-btn portal-btn-primary sm:min-w-[220px]">
          {saving ? 'Saving...' : 'Save Patient Record'}
        </button>
        <button type="button" onClick={onSample} disabled={saving} className="portal-btn portal-btn-secondary">Fill sample data</button>
        <button type="button" onClick={onClear} disabled={saving} className="portal-btn portal-btn-secondary sm:mr-auto">Clear form</button>
      </div>
    </div>
  );
}
