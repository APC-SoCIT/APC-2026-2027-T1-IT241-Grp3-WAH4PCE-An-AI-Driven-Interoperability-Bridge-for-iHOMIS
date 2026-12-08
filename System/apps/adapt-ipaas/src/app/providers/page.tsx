'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import SectionCard from '@/components/SectionCard';
import EmptyState from '@/components/EmptyState';
import Alert from '@/components/Alert';
import ConfirmModal from '@/components/ConfirmModal';
import { SelectField, TextField } from '@/components/FormControls';
import { apiJson } from '@/lib/api-client';

type ProviderType = 'hospital' | 'clinic' | 'laboratory' | 'pharmacy' | 'imaging' | 'other';
interface PractitionerItem { code: string; display: string; active: boolean }
interface Provider {
  id: string; name: string; type: ProviderType; facilityCode: string; location: string;
  baseUrl: string; practitionerListEndpoint?: string; practitionerList?: PractitionerItem[];
  gatewayAuthKey?: string; isActive: boolean;
}

const PROVIDER_TYPES: { value: ProviderType; label: string }[] = [
  { value: 'hospital', label: 'Hospital' }, { value: 'clinic', label: 'Clinic' },
  { value: 'laboratory', label: 'Laboratory' }, { value: 'pharmacy', label: 'Pharmacy' },
  { value: 'imaging', label: 'Imaging Center' }, { value: 'other', label: 'Other' },
];

const EMPTY_FORM = {
  name: '', type: 'hospital' as ProviderType, facilityCode: '', location: '',
  baseUrl: '', practitionerListEndpoint: '', gatewayAuthKey: '', practitionersText: '',
};

const parsePractitioners = (raw: string): PractitionerItem[] =>
  raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map((line, i) => {
    const [code, display, state] = line.split('|').map(s => s.trim());
    return display
      ? { code: code || `PRAC-${i + 1}`, display, active: (state || 'active').toLowerCase() !== 'inactive' }
      : { code: `PRAC-${i + 1}`, display: line, active: true };
  });

