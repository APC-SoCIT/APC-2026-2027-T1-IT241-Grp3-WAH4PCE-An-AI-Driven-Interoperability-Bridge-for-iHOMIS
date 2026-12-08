'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import SectionCard from '@/components/SectionCard';
import MetricCard from '@/components/MetricCard';
import EmptyState from '@/components/EmptyState';
import Alert from '@/components/Alert';
import ConfirmModal from '@/components/ConfirmModal';
import { SelectField, TextField } from '@/components/FormControls';
import { apiJson } from '@/lib/api-client';

interface PractitionerItem { code: string; display: string; active: boolean }
interface Provider {
  id: string; name: string; facilityCode: string; location: string;
  isActive: boolean; practitionerList?: PractitionerItem[];
}
interface EditTarget { providerId: string; originalCode: string }

export default function PractitionersPage() {
  const [providers, setProviders] = useState<Provider[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [providerStatus, setProviderStatus] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [practitionerStatus, setPractitionerStatus] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<EditTarget | null>(null);
  const [form, setForm] = useState({ providerId: '', code: '', display: '', active: true });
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
      .catch(err => { if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load directory'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const openModal = (providerId?: string, item?: PractitionerItem) => {
    setFormError(null);
    setEditTarget(item && providerId ? { providerId, originalCode: item.code } : null);
    setForm({
      providerId: providerId || providers[0]?.id || '',
      code: item?.code || '',
      display: item?.display || '',
      active: item ? item.active : true,
    });
    setModalOpen(true);
  };

  const savePractitioner = async () => {
    setFormError(null);
    setSaving(true);
    try {
      const code = form.code.trim();
      const display = form.display.trim();
      if (editTarget) {
        await apiJson('/api/practitioners', {
          method: 'PUT',
          body: JSON.stringify({
            providerId: editTarget.providerId,
            nextProviderId: form.providerId,
            originalCode: editTarget.originalCode,
            code,
            display,
            active: form.active,
          }),
        });
        setNotice(`Updated practitioner "${display}".`);
      } else {
        await apiJson('/api/practitioners', {
          method: 'POST',
          body: JSON.stringify({ providerId: form.providerId, code, display, active: form.active }),
        });
        setNotice(`Added practitioner "${display}".`);
      }
      setModalOpen(false);
      await reload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editTarget) {
      setConfirmState({
        title: 'Confirm Edit Practitioner',
        message: `Save changes to practitioner "${form.display.trim() || editTarget.originalCode}"?`,
        confirmLabel: 'Save Changes',
        tone: 'primary',
        action: savePractitioner,
      });
      return;
    }
    await savePractitioner();
  };

  const toggleStatus = async (providerId: string, pr: PractitionerItem) => {
    try {
      await apiJson('/api/practitioners', {
        method: 'PUT',
        body: JSON.stringify({ providerId, originalCode: pr.code, code: pr.code, display: pr.display, active: !pr.active }),
      });
      setNotice(`${!pr.active ? 'Enabled' : 'Disabled'} "${pr.display}".`);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update practitioner');
    }
  };

  const handleDelete = (providerId: string, pr: PractitionerItem) => {
    setConfirmState({
      title: 'Delete Practitioner',
      message: `Delete practitioner "${pr.display}" (${pr.code})? This action cannot be undone.`,
      confirmLabel: 'Delete',
      tone: 'danger',
      action: async () => {
        try {
          await apiJson(`/api/practitioners?providerId=${encodeURIComponent(providerId)}&code=${encodeURIComponent(pr.code)}`, {
            method: 'DELETE',
          });
          setNotice(`Deleted practitioner "${pr.display}".`);
          await reload();
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Failed to delete practitioner');
        }
      },
    });
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return providers.filter(p => {
      const list = p.practitionerList || [];
      return (
        (providerStatus === 'ALL' || (providerStatus === 'ACTIVE') === p.isActive) &&
        (practitionerStatus === 'ALL' || list.some(pr => pr.active === (practitionerStatus === 'ACTIVE'))) &&
        (!q || [p.name, p.facilityCode || '', p.location || ''].some(v => v.toLowerCase().includes(q)) ||
          list.some(pr => pr.display.toLowerCase().includes(q) || pr.code.toLowerCase().includes(q)))
      );
    });
  }, [providers, search, providerStatus, practitionerStatus]);

  const totalPractitioners = useMemo(() => filtered.reduce((s, p) => s + (p.practitionerList?.length || 0), 0), [filtered]);
  const activeProviders = useMemo(() => filtered.filter(p => p.isActive).length, [filtered]);

  return (
    <AppShell>
      <PageHeader
        eyebrow="Gateway Directory"
        title="Practitioners"
        subtitle="Manage clinicians synced across registered healthcare providers."
        actions={
          providers.length > 0 ? (
            <button type="button" onClick={() => openModal()} className="ipaas-btn ipaas-btn-primary">+ Add Practitioner</button>
          ) : (
            <Link href="/providers" className="ipaas-btn ipaas-btn-primary">+ Add Provider First</Link>
          )
        }
      />
      {error && <Alert tone="error" title="Error" className="mb-4">{error}</Alert>}
      {notice && <Alert tone="success" title="Updated" className="mb-4">{notice}</Alert>}

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <MetricCard label="Providers" value={filtered.length} icon={<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" /><path d="M10 6h4" /><path d="M10 10h4" /><path d="M10 14h4" /></svg>} />
        <MetricCard label="Active Providers" value={activeProviders} icon={<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><polyline points="8 12.5 11 15.5 16 9" /></svg>} />
        <MetricCard label="Practitioners" value={totalPractitioners} icon={<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>} />
      </div>

      <div className="ipaas-card mb-6 flex flex-wrap items-center gap-3 p-4">
        <input type="search" placeholder="Search provider, clinician, or code..." value={search} onChange={e => setSearch(e.target.value)} className="ipaas-input min-w-[220px] flex-1" />
        <select value={providerStatus} onChange={e => setProviderStatus(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE')} className="ipaas-input w-44">
          <option value="ALL">All Providers</option><option value="ACTIVE">Active Providers</option><option value="INACTIVE">Inactive Providers</option>
        </select>
        <select value={practitionerStatus} onChange={e => setPractitionerStatus(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE')} className="ipaas-input w-48">
          <option value="ALL">All Practitioners</option><option value="ACTIVE">Active Practitioners</option><option value="INACTIVE">Inactive Practitioners</option>
        </select>
      </div>

      {loading ? <div className="ipaas-card p-6 text-ink-2">Loading practitioners...</div> : filtered.length === 0 ? (
        <div className="ipaas-card">
          <EmptyState
            title="No providers or practitioners found"
            description={providers.length === 0 ? 'Create a provider first, then add clinicians directly here.' : 'Add a practitioner to populate this directory.'}
            action={
              providers.length > 0 ? (
                <button type="button" onClick={() => openModal()} className="ipaas-btn ipaas-btn-primary">Add Practitioner</button>
              ) : (
                <Link href="/providers" className="ipaas-btn ipaas-btn-primary">Go to Providers</Link>
              )
            }
          />
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map(provider => {
            const list = (provider.practitionerList || []).filter(pr =>
              practitionerStatus === 'ALL' || pr.active === (practitionerStatus === 'ACTIVE')
            );
            return (
              <SectionCard
                key={provider.id}
                title={provider.name}
                subtitle={`Facility Code: ${provider.facilityCode || '-'} • ${provider.location || 'No location'}`}
                actions={
                  <div className="flex items-center gap-2">
                    <span className={`inline-flex rounded-full px-3 py-1 text-[13px] font-semibold ${provider.isActive ? 'bg-success-bg text-success-fg' : 'bg-pending-bg text-pending-fg'}`}>{provider.isActive ? 'Active' : 'Inactive'}</span>
                    <button type="button" onClick={() => openModal(provider.id)} className="ipaas-btn ipaas-btn-secondary text-[13px]">+ Add Clinician</button>
                  </div>
                }
                flush
              >
                {list.length === 0 ? (
                  <div className="flex items-center justify-between p-4 text-[14px] text-ink-2">
                    <span>No practitioners match for this provider.</span>
                    <button type="button" onClick={() => openModal(provider.id)} className="ipaas-btn ipaas-btn-secondary text-[13px]">Add Practitioner</button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[15px]">
                      <thead className="border-b border-line-soft bg-canvas text-[13px] font-bold uppercase text-ink-2">
                        <tr>
                          <th className="px-4 py-2.5">Practitioner</th>
                          <th className="px-4 py-2.5">Code</th>
                          <th className="px-4 py-2.5">Status</th>
                          <th className="px-4 py-2.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line-soft">
                        {list.map(pr => (
                          <tr key={`${provider.id}-${pr.code}`} className="hover:bg-canvas/60">
                            <td className="px-4 py-3 font-medium text-ink">{pr.display}</td>
                            <td className="px-4 py-3 font-mono text-[14px] text-ink-2">{pr.code}</td>
                            <td className="px-4 py-3">
                              <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[13px] font-semibold ${pr.active ? 'bg-success-bg text-success-fg' : 'bg-pending-bg text-pending-fg'}`}>
                                {pr.active ? 'Active' : 'Inactive'}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex items-center gap-2">
                                <button type="button" onClick={() => toggleStatus(provider.id, pr)} className="ipaas-btn ipaas-btn-secondary text-[13px]">
                                  {pr.active ? 'Disable' : 'Enable'}
                                </button>
                                <button type="button" onClick={() => openModal(provider.id, pr)} className="ipaas-btn ipaas-btn-secondary text-[13px]">
                                  Edit
                                </button>
                                <button type="button" onClick={() => handleDelete(provider.id, pr)} className="ipaas-btn ipaas-btn-danger-quiet text-[13px]">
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
            );
          })}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="ipaas-card w-full max-w-lg p-6">
            <h2 className="text-xl font-bold text-ink">{editTarget ? 'Edit Practitioner' : 'Add Practitioner'}</h2>
            <p className="mt-1 text-[14px] text-ink-2">Assign a clinician code and status under a registered facility.</p>
            {formError && <Alert tone="error" title="Error" className="mt-4">{formError}</Alert>}
            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <SelectField id="pr-prov" label="Provider" required value={form.providerId} onChange={e => setForm({ ...form, providerId: e.target.value })}>
                <option value="">Select provider...</option>
                {providers.map(p => <option key={p.id} value={p.id}>{p.name} ({p.facilityCode})</option>)}
              </SelectField>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <TextField id="pr-code" label="Practitioner Code" required value={form.code} onChange={e => setForm({ ...form, code: e.target.value })} placeholder="MD-101" />
                <SelectField id="pr-status" label="Status" value={form.active ? 'active' : 'inactive'} onChange={e => setForm({ ...form, active: e.target.value === 'active' })}>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </SelectField>
              </div>
              <TextField id="pr-name" label="Full Name / Display" required value={form.display} onChange={e => setForm({ ...form, display: e.target.value })} placeholder="Dr. Maria Santos" />
              <div className="flex justify-end gap-3 border-t border-line-soft pt-4">
                <button type="button" onClick={() => setModalOpen(false)} className="ipaas-btn ipaas-btn-secondary">Cancel</button>
                <button type="submit" disabled={saving} className="ipaas-btn ipaas-btn-primary">{saving ? 'Saving...' : editTarget ? 'Save Changes' : 'Add Practitioner'}</button>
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
