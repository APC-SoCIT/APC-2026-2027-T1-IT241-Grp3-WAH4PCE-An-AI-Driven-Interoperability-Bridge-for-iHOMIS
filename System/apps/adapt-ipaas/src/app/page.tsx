'use client';
import Link from 'next/link';
import { useEffect, useState, useMemo, useCallback, useRef, type ReactNode } from 'react';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import SectionCard from '@/components/SectionCard';
import MetricCard from '@/components/MetricCard';
import EmptyState from '@/components/EmptyState';
import Toast from '@/components/Toast';
import { Switch } from '@/components/FormControls';
import { TransactionCards, TransactionTable, useTxMappings, type Tx } from '@/components/TransactionViews';

async function safeFetch(url: string) {
  const res = await fetch(url);
  const text = await res.text();
  try { return JSON.parse(text); } catch { return { success: false }; }
}

interface Metrics {
  total_records: number; success_count: number; pending_count: number;
  quarantined_count: number; transforming_count: number; success_rate: number;
  ihomis_to_wah: number; wah_to_ihomis: number;
  hl7v2_count: number; fhir_count: number;
}

const RECENT_LIMIT = 10;

const ic = (children: ReactNode) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
const icons = {
  total: ic(<><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></>),
  success: ic(<><circle cx="12" cy="12" r="10" /><polyline points="8 12.5 11 15.5 16 9" /></>),
  mapping: ic(<polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />),
  pending: ic(<><circle cx="12" cy="12" r="10" /><polyline points="12 6.5 12 12 15.5 14" /></>),
  quarantined: ic(<><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" /></>),
  right: ic(<><line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" /></>),
  left: ic(<><line x1="19" y1="12" x2="5" y2="12" /><polyline points="12 19 5 12 12 5" /></>),
  code: ic(<><polyline points="16 18 22 12 16 6" /><polyline points="8 6 2 12 8 18" /></>),
};

type ToastState = { tone: 'success' | 'error'; title: string; message?: string } | null;

export default function Dashboard() {
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [recentTx, setRecentTx] = useState<Tx[]>([]);
  const [loading, setLoading] = useState(true);
  const [aiEnabled, setAiEnabled] = useState<boolean | null>(null);
  const [toggleLoading, setToggleLoading] = useState(false);
  const [toast, setToast] = useState<ToastState>(null);
  const closeToast = useCallback(() => setToast(null), []);

  // Synchronous guard: state updates are async, so two fast clicks could both pass a state check.
  const toggleInFlight = useRef(false);

  const fetchToggleState = useCallback(async () => {
    const res = await safeFetch('/api/ai-toggle');
    if (typeof res.ai_enabled === 'boolean') setAiEnabled(res.ai_enabled);
  }, []);

  const handleToggleAI = async () => {
    if (toggleInFlight.current || aiEnabled === null) return;
    toggleInFlight.current = true;
    setToggleLoading(true);

    // Optimistic: move the thumb immediately instead of waiting for the database round-trip,
    // then roll back if the save fails so the UI never disagrees with the stored mode.
    const previous = aiEnabled;
    const next = !previous;
    setAiEnabled(next);
    try {
      const res = await fetch('/api/ai-toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ai_enabled: next }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.success === false) throw new Error('request failed');
      setToast({
        tone: 'success',
        title: 'Saved',
        message: next ? 'AI will now transform new records.' : 'The algorithm will now transform new records.',
      });
    } catch {
      setAiEnabled(previous);
      setToast({ tone: 'error', title: 'Not saved', message: 'The setting did not change. Check your connection and try again.' });
    } finally {
      toggleInFlight.current = false;
      setToggleLoading(false);
    }
  };

  const fetchData = async () => {
    const [metricsData, txData] = await Promise.all([
      safeFetch('/api/metrics'), safeFetch('/api/transactions?limit=50'),
    ]);
    if (metricsData.success) setMetrics(metricsData.metrics);
    if (txData.success) setRecentTx(txData.data || []);
    setLoading(false);
  };

  // Mirror of aiEnabled for timer callbacks (they would otherwise read a stale closure value).
  const aiEnabledRef = useRef<boolean | null>(null);
  useEffect(() => { aiEnabledRef.current = aiEnabled; }, [aiEnabled]);

  useEffect(() => {
    fetchToggleState();
    fetchData();
    const i = setInterval(fetchData, 10000);
    // If the first mode request failed, keep retrying so the switch never stays disabled forever.
    const retryMode = setInterval(() => { if (aiEnabledRef.current === null) fetchToggleState(); }, 3000);
    return () => { clearInterval(i); clearInterval(retryMode); };
  }, [fetchToggleState]);

  const txMappings = useTxMappings(recentTx);

  // Average mapping % across successful transactions
  const avgMapping = useMemo(() => {
    const successTx = recentTx.filter(tx => tx.status === 'SUCCESS' && txMappings[tx.id]?.destTotal > 0);
    if (successTx.length === 0) return 0;
    const sum = successTx.reduce((acc, tx) => acc + (txMappings[tx.id]?.dest || 0), 0);
    return Number((sum / successTx.length).toFixed(1));
  }, [recentTx, txMappings]);

  const shown = recentTx.slice(0, RECENT_LIMIT);

  return (
    <AppShell>
      <PageHeader
        title="Dashboard"
        subtitle="See how health data is moving between iHOMIS and WAH right now."
        actions={
          <Switch
            checked={aiEnabled === true}
            onChange={handleToggleAI}
            disabled={aiEnabled === null}
            busy={toggleLoading}
            label="Transformation mode"
            offLabel="Algorithm"
            onLabel="AI"
          />
        }
      />

      {loading ? (
        <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading dashboard">
          <div className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 xl:grid-cols-5">
            {[1, 2, 3, 4, 5].map(i => <div key={i} className="skeleton h-[84px] motion-safe:animate-pulse" />)}
          </div>
          <div className="skeleton h-[320px] motion-safe:animate-pulse" />
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <MetricCard label="Total records" value={metrics?.total_records || 0} icon={icons.total} />
            <MetricCard label="Success rate" value={`${metrics?.success_rate || 0}%`} icon={icons.success} />
            <MetricCard label="Average fields filled" value={`${avgMapping}%`} icon={icons.mapping} />
            <MetricCard label="Pending" value={(metrics?.pending_count || 0) + (metrics?.transforming_count || 0)} icon={icons.pending} />
            <MetricCard label="Quarantined" value={metrics?.quarantined_count || 0} icon={icons.quarantined} />
          </div>

          <SectionCard title="Data flow" subtitle="How many records moved each way, and in which format.">
            <div className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 xl:grid-cols-4">
              <MetricCard label="iHOMIS → WAH" hint="HL7v2 → FHIR R4" value={metrics?.ihomis_to_wah || 0} icon={icons.right} />
              <MetricCard label="WAH → iHOMIS" hint="FHIR R4 → HL7v2" value={metrics?.wah_to_ihomis || 0} icon={icons.left} />
              <MetricCard label="HL7 v2.x records" value={metrics?.hl7v2_count || 0} icon={icons.code} />
              <MetricCard label="FHIR R4 records" value={metrics?.fhir_count || 0} icon={icons.code} />
            </div>
          </SectionCard>

          <SectionCard
            title="Recent activity"
            subtitle={recentTx.length > RECENT_LIMIT ? `Latest ${RECENT_LIMIT} of ${recentTx.length} transactions` : `${recentTx.length} transactions`}
            flush
            actions={
              recentTx.length > RECENT_LIMIT ? (
                <Link href="/transactions" className="ipaas-btn ipaas-btn-secondary">See all transactions</Link>
              ) : undefined
            }
          >
            {recentTx.length === 0 ? (
              <EmptyState title="No transactions yet" description="New transactions will appear here as soon as iHOMIS or WAH sends data." />
            ) : (
              <>
                <div className="hidden md:block"><TransactionTable list={shown} mappings={txMappings} showEngine /></div>
                <div className="p-4 md:hidden"><TransactionCards list={shown} mappings={txMappings} /></div>
              </>
            )}
          </SectionCard>
        </div>
      )}

      {toast && <Toast tone={toast.tone} title={toast.title} message={toast.message} onClose={closeToast} />}
    </AppShell>
  );
}
