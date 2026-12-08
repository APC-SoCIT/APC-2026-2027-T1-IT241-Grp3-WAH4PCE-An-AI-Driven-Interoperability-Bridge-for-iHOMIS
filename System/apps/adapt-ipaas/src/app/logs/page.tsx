'use client';

import { useCallback, useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import SectionCard from '@/components/SectionCard';
import DropdownSelect from '@/components/DropdownSelect';
import EmptyState from '@/components/EmptyState';
import Alert from '@/components/Alert';
import { apiJson } from '@/lib/api-client';

const LOGS_PAGE_SIZE = 15;

interface LogDate { date: string; count: number }
interface LogSummary { id: string; timestamp: string; method: string; url: string; statusCode: number; durationMs: number }
interface LogDetail { id: string; timestamp: string; content: string }
interface LogsPageResponse { logs: LogSummary[]; total: number; page: number; limit: number; totalPages: number }

export default function SystemLogsPage() {
  const [dates, setDates] = useState<LogDate[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [methodFilter, setMethodFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [logs, setLogs] = useState<LogSummary[]>([]);
  const [selectedLog, setSelectedLog] = useState<LogDetail | null>(null);
  const [loadingDates, setLoadingDates] = useState(true);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const buildLogsUrl = useCallback((targetDate: string, targetPage: number) => {
    const qs = new URLSearchParams({ page: String(targetPage), limit: String(LOGS_PAGE_SIZE) });
    if (methodFilter !== 'ALL') qs.set('method', methodFilter);
    if (statusFilter !== 'ALL') qs.set('status', statusFilter);
    return `/api/logs/${targetDate}?${qs.toString()}`;
  }, [methodFilter, statusFilter]);

  const refresh = useCallback(async () => {
    try {
      const list = await apiJson<LogDate[]>('/api/logs/dates');
      setDates(list);
      const target = selectedDate || list[0]?.date || '';
      if (target) {
        setSelectedDate(target);
        const data = await apiJson<LogsPageResponse>(buildLogsUrl(target, page));
        setLogs(data.logs || []);
        setTotal(data.total ?? 0);
        setTotalPages(data.totalPages ?? 1);
      }
      setError(null);
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to load logs'); }
    finally { setLoadingDates(false); setLoadingLogs(false); }
  }, [selectedDate, page, buildLogsUrl]);

  useEffect(() => {
    let cancelled = false;
    apiJson<LogDate[]>('/api/logs/dates')
      .then(list => { if (!cancelled) { setDates(list); setSelectedDate(prev => prev || list[0]?.date || ''); setError(null); } })
      .catch(err => { if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load logs'); })
      .finally(() => { if (!cancelled) setLoadingDates(false); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!selectedDate) return;
    let cancelled = false;
    apiJson<LogsPageResponse>(buildLogsUrl(selectedDate, page))
      .then(data => {
        if (!cancelled) {
          setLogs(data.logs || []);
          setTotal(data.total ?? 0);
          setTotalPages(data.totalPages ?? 1);
          setSelectedLog(null);
        }
      })
      .catch(err => { if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load logs'); })
      .finally(() => { if (!cancelled) setLoadingLogs(false); });
    return () => { cancelled = true; };
  }, [selectedDate, page, buildLogsUrl]);

  const openDetail = (id: string) => {
    if (!selectedDate) return;
    apiJson<LogDetail>(`/api/logs/${selectedDate}/${id}`).then(setSelectedLog).catch(() => {});
  };

  const from = total === 0 ? 0 : (page - 1) * LOGS_PAGE_SIZE + 1;
  const to = Math.min(page * LOGS_PAGE_SIZE, total);

  return (
    <AppShell>
      <PageHeader
        eyebrow="Gateway Audit" title="System Logs" subtitle="Inspect date-grouped API gateway and ingestion audit logs."
        actions={<button type="button" onClick={refresh} className="ipaas-btn ipaas-btn-secondary">Refresh</button>}
      />
      {error && <Alert tone="error" title="Error" className="mb-4">{error}</Alert>}

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="w-full sm:w-64">
          <DropdownSelect
            id="log-date-filter"
            label="Log Date"
            value={selectedDate}
            disabled={loadingDates || dates.length === 0}
            options={dates.length > 0 ? dates.map(d => ({ value: d.date, label: `${d.date} (${d.count})` })) : [{ value: '', label: loadingDates ? 'Loading dates...' : 'No log dates' }]}
            onChange={val => { setSelectedDate(val); setPage(1); setSelectedLog(null); }}
          />
        </div>
        <div className="w-full sm:w-48">
          <DropdownSelect
            id="log-method-filter"
            label="Method"
            value={methodFilter}
            options={[
              { value: 'ALL', label: 'All methods' },
              { value: 'GET', label: 'GET' },
              { value: 'POST', label: 'POST' },
              { value: 'PUT', label: 'PUT' },
              { value: 'PATCH', label: 'PATCH' },
              { value: 'DELETE', label: 'DELETE' },
            ]}
            onChange={val => { setMethodFilter(val); setPage(1); setSelectedLog(null); }}
          />
        </div>
        <div className="w-full sm:w-52">
          <DropdownSelect
            id="log-status-filter"
            label="Status"
            value={statusFilter}
            options={[
              { value: 'ALL', label: 'All statuses' },
              { value: '2xx', label: '2xx (Success)' },
              { value: '4xx', label: '4xx (Client Error)' },
              { value: '5xx', label: '5xx (Server Error)' },
            ]}
            onChange={val => { setStatusFilter(val); setPage(1); setSelectedLog(null); }}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className={selectedLog ? 'lg:col-span-8' : 'lg:col-span-12'}>
          <SectionCard title={selectedDate ? `Logs — ${selectedDate}` : 'Audit Entries'} subtitle={total > 0 ? `${total} entries` : undefined} flush>
            {loadingLogs ? <p className="p-6 text-ink-2">Loading entries...</p> : logs.length === 0 ? (
              <EmptyState title="No system logs yet" description="API calls to ingest, providers, API keys, and settings will appear here." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[14px]">
                  <thead className="border-b border-line-soft bg-canvas text-[12px] font-bold uppercase text-ink-2">
                    <tr><th className="px-4 py-2.5">Method</th><th className="px-4 py-2.5">Endpoint</th><th className="px-4 py-2.5">Status</th><th className="px-4 py-2.5">Duration</th><th className="px-4 py-2.5">Time</th></tr>
                  </thead>
                  <tbody className="divide-y divide-line-soft">
                    {logs.map(l => (
                      <tr key={l.id} onClick={() => openDetail(l.id)} className={`cursor-pointer hover:bg-canvas/80 ${selectedLog?.id === l.id ? 'bg-brand-tint/60' : ''}`}>
                        <td className="px-4 py-3 font-mono font-bold text-ink">{l.method}</td>
                        <td className="px-4 py-3 font-mono text-ink-2">{l.url}</td>
                        <td className="px-4 py-3"><span className={`inline-flex rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${l.statusCode < 400 ? 'bg-success-bg text-success-fg' : 'bg-danger-bg text-danger-fg'}`}>{l.statusCode}</span></td>
                        <td className="px-4 py-3 text-ink-2">{l.durationMs}ms</td>
                        <td className="px-4 py-3 text-ink-2">{new Date(l.timestamp).toLocaleTimeString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
          {totalPages > 1 && (
            <nav aria-label="Pages" className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[14px] text-ink-2">Showing {from} to {to} of {total} logs</p>
              <div className="flex gap-2">
                <button type="button" onClick={() => setPage(Math.max(1, page - 1))} disabled={page <= 1} className="ipaas-btn ipaas-btn-secondary">Previous</button>
                <button type="button" onClick={() => setPage(Math.min(totalPages, page + 1))} disabled={page >= totalPages} className="ipaas-btn ipaas-btn-secondary">Next</button>
              </div>
            </nav>
          )}
        </div>

        {selectedLog && (
          <div className="lg:col-span-4">
            <SectionCard
              title="Log Detail" subtitle={new Date(selectedLog.timestamp).toLocaleString()}
              actions={<button type="button" onClick={() => setSelectedLog(null)} className="ipaas-btn ipaas-btn-secondary text-[13px]">Close</button>}
            >
              <pre className="max-h-[520px] overflow-auto rounded-lg bg-canvas p-3 font-mono text-[13px] whitespace-pre-wrap text-ink">{selectedLog.content}</pre>
            </SectionCard>
          </div>
        )}
      </div>
    </AppShell>
  );
}
