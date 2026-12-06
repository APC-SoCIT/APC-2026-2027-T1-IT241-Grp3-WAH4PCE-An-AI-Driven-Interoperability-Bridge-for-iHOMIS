'use client';
import { useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import EmptyState from '@/components/EmptyState';
import { SelectField } from '@/components/FormControls';
import { TransactionCards, TransactionTable, useTxMappings, type Tx } from '@/components/TransactionViews';

async function safeFetch(url: string) {
  const res = await fetch(url);
  const text = await res.text();
  try { return JSON.parse(text); } catch { return { success: false, data: [], total: 0 }; }
}

export default function TransactionsPage() {
  const [transactions, setTransactions] = useState<Tx[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [page, setPage] = useState(0);
  const limit = 15;

  const fetchTransactions = async () => {
    const params = new URLSearchParams({ limit: String(limit), offset: String(page * limit) });
    if (statusFilter) params.set('status', statusFilter);
    if (sourceFilter) params.set('source', sourceFilter);
    const data = await safeFetch(`/api/transactions?${params.toString()}`);
    if (data.success) { setTransactions(data.data || []); setTotal(data.total || 0); }
    setLoading(false);
  };

  useEffect(() => { setLoading(true); fetchTransactions(); }, [statusFilter, sourceFilter, page]);
  useEffect(() => { const i = setInterval(fetchTransactions, 15000); return () => clearInterval(i); }, [statusFilter, sourceFilter, page]);

  const totalPages = Math.ceil(total / limit);
  const txMappings = useTxMappings(transactions);
  const from = total === 0 ? 0 : page * limit + 1;
  const to = Math.min(total, page * limit + transactions.length);

  return (
    <AppShell>
      <PageHeader
        title="Transactions"
        subtitle={`Every record sent between iHOMIS and WAH · ${total} in total`}
      />

      <div className="mb-4 grid grid-cols-1 items-end gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
        <SelectField id="status-filter" label="Status" value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setPage(0); }}>
          <option value="">All statuses</option>
          <option value="SUCCESS">Success</option>
          <option value="PENDING">Pending</option>
          <option value="TRANSFORMING">Transforming</option>
          <option value="QUARANTINED">Quarantined</option>
          <option value="FAILED">Failed</option>
        </SelectField>
        <SelectField id="source-filter" label="Source" value={sourceFilter} onChange={e => { setSourceFilter(e.target.value); setPage(0); }}>
          <option value="">All sources</option>
          <option value="iHOMIS">iHOMIS (DOH)</option>
          <option value="WAH">WAH Hospital</option>
        </SelectField>
        <button type="button" onClick={() => { setLoading(true); fetchTransactions(); }} className="ipaas-btn ipaas-btn-secondary sm:col-span-2 lg:col-span-1">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="23 4 23 10 17 10" /><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" /></svg>
          Refresh
        </button>
      </div>

      {loading ? (
        <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading transactions">
          {[1, 2, 3, 4].map(i => <div key={i} className="skeleton h-[96px] motion-safe:animate-pulse" />)}
        </div>
      ) : transactions.length === 0 ? (
        <div className="ipaas-card">
          <EmptyState
            title="No transactions match"
            description={statusFilter || sourceFilter ? 'Try a different status or source.' : 'New transactions will appear here as soon as data is sent.'}
          />
        </div>
      ) : (
        <>
          <div className="ipaas-card hidden overflow-hidden md:block"><TransactionTable list={transactions} mappings={txMappings} /></div>
          <div className="md:hidden"><TransactionCards list={transactions} mappings={txMappings} /></div>
        </>
      )}

      {totalPages > 1 && (
        <nav aria-label="Pages" className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[14px] text-ink-2">Showing {from} to {to} of {total} records</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setPage(Math.max(0, page - 1))} disabled={page === 0} className="ipaas-btn ipaas-btn-secondary">Previous</button>
            <button type="button" onClick={() => setPage(Math.min(totalPages - 1, page + 1))} disabled={page >= totalPages - 1} className="ipaas-btn ipaas-btn-secondary">Next</button>
          </div>
        </nav>
      )}
    </AppShell>
  );
}
