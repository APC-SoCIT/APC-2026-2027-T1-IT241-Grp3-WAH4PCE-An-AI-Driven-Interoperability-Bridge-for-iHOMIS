'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import SectionCard from '@/components/SectionCard';
import EmptyState from '@/components/EmptyState';
import Alert from '@/components/Alert';

type ProviderType = 'hospital' | 'clinic' | 'laboratory' | 'pharmacy' | 'imaging' | 'other';

interface PractitionerItem {
  code: string;
  display: string;
  active: boolean;
}

interface Provider {
  id: string;
  name: string;
  type: ProviderType;
  facilityCode: string;
  location: string;
  baseUrl: string;
  practitionerListEndpoint?: string;
  practitionerList?: PractitionerItem[];
  gatewayAuthKey?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

const PROVIDER_TYPES: { value: ProviderType; label: string }[] = [
  { value: 'hospital', label: 'Hospital' },
  { value: 'clinic', label: 'Clinic' },
  { value: 'laboratory', label: 'Laboratory' },
  { value: 'pharmacy', label: 'Pharmacy' },
  { value: 'imaging', label: 'Imaging Center' },
  { value: 'other', label: 'Other' },
];

export default function ProvidersPage() {
  const [providers, setProviders] = useState<Provider[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | ProviderType>('ALL');

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Provider | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [type, setType] = useState<ProviderType>('hospital');
  const [facilityCode, setFacilityCode] = useState('');
  const [location, setLocation] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [practitionerListEndpoint, setPractitionerListEndpoint] = useState('');
  const [gatewayAuthKey, setGatewayAuthKey] = useState('');
  const [practitionersText, setPractitionersText] = useState('');

  const loadProviders = useCallback(async () => {
    try {
      const res = await fetch('/api/providers');
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to load providers');
      setProviders(json.data || []);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load providers');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/providers');
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.error || 'Failed to load providers');
        if (!cancelled) {
          setProviders(json.data || []);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load providers');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setType('hospital');
    setFacilityCode('');
    setLocation('');
    setBaseUrl('');
    setPractitionerListEndpoint('');
    setGatewayAuthKey('');
    setPractitionersText('');
    setFormError(null);
    setDialogOpen(true);
  };

  const openEdit = (p: Provider) => {
    setEditing(p);
    setName(p.name);
    setType(p.type);
    setFacilityCode(p.facilityCode || '');
    setLocation(p.location || '');
    setBaseUrl(p.baseUrl);
    setPractitionerListEndpoint(p.practitionerListEndpoint || '');
    setGatewayAuthKey(p.gatewayAuthKey || '');
    setPractitionersText(
      (p.practitionerList || []).map(pr => `${pr.code} | ${pr.display} | ${pr.active ? 'active' : 'inactive'}`).join('\n')
    );
    setFormError(null);
    setDialogOpen(true);
  };

  const parsePractitioners = (raw: string): PractitionerItem[] => {
    return raw
      .split(/\r?\n/)
      .map(line => line.trim())
      .filter(Boolean)
      .map((line, idx) => {
        const parts = line.split('|').map(s => s.trim());
        if (parts.length >= 2) {
          return {
            code: parts[0] || `PRAC-${idx + 1}`,
            display: parts[1],
            active: (parts[2] || 'active').toLowerCase() !== 'inactive',
          };
        }
        return { code: `PRAC-${idx + 1}`, display: line, active: true };
      });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim() || !facilityCode.trim() || !location.trim() || !baseUrl.trim() || !gatewayAuthKey.trim()) {
      setFormError('Please fill in all required fields.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        type,
        facilityCode: facilityCode.trim(),
        location: location.trim(),
        baseUrl: baseUrl.trim(),
        practitionerListEndpoint: practitionerListEndpoint.trim(),
        gatewayAuthKey: gatewayAuthKey.trim(),
        practitionerList: parsePractitioners(practitionersText),
      };
      const url = editing ? `/api/providers/${editing.id}` : '/api/providers';
      const method = editing ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to save provider');
      setDialogOpen(false);
      setNotice(editing ? `Updated "${payload.name}".` : `Added "${payload.name}".`);
      loadProviders();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (p: Provider) => {
    try {
      const res = await fetch(`/api/providers/${p.id}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: !p.isActive }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to update status');
      loadProviders();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed');
    }
  };

  const handleDelete = async (p: Provider) => {
    if (!window.confirm(`Delete provider "${p.name}"? This cannot be undone.`)) return;
    try {
      const res = await fetch(`/api/providers/${p.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete provider');
      setNotice(`Deleted "${p.name}".`);
      loadProviders();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return providers.filter(p => {
      if (statusFilter === 'ACTIVE' && !p.isActive) return false;
      if (statusFilter === 'INACTIVE' && p.isActive) return false;
      if (typeFilter !== 'ALL' && p.type !== typeFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.facilityCode.toLowerCase().includes(q) ||
        p.location.toLowerCase().includes(q) ||
        p.baseUrl.toLowerCase().includes(q)
      );
    });
  }, [providers, search, statusFilter, typeFilter]);

  return (
    <AppShell>
      <PageHeader
        eyebrow="Gateway Directory"
        title="Providers"
        subtitle="Manage registered healthcare facilities and gateway authentication endpoints."
        actions={
          <button type="button" onClick={openCreate} className="ipaas-btn ipaas-btn-primary">
            + Add Provider
          </button>
        }
      />

      {error && <Alert tone="error" title="Error" className="mb-4">{error}</Alert>}
      {notice && <Alert tone="success" title="Success" className="mb-4">{notice}</Alert>}

      <SectionCard
        title="Registered Facilities"
        subtitle={`${filtered.length} of ${providers.length} provider${providers.length === 1 ? '' : 's'}`}
        flush
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              placeholder="Search name, code, location..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="ipaas-input w-56"
            />
            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE')}
              className="ipaas-input w-36"
            >
              <option value="ALL">All Status</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
            <select
              value={typeFilter}
              onChange={e => setTypeFilter(e.target.value as 'ALL' | ProviderType)}
              className="ipaas-input w-40"
            >
              <option value="ALL">All Types</option>
              {PROVIDER_TYPES.map(t => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </div>
        }
      >
        {loading ? (
          <p className="p-6 text-ink-2">Loading providers...</p>
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No providers found"
            description="Register a hospital, clinic, or laboratory endpoint to connect through the gateway."
            action={
              <button type="button" onClick={openCreate} className="ipaas-btn ipaas-btn-primary">
                Add Provider
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-[15px]">
              <thead className="border-b border-line-soft bg-canvas text-[13px] font-bold uppercase text-ink-2">
                <tr>
                  <th className="px-4 py-3">Facility</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Facility Code</th>
                  <th className="px-4 py-3">Endpoint URL</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {filtered.map(p => (
                  <tr key={p.id} className="hover:bg-canvas/60">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-ink">{p.name}</p>
                      <p className="text-[13px] text-ink-2">{p.location}</p>
                    </td>
                    <td className="px-4 py-3 capitalize text-ink">{p.type}</td>
                    <td className="px-4 py-3 font-mono text-[14px] text-ink">{p.facilityCode}</td>
                    <td className="px-4 py-3 font-mono text-[13px] text-ink-2">{p.baseUrl}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-3 py-1 text-[13px] font-semibold ${
                          p.isActive ? 'bg-success-bg text-success-fg' : 'bg-pending-bg text-pending-fg'
                        }`}
                      >
                        {p.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button type="button" onClick={() => handleToggleActive(p)} className="ipaas-btn ipaas-btn-secondary text-[14px]">
                          {p.isActive ? 'Disable' : 'Enable'}
                        </button>
                        <button type="button" onClick={() => openEdit(p)} className="ipaas-btn ipaas-btn-secondary text-[14px]">
                          Edit
                        </button>
                        <button type="button" onClick={() => handleDelete(p)} className="ipaas-btn ipaas-btn-danger-quiet text-[14px]">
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

      {dialogOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="ipaas-card max-h-[90vh] w-full max-w-xl overflow-y-auto p-6">
            <h2 className="text-xl font-bold text-ink">{editing ? 'Edit Provider' : 'Add Provider'}</h2>
            <p className="mt-1 text-[14px] text-ink-2">Configure facility metadata and gateway endpoint.</p>

            {formError && <Alert tone="error" title="Validation error" className="mt-4">{formError}</Alert>}

            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-[15px] font-semibold text-ink">Provider Name *</label>
                <input className="ipaas-input" value={name} onChange={e => setName(e.target.value)} placeholder="Tarlac Provincial Hospital" required />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[15px] font-semibold text-ink">Type *</label>
                  <select className="ipaas-input" value={type} onChange={e => setType(e.target.value as ProviderType)}>
                    {PROVIDER_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[15px] font-semibold text-ink">Facility Code *</label>
                  <input className="ipaas-input" value={facilityCode} onChange={e => setFacilityCode(e.target.value)} placeholder="DOH-03-001" required />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[15px] font-semibold text-ink">Location *</label>
                <input className="ipaas-input" value={location} onChange={e => setLocation(e.target.value)} placeholder="Tarlac City, Region III" required />
              </div>

              <div>
                <label className="mb-1 block text-[15px] font-semibold text-ink">Base Endpoint URL *</label>
                <input className="ipaas-input" value={baseUrl} onChange={e => setBaseUrl(e.target.value)} placeholder="https://clinic.example.com/api" required />
              </div>

              <div>
                <label className="mb-1 block text-[15px] font-semibold text-ink">Gateway Auth Key *</label>
                <input className="ipaas-input" value={gatewayAuthKey} onChange={e => setGatewayAuthKey(e.target.value)} placeholder="Secret X-Gateway-Auth key" required />
              </div>

              <div>
                <label className="mb-1 block text-[15px] font-semibold text-ink">Practitioner List Endpoint (Optional)</label>
                <input className="ipaas-input" value={practitionerListEndpoint} onChange={e => setPractitionerListEndpoint(e.target.value)} placeholder="https://clinic.example.com/fhir/Practitioner" />
              </div>

              <div>
                <label className="mb-1 block text-[15px] font-semibold text-ink">Practitioners (Optional, 1 per line: `code | Name | active`)</label>
                <textarea
                  rows={3}
                  className="ipaas-input font-mono text-[14px]"
                  value={practitionersText}
                  onChange={e => setPractitionersText(e.target.value)}
                  placeholder="MD-101 | Dr. Maria Santos | active"
                />
              </div>

              <div className="flex justify-end gap-3 border-t border-line-soft pt-4">
                <button type="button" onClick={() => setDialogOpen(false)} className="ipaas-btn ipaas-btn-secondary">Cancel</button>
                <button type="submit" disabled={saving} className="ipaas-btn ipaas-btn-primary">
                  {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Provider'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
