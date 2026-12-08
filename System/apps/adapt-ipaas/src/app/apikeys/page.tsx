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

type ApiKeyRole = 'admin' | 'user';
interface Provider { id: string; name: string }
interface ApiKey {
  id: string; prefix: string; owner: string; providerId?: string;
  role: ApiKeyRole; rateLimit: number; isActive: boolean;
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
  const [editingKey, setEditingKey] = useState<ApiKey | null>(null);
  const [form, setForm] = useState({ owner: '', role: 'user' as ApiKeyRole, providerId: '', rateLimit: 100, isActive: true });
  const [saving, setSaving] = useState(false);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    tone: 'danger' | 'primary';
    action: () => Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [createdSecret, setCreatedSecret] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const [keys, provs] = await Promise.all([apiJson<ApiKey[]>('/api/apikeys'), apiJson<Provider[]>('/api/providers')]);
    setApiKeys(keys);
    setProviders(provs);
    setError(null);
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([apiJson<ApiKey[]>('/api/apikeys'), apiJson<Provider[]>('/api/providers')])
      .then(([keys, provs]) => { if (!cancelled) { setApiKeys(keys); setProviders(provs); setError(null); } })
      .catch(err => { if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load API keys'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const providerName = useCallback(
    (id?: string) => (!id ? '—' : providers.find(p => p.id === id)?.name || `${id.slice(0, 8)}...`),
    [providers]
  );

  const saveApiKey = async () => {
    setError(null);
    setSaving(true);
    try {
      const payload = {
        owner: form.owner.trim(),
        role: form.role,
        providerId: form.providerId || undefined,
        rateLimit: Number(form.rateLimit) || 100,
        isActive: form.isActive,
      };
      if (editingKey) {
        await apiJson(`/api/apikeys/${editingKey.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        setNotice(`Updated API key "${payload.owner}".`);
        setDialogOpen(false);
      } else {
        const created = await apiJson<{ key: string }>('/api/apikeys', { method: 'POST', body: JSON.stringify(payload) });
        setCreatedSecret(created.key);
      }
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save API key');
    } finally { setSaving(false); }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingKey) {
      setConfirmState({
        title: 'Confirm Edit API Key',
        message: `Save changes to API key "${form.owner.trim() || editingKey.owner}" (${editingKey.prefix}...)?`,
        confirmLabel: 'Save Changes',
        tone: 'primary',
        action: saveApiKey,
      });
      return;
    }
    await saveApiKey();
  };

  const runAction = async (fn: () => Promise<unknown>, msg: string) => {
    try { await fn(); setNotice(msg); await reload(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Action failed'); }
  };

  const handleToggleKeyStatus = () => {
    if (!editingKey) return;
    const revoking = editingKey.isActive;
    setConfirmState({
      title: revoking ? 'Revoke API Key' : 'Enable API Key',
      message: revoking
        ? `Revoke key ${editingKey.prefix}... (${editingKey.owner})? External gateways using this key will be blocked.`
        : `Re-enable key ${editingKey.prefix}... (${editingKey.owner})?`,
      confirmLabel: revoking ? 'Revoke' : 'Enable',
      tone: revoking ? 'danger' : 'primary',
      action: async () => {
        if (revoking) {
          await runAction(() => apiJson(`/api/apikeys/${editingKey.id}/revoke`, { method: 'POST' }), `Revoked ${editingKey.prefix}...`);
        } else {
          await runAction(() => apiJson(`/api/apikeys/${editingKey.id}`, { method: 'PUT', body: JSON.stringify({ isActive: true }) }), `Re-enabled ${editingKey.prefix}...`);
        }
        setEditingKey({ ...editingKey, isActive: !revoking });
        setForm({ ...form, isActive: !revoking });
      },
    });
  };

  const openModal = (k: ApiKey | null = null) => {
    setEditingKey(k);
    setForm(k ? {
      owner: k.owner, role: k.role, providerId: k.providerId || '', rateLimit: k.rateLimit, isActive: k.isActive,
    } : {
      owner: '', role: 'user', providerId: providers[0]?.id || '', rateLimit: 100, isActive: true,
    });
    setCreatedSecret(null);
    setDialogOpen(true);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return apiKeys.filter(k =>
      (statusFilter === 'ALL' || (statusFilter === 'ACTIVE') === k.isActive) &&
      (roleFilter === 'ALL' || k.role === roleFilter) &&
      (!q || [k.prefix, k.owner, providerName(k.providerId)].some(v => v.toLowerCase().includes(q)))
    );
  }, [apiKeys, search, statusFilter, roleFilter, providerName]);

  return (
    <AppShell>
      <PageHeader
        eyebrow="Gateway Security" title="API Keys"
        subtitle="Issue, rotate, and revoke X-API-Key credentials for connected healthcare providers."
        actions={<button type="button" onClick={() => openModal(null)} className="ipaas-btn ipaas-btn-primary">+ Generate Key</button>}
      />
      {error && <Alert tone="error" title="Error" className="mb-4">{error}</Alert>}
      {notice && <Alert tone="success" title="Updated" className="mb-4">{notice}</Alert>}

      <SectionCard
        title="Issued Keys"
        subtitle={`${filtered.length} of ${apiKeys.length} key${apiKeys.length === 1 ? '' : 's'}`}
        flush
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <input type="search" placeholder="Search owner, prefix, provider..." value={search} onChange={e => setSearch(e.target.value)} className="ipaas-input w-56" />
            <select value={statusFilter} onChange={e => setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'REVOKED')} className="ipaas-input w-36">
              <option value="ALL">All Status</option><option value="ACTIVE">Active</option><option value="REVOKED">Revoked</option>
            </select>
            <select value={roleFilter} onChange={e => setRoleFilter(e.target.value as 'ALL' | ApiKeyRole)} className="ipaas-input w-32">
              <option value="ALL">All Roles</option><option value="admin">Admin</option><option value="user">User</option>
            </select>
          </div>
        }
      >
        {loading ? <p className="p-6 text-ink-2">Loading API keys...</p> : filtered.length === 0 ? (
          <EmptyState
            title="No API keys yet"
            description="Generate an API key so external clinics and hospital gateways can authenticate."
            action={<button type="button" onClick={() => openModal(null)} className="ipaas-btn ipaas-btn-primary">Generate Key</button>}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[15px]">
              <thead className="border-b border-line-soft bg-canvas text-[13px] font-bold uppercase text-ink-2">
                <tr><th className="px-4 py-3">Prefix</th><th className="px-4 py-3">Owner</th><th className="px-4 py-3">Provider</th><th className="px-4 py-3">Role</th><th className="px-4 py-3">Rate Limit</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Actions</th></tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {filtered.map(k => (
                  <tr key={k.id} className="hover:bg-canvas/60">
                    <td className="px-4 py-3 font-mono text-[14px] font-semibold text-ink">{k.prefix}...</td>
                    <td className="px-4 py-3 font-medium text-ink">{k.owner}</td>
                    <td className="px-4 py-3 text-ink-2">{providerName(k.providerId)}</td>
                    <td className="px-4 py-3 text-[13px] font-semibold uppercase text-ink">{k.role}</td>
                    <td className="px-4 py-3 text-ink-2">{k.rateLimit}/min</td>
                    <td className="px-4 py-3"><span className={`inline-flex rounded-full px-3 py-1 text-[13px] font-semibold ${k.isActive ? 'bg-success-bg text-success-fg' : 'bg-danger-bg text-danger-fg'}`}>{k.isActive ? 'Active' : 'Revoked'}</span></td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button type="button" onClick={() => openModal(k)} className="ipaas-btn ipaas-btn-secondary text-[14px]">Edit</button>
                        <button
                          type="button"
                          onClick={() => setConfirmState({
                            title: 'Delete API Key',
                            message: `Delete key ${k.prefix}... (${k.owner})? This action cannot be undone.`,
                            confirmLabel: 'Delete',
                            tone: 'danger',
                            action: () => runAction(() => apiJson(`/api/apikeys/${k.id}`, { method: 'DELETE' }), `Deleted ${k.prefix}...`),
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

      {dialogOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="ipaas-card w-full max-w-lg p-6">
            <h2 className="text-xl font-bold text-ink">{editingKey ? 'Edit API Key' : 'Generate API Key'}</h2>
            {createdSecret ? (
              <div className="mt-4 space-y-4">
                <Alert tone="warning" title="Copy your secret key now">This full API key is only shown once. Store it securely.</Alert>
                <div className="rounded-lg border border-line-soft bg-canvas p-3 font-mono text-[14px] break-all text-ink">{createdSecret}</div>
                <div className="flex justify-end gap-3">
                  <button type="button" onClick={() => navigator.clipboard.writeText(createdSecret)} className="ipaas-btn ipaas-btn-secondary">Copy Key</button>
                  <button type="button" onClick={() => setDialogOpen(false)} className="ipaas-btn ipaas-btn-primary">Done</button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSave} className="mt-4 space-y-4">
                <TextField id="k-owner" label="Owner Name" required value={form.owner} onChange={e => setForm({ ...form, owner: e.target.value })} placeholder="WAH Tarlac Gateway" />
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <SelectField id="k-role" label="Role" value={form.role} onChange={e => setForm({ ...form, role: e.target.value as ApiKeyRole })}>
                    <option value="user">User (Provider Scoped)</option><option value="admin">Admin</option>
                  </SelectField>
                  <TextField id="k-rate" label="Rate Limit (req/min)" type="number" min={1} max={10000} value={form.rateLimit} onChange={e => setForm({ ...form, rateLimit: Number(e.target.value) })} />
                </div>
                <SelectField id="k-prov" label="Provider" required={form.role === 'user'} value={form.providerId} onChange={e => setForm({ ...form, providerId: e.target.value })}>
                  <option value="">Select provider...</option>
                  {providers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </SelectField>
                {editingKey && (
                  <SelectField id="k-status" label="Status" value={form.isActive ? 'active' : 'revoked'} onChange={e => setForm({ ...form, isActive: e.target.value === 'active' })}>
                    <option value="active">Active</option><option value="revoked">Revoked</option>
                  </SelectField>
                )}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-soft pt-4">
                  <div>
                    {editingKey && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleToggleKeyStatus}
                        className="ipaas-btn ipaas-btn-secondary"
                      >
                        {editingKey.isActive ? 'Revoke' : 'Enable'}
                      </button>
                    )}
                  </div>
                  <div className="flex gap-3">
                    <button type="button" onClick={() => setDialogOpen(false)} className="ipaas-btn ipaas-btn-secondary">Cancel</button>
                    <button type="submit" disabled={saving} className="ipaas-btn ipaas-btn-primary">{saving ? 'Saving...' : editingKey ? 'Save Changes' : 'Generate Key'}</button>
                  </div>
                </div>
              </form>
            )}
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
