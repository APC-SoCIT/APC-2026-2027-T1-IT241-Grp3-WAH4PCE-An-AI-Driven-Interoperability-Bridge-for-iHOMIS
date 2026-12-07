'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo } from 'react';
import { calculateMappingPercentage, calculateSourceFillCount } from '@/lib/mapping-calc';
import StatusBadge, { FormatBadge } from './StatusBadge';

export interface Tx {
  id: string; source_system: string; destination_system: string;
  source_format: string; destination_format: string;
  status: string; created_at: string;
  error_message?: string | null;
  transform_engine?: string | null;
  raw_payload?: Record<string, unknown> | null;
  transformed_payload?: Record<string, unknown> | null;
}

export interface Mapping {
  src: number; dest: number; srcFilled: number; srcTotal: number; destFilled: number; destTotal: number;
}

const EMPTY_MAPPING: Mapping = { src: 0, dest: 0, srcFilled: 0, srcTotal: 0, destFilled: 0, destTotal: 0 };

/** Field-fill figures for every successful transaction, keyed by transaction id. */
export function useTxMappings(list: Tx[]): Record<string, Mapping> {
  return useMemo(() => {
    const map: Record<string, Mapping> = {};
    for (const tx of list) {
      if (tx.status !== 'SUCCESS') { map[tx.id] = EMPTY_MAPPING; continue; }
      const s = calculateSourceFillCount(tx.raw_payload || null, tx.source_system);
      const d = calculateMappingPercentage(tx.transformed_payload || null, tx.destination_system);
      map[tx.id] = {
        src: s.percentage, dest: d.percentage,
        srcFilled: s.filledFields, srcTotal: s.totalFields,
        destFilled: d.filledFields, destTotal: d.totalFields,
      };
    }
    return map;
  }, [list]);
}

export function pctTone(pct: number) {
  if (pct >= 85) return { text: 'text-success-fg', bar: 'bg-success-bd' };
  if (pct >= 60) return { text: 'text-warn-fg', bar: 'bg-warn-bd' };
  return { text: 'text-danger-fg', bar: 'bg-danger-bd' };
}

export function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

const shortId = (id: string) => id.slice(0, 8);

function MappingBar({ pct, filled, total, label }: { pct: number; filled: number; total: number; label: string }) {
  const tone = pctTone(pct);
  return (
    <div className="flex items-center gap-2" title={`${label}: ${filled} of ${total} fields`}>
      <div className="h-2 w-10 shrink-0 overflow-hidden rounded-full bg-line-soft" aria-hidden="true">
        <div className={`h-full rounded-full ${tone.bar}`} style={{ width: `${pct}%` }} />
      </div>
      <span className={`text-[14px] font-semibold ${tone.text}`}>{pct}%</span>
      <span className="text-[14px] text-ink-2">{filled}/{total}</span>
    </div>
  );
}

const noData = <span className="text-[14px] text-ink-2" aria-label="No data">—</span>;

/** Desktop table. */
export function TransactionTable({ list, mappings, showEngine = false }: {
  list: Tx[]; mappings: Record<string, Mapping>; showEngine?: boolean;
}) {
  const router = useRouter();
  return (
    <div className="overflow-x-auto">
      <table className="data-table min-w-[780px]">
        <thead>
          <tr>
            <th>Transaction</th><th>Direction</th><th>Formats</th>
            <th>Fields sent</th><th>Fields received</th>
            {showEngine && <th>Engine</th>}
            <th>Status</th><th>Date</th>
          </tr>
        </thead>
        <tbody>
          {list.map(tx => {
            const m = mappings[tx.id];
            const hasMap = tx.status === 'SUCCESS' && m && m.destTotal > 0;
            return (
              <tr key={tx.id} className="is-clickable" onClick={() => router.push(`/mapper?id=${tx.id}`)}>
                <td>
                  <Link
                    href={`/mapper?id=${tx.id}`}
                    onClick={e => e.stopPropagation()}
                    className="inline-flex min-h-[44px] items-center font-mono font-semibold text-brand-hover underline underline-offset-2"
                    aria-label={`View details for transaction ${shortId(tx.id)}`}
                  >
                    {shortId(tx.id)}
                  </Link>
                </td>
                <td>{tx.source_system} → {tx.destination_system}</td>
                <td>
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <FormatBadge format={tx.source_format} />
                    <span aria-label="to">→</span>
                    <FormatBadge format={tx.destination_format} />
                  </span>
                </td>
                <td>{hasMap ? <MappingBar pct={m.src} filled={m.srcFilled} total={m.srcTotal} label="Fields sent" /> : noData}</td>
                <td>{hasMap ? <MappingBar pct={m.dest} filled={m.destFilled} total={m.destTotal} label="Fields received" /> : noData}</td>
                {showEngine && <td className="font-semibold">{tx.transform_engine || noData}</td>}
                <td className="min-w-[220px] max-w-[360px]">
                  <div className="flex flex-col items-start gap-1">
                    <StatusBadge status={tx.status} />
                    {tx.error_message && (
                      <span
                        className="whitespace-normal break-words text-[14px] font-medium leading-snug text-danger-fg"
                        title={tx.error_message}
                      >
                        {tx.error_message}
                      </span>
                    )}
                  </div>
                </td>
                <td className="min-w-[120px] text-ink-2">{formatWhen(tx.created_at)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const dirFormat = (fmt: string) => (fmt === 'FHIR_R4' ? 'FHIR R4 bundle' : fmt === 'HL7V2' ? 'HL7 message' : fmt);

function statusNote(tx: Tx, m?: Mapping): string {
  if (tx.error_message) return tx.error_message;
  switch (tx.status) {
    case 'SUCCESS': return m && m.destTotal > 0 ? `${m.destFilled} of ${m.destTotal} fields received` : 'Received';
    case 'QUARANTINED': return 'Held for review';
    case 'TRANSFORMING': return 'Being transformed';
    case 'FAILED': return 'Did not go through';
    default: return 'Waiting to be processed';
  }
}

/** Mobile stacked card. */
export function TransactionCard({ tx, mapping }: { tx: Tx; mapping?: Mapping }) {
  const failed = Boolean(tx.error_message) || tx.status === 'FAILED';
  return (
    <article className="ipaas-card p-4">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-[18px] font-bold leading-6 text-ink">Transaction {shortId(tx.id)}</h3>
        <StatusBadge status={tx.status} />
      </div>
      <p className="mt-1 text-[16px] text-ink-2">
        {tx.source_system} to {tx.destination_system} · {dirFormat(tx.destination_format)}{tx.transform_engine ? ` · ${tx.transform_engine}` : ''}
      </p>
      <p className={`mt-1 whitespace-normal break-words text-[14px] leading-snug ${failed ? 'font-medium text-danger-fg' : 'text-ink-2'}`}>
        Sent {formatWhen(tx.created_at)} · {statusNote(tx, mapping)}
      </p>
      <Link href={`/mapper?id=${tx.id}`} className="ipaas-btn ipaas-btn-secondary mt-3 w-full">
        View details
        <span className="sr-only"> for transaction {shortId(tx.id)}</span>
      </Link>
    </article>
  );
}

export function TransactionCards({ list, mappings }: { list: Tx[]; mappings: Record<string, Mapping> }) {
  return (
    <ul className="flex flex-col gap-3">
      {list.map(tx => (
        <li key={tx.id}><TransactionCard tx={tx} mapping={mappings[tx.id]} /></li>
      ))}
    </ul>
  );
}
