import { NextRequest, NextResponse } from 'next/server';
import { findOneDoc, getCollection } from '@/lib/mongodb';
import { enforceRateLimit, getClientIp, requireAuth } from '@/lib/security';
import { PROVIDERS_COL, type ProviderRecord } from '@/lib/batch1';

export const dynamic = 'force-dynamic';

/**
 * GET /api/transactions
 * Fetch transaction logs with optional filtering
 * Query params: ?status=SUCCESS&source=iHOMIS&limit=50&offset=0
 */
export async function GET(request: NextRequest) {
  const { auth, error } = await requireAuth(request);
  if (error) return error;

  const limited = enforceRateLimit(`tx:${getClientIp(request)}`, 15, 10_000);
  if (limited) return limited;

  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    const source = searchParams.get('source');
    const engine = searchParams.get('engine');
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '50', 10) || 50));
    const offset = Math.max(0, parseInt(searchParams.get('offset') || '0', 10) || 0);

    const filter: Record<string, unknown> = {};
    if (status) filter.status = status;
    if (source) filter.source_system = source;
    if (engine) filter.transform_engine = engine;

    if (auth.kind === 'apikey' && auth.role !== 'admin' && auth.providerId) {
      const provider = await findOneDoc<ProviderRecord>(PROVIDERS_COL, { id: auth.providerId });
      const scopeName = provider?.name || auth.providerId;
      filter.$or = [{ source_system: scopeName }, { destination_system: scopeName }];
    }

    const col = await getCollection('adapt_transaction_logs');
    const [data, count] = await Promise.all([
      col
        .find(filter, { projection: { _id: 0 } })
        .sort({ created_at: -1 })
        .skip(offset)
        .limit(limit)
        .toArray(),
      col.countDocuments(filter),
    ]);

    return NextResponse.json({
      success: true,
      data,
      total: count,
      limit,
      offset,
    });
  } catch (err) {
    console.error('[iPaaS Transactions] Unexpected error:', err);
    return NextResponse.json(
      { success: false, message: 'Internal server error' },
      { status: 500 }
    );
  }
}