export default function ProvidersPage() {
  const [providers, setProviders] = useState<Provider[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | ProviderType>('ALL');
  const [editing, setEditing] = useState<Provider | null | undefined>(undefined);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    tone: 'danger' | 'primary';
    action: () => Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setProviders(await apiJson<Provider[]>('/api/providers'));
    setError(null);
  }, []);

  useEffect(() => {
    let cancelled = false;
    apiJson<Provider[]>('/api/providers')
      .then(data => { if (!cancelled) { setProviders(data); setError(null); } })
      .catch(err => { if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load providers'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const openModal = (p: Provider | null) => {
    setEditing(p);
    setFormError(null);
    setForm(p ? {
      name: p.name, type: p.type, facilityCode: p.facilityCode || '', location: p.location || '',
      baseUrl: p.baseUrl, practitionerListEndpoint: p.practitionerListEndpoint || '',
      gatewayAuthKey: p.gatewayAuthKey || '',
      practitionersText: (p.practitionerList || []).map(pr => `${pr.code} | ${pr.display} | ${pr.active ? 'active' : 'inactive'}`).join('\n'),
    } : EMPTY_FORM);
  };

  const saveProvider = async () => {
    setFormError(null);
    setSaving(true);
    try {
      const payload = {
        ...form, name: form.name.trim(), facilityCode: form.facilityCode.trim(),
        location: form.location.trim(), baseUrl: form.baseUrl.trim(),
        practitionerListEndpoint: form.practitionerListEndpoint.trim(), gatewayAuthKey: form.gatewayAuthKey.trim(),
        practitionerList: parsePractitioners(form.practitionersText),
      };
      await apiJson(editing ? `/api/providers/${editing.id}` : '/api/providers', {
        method: editing ? 'PUT' : 'POST', body: JSON.stringify(payload),
      });
      setEditing(undefined);
      setNotice(`${editing ? 'Updated' : 'Added'} "${payload.name}".`);
      await reload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Save failed');
    } finally { setSaving(false); }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editing) {
      setConfirmState({
        title: 'Confirm Edit Provider',
        message: `Save changes to "${form.name.trim() || editing.name}"?`,
        confirmLabel: 'Save Changes',
        tone: 'primary',
        action: saveProvider,
      });
      return;
    }
    await saveProvider();
  };

  const runAction = async (fn: () => Promise<unknown>, msg?: string) => {
    try { await fn(); if (msg) setNotice(msg); await reload(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Action failed'); }
  };

  const handleToggleStatus = () => {
    if (!editing) return;
    const nextActive = !editing.isActive;
    setConfirmState({
      title: `${nextActive ? 'Enable' : 'Disable'} Provider`,
      message: `${nextActive ? 'Enable' : 'Disable'} "${editing.name}"?`,
      confirmLabel: nextActive ? 'Enable' : 'Disable',
      tone: nextActive ? 'primary' : 'danger',
      action: async () => {
        setFormError(null);
        setSaving(true);
        try {
          await apiJson(`/api/providers/${editing.id}/status`, { method: 'POST', body: JSON.stringify({ active: nextActive }) });
          setEditing({ ...editing, isActive: nextActive });
          setNotice(`${nextActive ? 'Enabled' : 'Disabled'} "${editing.name}".`);
          await reload();
        } catch (err) {
          setFormError(err instanceof Error ? err.message : 'Status update failed');
        } finally { setSaving(false); }
      },
    });
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return providers.filter(p =>
      (statusFilter === 'ALL' || (statusFilter === 'ACTIVE') === p.isActive) &&
      (typeFilter === 'ALL' || p.type === typeFilter) &&
      (!q || [p.name, p.facilityCode, p.location, p.baseUrl].some(v => v.toLowerCase().includes(q)))
    );
  }, [providers, search, statusFilter, typeFilter]);

  return (
    <AppShell>
      <PageHeader
        eyebrow="Gateway Directory" title="Providers"
        subtitle="Manage registered healthcare facilities and gateway authentication endpoints."
        actions={<button type="button" onClick={() => openModal(null)} className="ipaas-btn ipaas-btn-primary">+ Add Provider</button>}
      />
      {error && <Alert tone="error" title="Error" className="mb-4">{error}</Alert>}
      {notice && <Alert tone="success" title="Success" className="mb-4">{notice}</Alert>}

      <SectionCard
        title="Registered Facilities"
        subtitle={`${filtered.length} of ${providers.length} provider${providers.length === 1 ? '' : 's'}`}
        flush
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <input type="search" placeholder="Search name, code, location..." value={search} onChange={e => setSearch(e.target.value)} className="ipaas-input w-56" />
            <select value={statusFilter} onChange={e => setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE')} className="ipaas-input w-36">
              <option value="ALL">All Status</option><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option>
            </select>
            <select value={typeFilter} onChange={e => setTypeFilter(e.target.value as 'ALL' | ProviderType)} className="ipaas-input w-40">
              <option value="ALL">All Types</option>
              {PROVIDER_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </div>
        }
      >
        {loading ? <p className="p-6 text-ink-2">Loading providers...</p> : filtered.length === 0 ? (
          <EmptyState
            title="No providers found"
            description="Register a hospital, clinic, or laboratory endpoint to connect through the gateway."
            action={<button type="button" onClick={() => openModal(null)} className="ipaas-btn ipaas-btn-primary">Add Provider</button>}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-[15px]">
              <thead className="border-b border-line-soft bg-canvas text-[13px] font-bold uppercase text-ink-2">
                <tr><th className="px-4 py-3">Facility</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Facility Code</th><th className="px-4 py-3">Endpoint URL</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Actions</th></tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {filtered.map(p => (
                  <tr key={p.id} className="hover:bg-canvas/60">
                    <td className="px-4 py-3"><p className="font-semibold text-ink">{p.name}</p><p className="text-[13px] text-ink-2">{p.location}</p></td>
                    <td className="px-4 py-3 capitalize text-ink">{p.type}</td>
                    <td className="px-4 py-3 font-mono text-[14px] text-ink">{p.facilityCode}</td>
                    <td className="px-4 py-3 font-mono text-[13px] text-ink-2">{p.baseUrl}</td>
                    <td className="px-4 py-3"><span className={`inline-flex rounded-full px-3 py-1 text-[13px] font-semibold ${p.isActive ? 'bg-success-bg text-success-fg' : 'bg-pending-bg text-pending-fg'}`}>{p.isActive ? 'Active' : 'Inactive'}</span></td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button type="button" onClick={() => openModal(p)} className="ipaas-btn ipaas-btn-secondary text-[14px]">Edit</button>
                        <button
                          type="button"
                          onClick={() => setConfirmState({
                            title: 'Delete Provider',
                            message: `Delete provider "${p.name}"? This action cannot be undone.`,
                            confirmLabel: 'Delete',
                            tone: 'danger',
                            action: () => runAction(() => apiJson(`/api/providers/${p.id}`, { method: 'DELETE' }), `Deleted "${p.name}".`),
                          })}
                          className="ipaas-btn ipaas-btn-danger-quiet text-[14px]"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {editing !== undefined && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="ipaas-card max-h-[90vh] w-full max-w-xl overflow-y-auto p-6">
            <h2 className="text-xl font-bold text-ink">{editing ? 'Edit Provider' : 'Add Provider'}</h2>
            <p className="mt-1 text-[14px] text-ink-2">Configure facility metadata and gateway endpoint.</p>
            {formError && <Alert tone="error" title="Validation error" className="mt-4">{formError}</Alert>}
            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <TextField id="p-name" label="Provider Name" required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Tarlac Provincial Hospital" />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <SelectField id="p-type" label="Type" required value={form.type} onChange={e => setForm({ ...form, type: e.target.value as ProviderType })}>
                  {PROVIDER_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                </SelectField>
                <TextField id="p-code" label="Facility Code" required value={form.facilityCode} onChange={e => setForm({ ...form, facilityCode: e.target.value })} placeholder="DOH-03-001" />
              </div>
              <TextField id="p-loc" label="Location" required value={form.location} onChange={e => setForm({ ...form, location: e.target.value })} placeholder="Tarlac City, Region III" />
              <TextField id="p-url" label="Base Endpoint URL" required value={form.baseUrl} onChange={e => setForm({ ...form, baseUrl: e.target.value })} placeholder="https://clinic.example.com/api" />
              <TextField id="p-key" label="Gateway Auth Key" required value={form.gatewayAuthKey} onChange={e => setForm({ ...form, gatewayAuthKey: e.target.value })} placeholder="Secret X-Gateway-Auth key" />
              <TextField id="p-prac-url" label="Practitioner List Endpoint" value={form.practitionerListEndpoint} onChange={e => setForm({ ...form, practitionerListEndpoint: e.target.value })} placeholder="https://clinic.example.com/fhir/Practitioner" />
              <div>
                <label htmlFor="p-prac" className="mb-1 block text-[16px] font-semibold text-ink">Practitioners <span className="text-[14px] font-normal text-ink-2">(1 per line: code | Name | active)</span></label>
                <textarea id="p-prac" rows={3} className="ipaas-input font-mono text-[14px]" value={form.practitionersText} onChange={e => setForm({ ...form, practitionersText: e.target.value })} placeholder="MD-101 | Dr. Maria Santos | active" />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-soft pt-4">
                <div>
                  {editing && (
                    <button type="button" disabled={saving} onClick={handleToggleStatus} className="ipaas-btn ipaas-btn-secondary">
                      {editing.isActive ? 'Disable' : 'Enable'}
                    </button>
                  )}
                </div>
                <div className="flex gap-3">
                  <button type="button" onClick={() => setEditing(undefined)} className="ipaas-btn ipaas-btn-secondary">Cancel</button>
                  <button type="submit" disabled={saving} className="ipaas-btn ipaas-btn-primary">{saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Provider'}</button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
      <ConfirmModal
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel}
        tone={confirmState?.tone}
        busy={confirmBusy}
        onCancel={() => setConfirmState(null)}
        onConfirm={async () => {
          if (!confirmState) return;
          setConfirmBusy(true);
          try { await confirmState.action(); }
          finally { setConfirmBusy(false); setConfirmState(null); }
        }}
      />
    </AppShell>
  );
}
