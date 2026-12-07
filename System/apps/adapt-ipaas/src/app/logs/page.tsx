'use client';

import { useCallback, useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import SectionCard from '@/components/SectionCard';
import EmptyState from '@/components/EmptyState';
import Alert from '@/components/Alert';

interface LogDate {
  date: string;
  count: number;
  sizeBytes: number;
}

interface LogSummary {
  id: string;
  timestamp: string;
  method: string;
  url: string;
  statusCode: number;
  durationMs: number;
  clientIp: string;
}

interface LogDetail {
  id: string;
  timestamp: string;
  content: string;
}

export default function SystemLogsPage() {
  const [dates, setDates] = useState<LogDate[]>([]);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [logs, setLogs] = useState<LogSummary[]>([]);
  const [selectedLog, setSelectedLog] = useState<LogDetail | null>(null);
  const [loadingDates, setLoadingDates] = useState(true);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDates = useCallback(async () => {
    try {
      const res = await fetch('/api/logs/dates');
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to load log dates');
      const list: LogDate[] = json.data || [];
      setDates(list);
      setSelectedDate(prev => prev || (list[0]?.date ?? null));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load logs');
    } finally {
      setLoadingDates(false);
    }
  }, []);

  const loadLogsForDate = useCallback(async (date: string) => {
    try {
      const res = await fetch(`/api/logs/${date}?limit=50`);
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to load logs');
      setLogs(json.data?.logs || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load logs');
    } finally {
      setLoadingLogs(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/logs/dates');
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.error || 'Failed to load log dates');
        const list: LogDate[] = json.data || [];
        if (!cancelled) {
          setDates(list);
          setSelectedDate(prev => prev || (list[0]?.date ?? null));
          setError(null);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load logs');
      } finally {
        if (!cancelled) setLoadingDates(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!selectedDate) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/logs/${selectedDate}?limit=50`);
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.error || 'Failed to load logs');
        if (!cancelled) {
          setLogs(json.data?.logs || []);
          setSelectedLog(null);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load logs');
      } finally {
        if (!cancelled) setLoadingLogs(false);
      }
    })();
    return () => { cancelled = true; };
  }, [selectedDate]);

  const openDetail = async (item: LogSummary) => {
    if (!selectedDate) return;
    try {
      const res = await fetch(`/api/logs/${selectedDate}/${item.id}`);
      const json = await res.json();
      if (res.ok && json.success) setSelectedLog(json.data);
    } catch {
      // Ignore transient read error
    }
  };

  return (
    <AppShell>
      <PageHeader
        eyebrow="Gateway Audit"
        title="System Logs"
        subtitle="Inspect date-grouped API gateway and ingestion audit logs."
        actions={
          <button
            type="button"
            onClick={() => {
              loadDates();
              if (selectedDate) loadLogsForDate(selectedDate);
            }}
            className="ipaas-btn ipaas-btn-secondary"
          >
            Refresh
          </button>
        }
      />

      {error && <Alert tone="error" title="Error" className="mb-4">{error}</Alert>}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-3">
          <SectionCard title="Log Dates" flush>
            {loadingDates ? (
              <p className="p-4 text-ink-2">Loading dates...</p>
            ) : dates.length === 0 ? (
              <p className="p-4 text-[14px] text-ink-2">No log dates recorded yet.</p>
            ) : (
              <div className="divide-y divide-line-soft">
                {dates.map(d => (
                  <button
                    key={d.date}
                    type="button"
                    onClick={() => setSelectedDate(d.date)}
                    className={`flex w-full items-center justify-between px-4 py-3 text-left text-[14px] ${
                      selectedDate === d.date ? 'bg-brand-tint font-bold text-brand-hover' : 'hover:bg-canvas'
                    }`}
                  >
                    <span>{d.date}</span>
                    <span className="rounded-full bg-lavender px-2.5 py-0.5 text-[12px] font-semibold text-ink">
                      {d.count}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </SectionCard>
        </div>

        <div className={selectedLog ? 'lg:col-span-5' : 'lg:col-span-9'}>
          <SectionCard title={selectedDate ? `Logs — ${selectedDate}` : 'Audit Entries'} flush>
            {loadingLogs ? (
              <p className="p-6 text-ink-2">Loading entries...</p>
            ) : logs.length === 0 ? (
              <EmptyState
                title="No system logs yet"
                description="API calls to ingest, providers, API keys, and settings will appear here."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[14px]">
                  <thead className="border-b border-line-soft bg-canvas text-[12px] font-bold uppercase text-ink-2">
                    <tr>
                      <th className="px-4 py-2.5">Method</th>
                      <th className="px-4 py-2.5">Endpoint</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5">Duration</th>
                      <th className="px-4 py-2.5">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-soft">
                    {logs.map(l => (
                      <tr
                        key={l.id}
                        onClick={() => openDetail(l)}
                        className={`cursor-pointer hover:bg-canvas/80 ${
                          selectedLog?.id === l.id ? 'bg-brand-tint/60' : ''
                        }`}
                      >
                        <td className="px-4 py-3 font-mono font-bold text-ink">{l.method}</td>
                        <td className="px-4 py-3 font-mono text-ink-2">{l.url}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${
                              l.statusCode < 400 ? 'bg-success-bg text-success-fg' : 'bg-danger-bg text-danger-fg'
                            }`}
                          >
                            {l.statusCode}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-ink-2">{l.durationMs}ms</td>
                        <td className="px-4 py-3 text-ink-2">{new Date(l.timestamp).toLocaleTimeString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        </div>

        {selectedLog && (
          <div className="lg:col-span-4">
            <SectionCard
              title="Log Detail"
              subtitle={new Date(selectedLog.timestamp).toLocaleString()}
              actions={
                <button type="button" onClick={() => setSelectedLog(null)} className="ipaas-btn ipaas-btn-secondary text-[13px]">
                  Close
                </button>
              }
            >
              <pre className="max-h-[520px] overflow-auto rounded-lg bg-canvas p-3 font-mono text-[13px] whitespace-pre-wrap text-ink">
                {selectedLog.content}
              </pre>
            </SectionCard>
          </div>
        )}
      </div>
    </AppShell>
  );
}
