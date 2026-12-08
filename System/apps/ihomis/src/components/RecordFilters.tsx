'use client';
import FilterPill from './FilterPill';

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'consent', label: 'Consent Signed' },
  { value: 'no-consent', label: 'No Consent' },
  { value: 'sent', label: 'Sent' },
  { value: 'received', label: 'Received' },
] as const;

export type RecordFilter = (typeof FILTERS)[number]['value'];

interface Filterable {
  patient_name?: string | null;
  philhealth_no?: string | null;
  consent_signed?: boolean;
  status?: string;
  source?: string;
}

const matchesFilter: Record<RecordFilter, (record: Filterable) => boolean> = {
  all: () => true,
  consent: r => r.consent_signed === true,
  'no-consent': r => r.consent_signed !== true,
  sent: r => r.status === 'SENT',
  received: r => r.source === 'RECEIVED',
};

/** Every typed word must be in the name, or the whole query in the PhilHealth ID (dashes optional). */
function matchesSearch(record: Filterable, query: string): boolean {
  const words = query.toLowerCase().split(/[\s,]+/).filter(Boolean);
  if (words.length === 0) return true;
  const name = (record.patient_name ?? '').toLowerCase();
  if (words.every(word => name.includes(word))) return true;
  const compact = (value: string) => value.toLowerCase().replace(/[\s-]/g, '');
  const id = compact(query);
  return id !== '' && compact(record.philhealth_no ?? '').includes(id);
}

export function filterRecords<T extends Filterable>(records: T[], query: string, filter: RecordFilter): T[] {
  return records.filter(r => matchesFilter[filter](r) && matchesSearch(r, query));
}

interface RecordFiltersProps {
  query: string;
  onQueryChange: (query: string) => void;
  filter: RecordFilter;
  onFilterChange: (filter: RecordFilter) => void;
  shown: number;
  total: number;
}

export default function RecordFilters({ query, onQueryChange, filter, onFilterChange, shown, total }: RecordFiltersProps) {
  return (
    <div className="mb-4 flex flex-col gap-3">
      <div className="max-w-md">
        <label htmlFor="record-search" className="portal-label">Search by patient name or PhilHealth ID</label>
        <input
          id="record-search"
          type="search"
          className="portal-input"
          value={query}
          onChange={e => onQueryChange(e.target.value)}
          autoComplete="off"
        />
      </div>
      <div role="group" aria-label="Filter records" className="flex flex-wrap gap-2">
        {FILTERS.map(option => (
          <FilterPill key={option.value} active={filter === option.value} onClick={() => onFilterChange(option.value)}>
            {option.label}
          </FilterPill>
        ))}
      </div>
      <p aria-live="polite" className="text-[14px] text-text-secondary">
        Showing {shown} of {total} record{total === 1 ? '' : 's'}
      </p>
    </div>
  );
}
