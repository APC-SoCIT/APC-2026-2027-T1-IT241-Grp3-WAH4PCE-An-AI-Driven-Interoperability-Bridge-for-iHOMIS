import { NextRequest, NextResponse } from 'next/server';
import { getCollection } from '@/lib/mongodb';

export const dynamic = 'force-dynamic';

/**
 * GET /api/transactions
 * Fetch transaction logs with optional filtering
 * Query params: ?status=SUCCESS&source=iHOMIS&limit=50&offset=0
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    const source = searchParams.get('source');
    const engine = searchParams.get('engine');
    const limit = parseInt(searchParams.get('limit') || '50');
    const offset = parseInt(searchParams.get('offset') || '0');

    const filter: Record<string, string> = {};
    if (status) filter.status = status;
    if (source) filter.source_system = source;
    if (engine) filter.transform_engine = engine;

    const col = await getCollection('adapt_transaction_logs');
    const [data, count] = await Promise.all([
      col
        .find(filter, { projection: { _id: 0 } })
        .sort({ created_at: -1 })
        .skip(Math.max(0, offset))
        .limit(Math.max(0, limit))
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
  } catch (error) {
    console.error('[iPaaS Transactions] Unexpected error:', error);
    return NextResponse.json(
      { success: false, message: 'Internal server error' },
      { status: 500 }
    );
  }
}
