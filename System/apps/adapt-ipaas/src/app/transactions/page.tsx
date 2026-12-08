'use client';
import { useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import EmptyState from '@/components/EmptyState';
import DropdownSelect, { type DropdownOption } from '@/components/DropdownSelect';
import AiModeSwitch from '@/components/AiModeSwitch';
import DatePicker from '@/components/DatePicker';
import { TransactionCards, TransactionTable, useTxMappings, type Tx } from '@/components/TransactionViews';

async function safeFetch(url: string) {
  const res = await fetch(url);
  const text = await res.text();
  try { return JSON.parse(text); } catch { return { success: false, data: [], total: 0 }; }
}

const STATUS_OPTIONS: DropdownOption[] = [
  { value: '', label: 'All statuses' },
  { value: 'SUCCESS', label: 'Success' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'TRANSFORMING', label: 'Transforming' },
  { value: 'QUARANTINED', label: 'Quarantined' },
  { value: 'FAILED', label: 'Failed' },
];

const SOURCE_OPTIONS: DropdownOption[] = [
  { value: '', label: 'All sources' },
  { value: 'iHOMIS', label: 'iHOMIS (DOH)' },
  { value: 'WAH', label: 'WAH Hospital' },
];

const ENGINE_OPTIONS: DropdownOption[] = [
  { value: '', label: 'All engines' },
  { value: 'AI', label: 'AI' },
  { value: 'Algorithm', label: 'Algorithm' },
];

export default function TransactionsPage() {
  const [transactions, setTransactions] = useState<Tx[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [engineFilter, setEngineFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(0);
  const limit = 15;
  // Both values are YYYY-MM-DD, so string order is date order.
  const invalidRange = Boolean(fromDate && toDate && fromDate > toDate);

  const buildQuery = () => {
    const params = new URLSearchParams({ limit: String(limit), offset: String(page * limit) });
    if (statusFilter) params.set('status', statusFilter);
    if (sourceFilter) params.set('source', sourceFilter);
    if (engineFilter) params.set('engine', engineFilter);
    if (fromDate) params.set('from', fromDate);
    if (toDate) params.set('to', toDate);
    return `/api/transactions?${params.toString()}`;
  };

  const countsUrl = (month: string) => {
    const params = new URLSearchParams({ month });
    if (statusFilter) params.set('status', statusFilter);
    if (sourceFilter) params.set('source', sourceFilter);
    if (engineFilter) params.set('engine', engineFilter);
    return `/api/transactions/daily-counts?${params.toString()}`;
  };

  const loadTransactions = async () => {
    const data = await safeFetch(buildQuery());
    if (data.success) { setTransactions(data.data || []); setTotal(data.total || 0); }
    setLoading(false);
  };

  useEffect(() => {
    if (invalidRange) return;
    let mounted = true;
    const url = buildQuery();
    const run = () => {
      safeFetch(url).then(data => {
        if (!mounted) return;
        if (data.success) { setTransactions(data.data || []); setTotal(data.total || 0); }
        setLoading(false);
      });
    };
    run();
    const i = setInterval(run, 15000);
    return () => { mounted = false; clearInterval(i); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, sourceFilter, engineFilter, fromDate, toDate, page]);

  const totalPages = Math.ceil(total / limit);
  const txMappings = useTxMappings(transactions);
  const from = total === 0 ? 0 : page * limit + 1;
  const to = Math.min(total, page * limit + transactions.length);

  return (
    <AppShell>
      <PageHeader
        title="Transactions"
        subtitle={invalidRange ? 'Every record sent between iHOMIS and WAH' : `Every record sent between iHOMIS and WAH · ${total} in total`}
        actions={<AiModeSwitch />}
      />

      <div className="relative z-20 mb-4 grid grid-cols-1 items-end gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <DropdownSelect
          id="status-filter"
          label="Status"
          value={statusFilter}
          options={STATUS_OPTIONS}
          onChange={next => { setStatusFilter(next); setPage(0); }}
        />
        <DropdownSelect
          id="source-filter"
          label="Source"
          value={sourceFilter}
          options={SOURCE_OPTIONS}
          onChange={next => { setSourceFilter(next); setPage(0); }}
        />
        <DropdownSelect
          id="engine-filter"
          label="Engine"
          value={engineFilter}
          options={ENGINE_OPTIONS}
          onChange={next => { setEngineFilter(next); setPage(0); }}
        />
        <DatePicker
          id="from-date-filter"
          label="From Date"
          value={fromDate}
          countsUrl={countsUrl}
          invalid={invalidRange}
          describedBy={invalidRange ? 'date-range-error' : undefined}
          popoverClassName="left-0 sm:left-auto sm:right-0 lg:left-0 lg:right-auto"
          onChange={next => { setFromDate(next); setPage(0); }}
        />
        <DatePicker
          id="to-date-filter"
          label="To Date"
          value={toDate}
          countsUrl={countsUrl}
          invalid={invalidRange}
          describedBy={invalidRange ? 'date-range-error' : undefined}
          onChange={next => { setToDate(next); setPage(0); }}
        />
        <div className="flex gap-2 sm:col-span-2 lg:col-span-1">
          <button type="button" onClick={() => { setFromDate(''); setToDate(''); setPage(0); }} disabled={!fromDate && !toDate} className="ipaas-btn ipaas-btn-secondary flex-1">
            Clear dates
          </button>
          <button type="button" onClick={() => { setLoading(true); loadTransactions(); }} disabled={invalidRange} className="ipaas-btn ipaas-btn-secondary flex-1">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="23 4 23 10 17 10" /><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" /></svg>
            Refresh
          </button>
        </div>
        {invalidRange && (
          <p id="date-range-error" role="alert" className="col-span-full text-[16px] font-medium text-danger-fg">
            From Date is after To Date. Choose a From Date on or before the To Date.
          </p>
        )}
      </div>

      {invalidRange ? (
        <div className="ipaas-card">
          <EmptyState title="Check the date range" description="Fix the dates above to see transactions." />
        </div>
      ) : loading ? (
        <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading transactions">
          {[1, 2, 3, 4].map(i => <div key={i} className="skeleton h-[96px] motion-safe:animate-pulse" />)}
        </div>
      ) : transactions.length === 0 ? (
        <div className="ipaas-card">
          <EmptyState
            title="No transactions match"
            description={statusFilter || sourceFilter || engineFilter || fromDate || toDate ? 'Try a different status, source, engine, or date range.' : 'New transactions will appear here as soon as data is sent.'}
          />
        </div>
      ) : (
        <>
          <div className="ipaas-card hidden overflow-hidden md:block"><TransactionTable list={transactions} mappings={txMappings} showEngine /></div>
          <div className="md:hidden"><TransactionCards list={transactions} mappings={txMappings} /></div>
        </>
      )}

      {!invalidRange && totalPages > 1 && (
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
