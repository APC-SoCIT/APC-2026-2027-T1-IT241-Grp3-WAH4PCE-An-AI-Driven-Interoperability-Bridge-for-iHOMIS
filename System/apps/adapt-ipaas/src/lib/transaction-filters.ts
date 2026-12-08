import { findOneDoc } from '@/lib/mongodb';
import { PROVIDERS_COL, type ProviderRecord } from '@/lib/batch1';
import type { AuthContext } from '@/lib/security';

/** Transaction days are calendar days in Philippine time (UTC+8, no DST). */
export const DAY_OFFSET = '+08:00';

/** True for a real calendar date written as YYYY-MM-DD (rejects e.g. 2026-02-30). */
export function isValidDay(day: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const parsed = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(day);
}

/** Status / source / engine filters plus API-key provider scoping, shared by the transaction routes. */
export async function buildTransactionFilter(
  searchParams: URLSearchParams,
  auth: AuthContext
): Promise<Record<string, unknown>> {
  const status = searchParams.get('status');
  const source = searchParams.get('source');
  const engine = searchParams.get('engine');

  const filter: Record<string, unknown> = {};
  if (status) filter.status = status;
  if (source) filter.source_system = source;
  if (engine) filter.transform_engine = engine;

  if (auth.kind === 'apikey' && auth.role !== 'admin' && auth.providerId) {
    const provider = await findOneDoc<ProviderRecord>(PROVIDERS_COL, { id: auth.providerId });
    const scopeName = provider?.name || auth.providerId;
    filter.$or = [{ source_system: scopeName }, { destination_system: scopeName }];
  }

  return filter;
}
