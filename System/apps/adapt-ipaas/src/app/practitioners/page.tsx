'use client';

import { useEffect, useMemo, useState } from 'react';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import SectionCard from '@/components/SectionCard';
import MetricCard from '@/components/MetricCard';
import EmptyState from '@/components/EmptyState';
import Alert from '@/components/Alert';

interface PractitionerItem {
  code: string;
  display: string;
  active: boolean;
}

interface Provider {
  id: string;
  name: string;
  type: string;
  facilityCode: string;
  location: string;
  isActive: boolean;
  practitionerList?: PractitionerItem[];
}

export default function PractitionersPage() {
  const [providers, setProviders] = useState<Provider[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [providerStatus, setProviderStatus] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [practitionerStatus, setPractitionerStatus] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/providers');
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.error || 'Failed to load practitioner directory');
        if (!cancelled) {
          setProviders(json.data || []);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load directory');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const filteredProviders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return providers.filter(p => {
      const list = p.practitionerList || [];
      if (providerStatus === 'ACTIVE' && !p.isActive) return false;
      if (providerStatus === 'INACTIVE' && p.isActive) return false;
      if (practitionerStatus !== 'ALL') {
        const want = practitionerStatus === 'ACTIVE';
        if (!list.some(pr => pr.active === want)) return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.facilityCode || '').toLowerCase().includes(q) ||
        (p.location || '').toLowerCase().includes(q) ||
        list.some(pr => pr.display.toLowerCase().includes(q) || pr.code.toLowerCase().includes(q))
      );
    });
  }, [providers, search, providerStatus, practitionerStatus]);

  const totalPractitioners = useMemo(
    () => filteredProviders.reduce((sum, p) => sum + (p.practitionerList?.length || 0), 0),
    [filteredProviders]
  );
  const activeProvidersCount = useMemo(
    () => filteredProviders.filter(p => p.isActive).length,
    [filteredProviders]
  );

  return (
    <AppShell>
      <PageHeader
        eyebrow="Gateway Directory"
        title="Practitioners"
        subtitle="Directory of clinicians synced across registered healthcare providers."
      />

      {error && <Alert tone="error" title="Error" className="mb-4">{error}</Alert>}

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <MetricCard
          label="Providers"
          value={filteredProviders.length}
          icon={<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" /><path d="M10 6h4" /><path d="M10 10h4" /><path d="M10 14h4" /></svg>}
        />
        <MetricCard
          label="Active Providers"
          value={activeProvidersCount}
          icon={<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><polyline points="8 12.5 11 15.5 16 9" /></svg>}
        />
        <MetricCard
          label="Practitioners"
          value={totalPractitioners}
          icon={<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>}
        />
      </div>

      <div className="ipaas-card mb-6 flex flex-wrap items-center gap-3 p-4">
        <input
          type="search"
          placeholder="Search provider, clinician, or code..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="ipaas-input min-w-[220px] flex-1"
        />
        <select
          value={providerStatus}
          onChange={e => setProviderStatus(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE')}
          className="ipaas-input w-44"
        >
          <option value="ALL">All Providers</option>
          <option value="ACTIVE">Active Providers</option>
          <option value="INACTIVE">Inactive Providers</option>
        </select>
        <select
          value={practitionerStatus}
          onChange={e => setPractitionerStatus(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE')}
          className="ipaas-input w-48"
        >
          <option value="ALL">All Practitioners</option>
          <option value="ACTIVE">Active Practitioners</option>
          <option value="INACTIVE">Inactive Practitioners</option>
        </select>
      </div>

      {loading ? (
        <div className="ipaas-card p-6 text-ink-2">Loading practitioners...</div>
      ) : filteredProviders.length === 0 ? (
        <div className="ipaas-card">
          <EmptyState
            title="No providers or practitioners found"
            description="Add practitioners inside the Providers tab to populate this directory."
          />
        </div>
      ) : (
        <div className="space-y-4">
          {filteredProviders.map(provider => {
            const list = provider.practitionerList || [];
            return (
              <SectionCard
                key={provider.id}
                title={provider.name}
                subtitle={`Facility Code: ${provider.facilityCode || '-'} • ${provider.location || 'No location'}`}
                actions={
                  <span
                    className={`inline-flex rounded-full px-3 py-1 text-[13px] font-semibold ${
                      provider.isActive ? 'bg-success-bg text-success-fg' : 'bg-pending-bg text-pending-fg'
                    }`}
                  >
                    {provider.isActive ? 'Active' : 'Inactive'}
                  </span>
                }
                flush
              >
                {list.length === 0 ? (
                  <p className="p-4 text-[14px] text-ink-2">No practitioners synced for this provider yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[15px]">
                      <thead className="border-b border-line-soft bg-canvas text-[13px] font-bold uppercase text-ink-2">
                        <tr>
                          <th className="px-4 py-2.5">Practitioner</th>
                          <th className="px-4 py-2.5">Code</th>
                          <th className="px-4 py-2.5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line-soft">
                        {list.map(pr => (
                          <tr key={`${provider.id}-${pr.code}`}>
                            <td className="px-4 py-3 font-medium text-ink">{pr.display}</td>
                            <td className="px-4 py-3 font-mono text-[14px] text-ink-2">{pr.code}</td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex rounded-full px-2.5 py-0.5 text-[13px] font-semibold ${
                                  pr.active ? 'bg-success-bg text-success-fg' : 'bg-pending-bg text-pending-fg'
                                }`}
                              >
                                {pr.active ? 'Active' : 'Inactive'}
                              </span>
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
    </AppShell>
  );
}
