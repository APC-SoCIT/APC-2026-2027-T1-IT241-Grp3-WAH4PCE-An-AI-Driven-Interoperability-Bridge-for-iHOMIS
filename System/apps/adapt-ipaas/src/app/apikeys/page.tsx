'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import SectionCard from '@/components/SectionCard';
import EmptyState from '@/components/EmptyState';
import Alert from '@/components/Alert';

type ApiKeyRole = 'admin' | 'user';

interface Provider {
  id: string;
  name: string;
}

interface ApiKey {
  id: string;
  prefix: string;
  owner: string;
  providerId?: string;
  role: ApiKeyRole;
  rateLimit: number;
  isActive: boolean;
  createdAt: string;
  lastUsedAt: string;
}

export default function ApiKeysPage() {
  const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'REVOKED'>('ALL');
  const [roleFilter, setRoleFilter] = useState<'ALL' | ApiKeyRole>('ALL');

  const [dialogOpen, setDialogOpen] = useState(false);
  const [owner, setOwner] = useState('');
  const [role, setRole] = useState<ApiKeyRole>('user');
  const [providerId, setProviderId] = useState('');
  const [rateLimit, setRateLimit] = useState(100);
  const [creating, setCreating] = useState(false);
  const [createdSecret, setCreatedSecret] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [kRes, pRes] = await Promise.all([fetch('/api/apikeys'), fetch('/api/providers')]);
      const [kJson, pJson] = await Promise.all([kRes.json(), pRes.json()]);
      if (!kRes.ok || !kJson.success) throw new Error(kJson.error || 'Failed to load API keys');
      setApiKeys(kJson.data || []);
      setProviders(pJson.data || []);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load API keys');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [kRes, pRes] = await Promise.all([fetch('/api/apikeys'), fetch('/api/providers')]);
        const [kJson, pJson] = await Promise.all([kRes.json(), pRes.json()]);
        if (!kRes.ok || !kJson.success) throw new Error(kJson.error || 'Failed to load API keys');
        if (!cancelled) {
          setApiKeys(kJson.data || []);
          setProviders(pJson.data || []);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load API keys');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const providerName = useCallback((id?: string) => {
    if (!id) return '—';
    return providers.find(p => p.id === id)?.name || `${id.slice(0, 8)}...`;
  }, [providers]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCreating(true);
    try {
      const res = await fetch('/api/apikeys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          owner: owner.trim(),
          role,
          providerId: providerId || undefined,
          rateLimit: Number(rateLimit) || 100,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to generate key');
      setCreatedSecret(json.data.key);
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate key');
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (k: ApiKey) => {
    if (!window.confirm(`Revoke key ${k.prefix}...?`)) return;
    try {
      const res = await fetch(`/api/apikeys/${k.id}/revoke`, { method: 'POST' });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to revoke key');
      setNotice(`Revoked ${k.prefix}...`);
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Revoke failed');
    }
  };

  const handleDelete = async (k: ApiKey) => {
    if (!window.confirm(`Delete key ${k.prefix}...? This cannot be undone.`)) return;
    try {
      const res = await fetch(`/api/apikeys/${k.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete key');
      setNotice(`Deleted ${k.prefix}...`);
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const openModal = () => {
    setOwner('');
    setRole('user');
    setProviderId(providers[0]?.id || '');
    setRateLimit(100);
    setCreatedSecret(null);
    setDialogOpen(true);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return apiKeys.filter(k => {
      if (statusFilter === 'ACTIVE' && !k.isActive) return false;
      if (statusFilter === 'REVOKED' && k.isActive) return false;
      if (roleFilter !== 'ALL' && k.role !== roleFilter) return false;
      if (!q) return true;
      return (
        k.prefix.toLowerCase().includes(q) ||
        k.owner.toLowerCase().includes(q) ||
        providerName(k.providerId).toLowerCase().includes(q)
      );
    });
  }, [apiKeys, search, statusFilter, roleFilter, providerName]);

  return (
    <AppShell>
      <PageHeader
        eyebrow="Gateway Security"
        title="API Keys"
        subtitle="Issue, rotate, and revoke X-API-Key credentials for connected healthcare providers."
        actions={
          <button type="button" onClick={openModal} className="ipaas-btn ipaas-btn-primary">
            + Generate Key
          </button>
        }
      />

      {error && <Alert tone="error" title="Error" className="mb-4">{error}</Alert>}
      {notice && <Alert tone="success" title="Updated" className="mb-4">{notice}</Alert>}

      <SectionCard
        title="Issued Keys"
        subtitle={`${filtered.length} of ${apiKeys.length} key${apiKeys.length === 1 ? '' : 's'}`}
        flush
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              placeholder="Search owner, prefix, provider..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="ipaas-input w-56"
            />
            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'REVOKED')}
              className="ipaas-input w-36"
            >
              <option value="ALL">All Status</option>
              <option value="ACTIVE">Active</option>
              <option value="REVOKED">Revoked</option>
            </select>
            <select
              value={roleFilter}
              onChange={e => setRoleFilter(e.target.value as 'ALL' | ApiKeyRole)}
              className="ipaas-input w-32"
            >
              <option value="ALL">All Roles</option>
              <option value="admin">Admin</option>
              <option value="user">User</option>
            </select>
          </div>
        }
      >
        {loading ? (
          <p className="p-6 text-ink-2">Loading API keys...</p>
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No API keys yet"
            description="Generate an API key so external clinics and hospital gateways can authenticate."
            action={
              <button type="button" onClick={openModal} className="ipaas-btn ipaas-btn-primary">
                Generate Key
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[15px]">
              <thead className="border-b border-line-soft bg-canvas text-[13px] font-bold uppercase text-ink-2">
                <tr>
                  <th className="px-4 py-3">Prefix</th>
                  <th className="px-4 py-3">Owner</th>
                  <th className="px-4 py-3">Provider</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Rate Limit</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {filtered.map(k => (
                  <tr key={k.id} className="hover:bg-canvas/60">
                    <td className="px-4 py-3 font-mono text-[14px] font-semibold text-ink">{k.prefix}...</td>
                    <td className="px-4 py-3 font-medium text-ink">{k.owner}</td>
                    <td className="px-4 py-3 text-ink-2">{providerName(k.providerId)}</td>
                    <td className="px-4 py-3 uppercase text-[13px] font-semibold text-ink">{k.role}</td>
                    <td className="px-4 py-3 text-ink-2">{k.rateLimit}/min</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-3 py-1 text-[13px] font-semibold ${
                          k.isActive ? 'bg-success-bg text-success-fg' : 'bg-danger-bg text-danger-fg'
                        }`}
                      >
                        {k.isActive ? 'Active' : 'Revoked'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        {k.isActive && (
                          <button type="button" onClick={() => handleRevoke(k)} className="ipaas-btn ipaas-btn-secondary text-[14px]">
                            Revoke
                          </button>
                        )}
                        <button type="button" onClick={() => handleDelete(k)} className="ipaas-btn ipaas-btn-danger-quiet text-[14px]">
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
          <div className="ipaas-card w-full max-w-lg p-6">
            <h2 className="text-xl font-bold text-ink">Generate API Key</h2>
            {createdSecret ? (
              <div className="mt-4 space-y-4">
                <Alert tone="warning" title="Copy your secret key now">
                  This full API key is only shown once. Store it securely.
                </Alert>
                <div className="rounded-lg border border-line-soft bg-canvas p-3 font-mono text-[14px] break-all text-ink">
                  {createdSecret}
                </div>
                <div className="flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => navigator.clipboard.writeText(createdSecret)}
                    className="ipaas-btn ipaas-btn-secondary"
                  >
                    Copy Key
                  </button>
                  <button type="button" onClick={() => setDialogOpen(false)} className="ipaas-btn ipaas-btn-primary">
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreate} className="mt-4 space-y-4">
                <div>
                  <label className="mb-1 block text-[15px] font-semibold text-ink">Owner Name *</label>
                  <input className="ipaas-input" value={owner} onChange={e => setOwner(e.target.value)} placeholder="WAH Tarlac Gateway" required />
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[15px] font-semibold text-ink">Role</label>
                    <select className="ipaas-input" value={role} onChange={e => setRole(e.target.value as ApiKeyRole)}>
                      <option value="user">User (Provider Scoped)</option>
                      <option value="admin">Admin</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[15px] font-semibold text-ink">Rate Limit (req/min)</label>
                    <input type="number" min={1} max={10000} className="ipaas-input" value={rateLimit} onChange={e => setRateLimit(Number(e.target.value))} />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-[15px] font-semibold text-ink">
                    Provider {role === 'user' ? '*' : '(Optional)'}
                  </label>
                  <select className="ipaas-input" value={providerId} onChange={e => setProviderId(e.target.value)} required={role === 'user'}>
                    <option value="">Select provider...</option>
                    {providers.map(p => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>
                <div className="flex justify-end gap-3 border-t border-line-soft pt-4">
                  <button type="button" onClick={() => setDialogOpen(false)} className="ipaas-btn ipaas-btn-secondary">Cancel</button>
                  <button type="submit" disabled={creating} className="ipaas-btn ipaas-btn-primary">
                    {creating ? 'Generating...' : 'Generate Key'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
