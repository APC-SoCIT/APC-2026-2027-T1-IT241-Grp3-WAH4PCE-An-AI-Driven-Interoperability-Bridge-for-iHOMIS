'use client';

import { useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import SectionCard from '@/components/SectionCard';
import Alert from '@/components/Alert';
import { Switch } from '@/components/FormControls';
import { apiJson } from '@/lib/api-client';

export default function SettingsPage() {
  const [validatorDisabled, setValidatorDisabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiJson<{ validatorDisabled: boolean }>('/api/settings')
      .then(data => { if (!cancelled) setValidatorDisabled(Boolean(data.validatorDisabled)); })
      .catch(() => { if (!cancelled) setError('Failed to load settings.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      await apiJson('/api/settings', { method: 'PUT', body: JSON.stringify({ validatorDisabled }) });
      setSavedMsg('Gateway settings saved successfully.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Save failed'); }
    finally { setSaving(false); }
  };

  return (
    <AppShell>
      <PageHeader eyebrow="Gateway Configuration" title="Settings" subtitle="Configure FHIR schema validation and gateway pipeline controls." />
      {error && <Alert tone="error" title="Error" className="mb-4">{error}</Alert>}
      {savedMsg && <Alert tone="success" title="Saved" className="mb-4">{savedMsg}</Alert>}

      <SectionCard title="Validation Settings" subtitle="Controls whether /api/ingest enforces strict PH Core FHIR / HL7v2 validation">
        {loading ? <p className="text-ink-2">Loading settings...</p> : (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="max-w-xl">
                <div className="flex items-center gap-2">
                  <h3 className="text-[16px] font-bold text-ink">FHIR Schema Validation</h3>
                  <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${validatorDisabled ? 'bg-warn-bg text-warn-fg' : 'bg-success-bg text-success-fg'}`}>
                    {validatorDisabled ? 'Disabled' : 'Active'}
                  </span>
                </div>
                <p className="mt-1 text-[14px] text-ink-2">When active, all transformed FHIR R4 and HL7v2 payloads are validated against required PH Core fields before forwarding.</p>
              </div>
              <Switch checked={!validatorDisabled} onChange={() => setValidatorDisabled(v => !v)} label={!validatorDisabled ? 'Enabled' : 'Disabled'} />
            </div>
            <div className="flex justify-end border-t border-line-soft pt-4">
              <button type="button" onClick={handleSave} disabled={saving} className="ipaas-btn ipaas-btn-primary">{saving ? 'Saving...' : 'Save Changes'}</button>
            </div>
          </div>
        )}
      </SectionCard>
    </AppShell>
  );
}
