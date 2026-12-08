'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import PageHeader from '@/components/PageHeader';
import SectionCard from '@/components/SectionCard';
import StatTile from '@/components/StatTile';

interface Row {
  source?: string;
  status?: string;
}

/** The endpoint's rows, or null when they could not be loaded. */
async function fetchRows(url: string): Promise<Row[] | null> {
  try {
    const res = await fetch(url, { cache: 'no-store' });
    const body = await res.json();
    return res.ok && body.success && Array.isArray(body.data) ? body.data : null;
  } catch {
    return null;
  }
}

const iconProps = {
  width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 1.75, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const,
};

export default function WAHDashboard() {
  // undefined = loading, null = failed
  const [patients, setPatients] = useState<Row[] | null | undefined>(undefined);
  const [requests, setRequests] = useState<Row[] | null | undefined>(undefined);

  const load = useCallback(() => {
    fetchRows('/api/patients').then(setPatients);
    fetchRows('/api/requests').then(setRequests);
  }, []);

  useEffect(() => { load(); }, [load]);

  const retry = () => {
    setPatients(undefined);
    setRequests(undefined);
    load();
  };

  const total = patients && patients.length;
  // Same rule as the Received Records page: sent to us and not yet accepted.
  const inbox = patients && patients.filter(p => p.source === 'RECEIVED' && p.status === 'RECEIVED').length;
  const pending = requests && requests.filter(r => r.status === 'PENDING').length;
  const failed = patients === null || requests === null;

  return (
    <>
      <PageHeader title="Dashboard" subtitle="Patient records and data requests that need your attention." />

      {failed && (
        <div role="alert" className="consent-warning mb-4 flex-wrap justify-between">
          <p className="text-[16px] font-medium">Some counts could not be loaded.</p>
          <button type="button" onClick={retry} className="wah-btn wah-btn-secondary">Try again</button>
        </div>
      )}

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatTile
          label="Total Records"
          value={total}
          hint={inbox ? 'Includes inbox records' : undefined}
          icon={<svg {...iconProps}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" /></svg>}
        />
        <StatTile
          label="Pending Incoming Requests"
          value={pending}
          icon={<svg {...iconProps}><circle cx="12" cy="12" r="10" /><polyline points="12 6.5 12 12 15.5 14" /></svg>}
        />
        <StatTile
          label="Received Inbox Records"
          value={inbox}
          icon={<svg {...iconProps}><polyline points="22 12 16 12 14 15 10 15 8 12 2 12" /><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" /></svg>}
        />
      </div>

      <SectionCard title="Quick actions">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <Link href="/save" className="wah-btn wah-btn-primary">New Patient Record</Link>
          <Link href="/records" className="wah-btn wah-btn-secondary">View Records</Link>
          <Link href="/requests" className="wah-btn wah-btn-secondary">Incoming Requests</Link>
        </div>
      </SectionCard>
    </>
  );
}
