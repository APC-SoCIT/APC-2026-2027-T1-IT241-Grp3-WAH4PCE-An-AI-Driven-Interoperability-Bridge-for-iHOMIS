import { NextRequest, NextResponse } from 'next/server';
import { getCollection } from '@/lib/mongodb';
import { enforceRateLimit, getClientIp, requireAuth } from '@/lib/security';
import { buildTransactionFilter, DAY_OFFSET, isValidDay } from '@/lib/transaction-filters';

export const dynamic = 'force-dynamic';

/**
 * GET /api/transactions
 * Fetch transaction logs with optional filtering
 * Query params: ?status=SUCCESS&source=iHOMIS&engine=AI&from=2026-01-01&to=2026-01-31&limit=50&offset=0
 * `from` and `to` are optional, inclusive days (YYYY-MM-DD, Philippine time).
 */
export async function GET(request: NextRequest) {
  const { auth, error } = await requireAuth(request);
  if (error) return error;

  const limited = enforceRateLimit(`tx:${getClientIp(request)}`, 15, 10_000);
  if (limited) return limited;

  try {
    const { searchParams } = new URL(request.url);
    const from = searchParams.get('from');
    const to = searchParams.get('to');
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '50', 10) || 50));
    const offset = Math.max(0, parseInt(searchParams.get('offset') || '0', 10) || 0);

    if ((from && !isValidDay(from)) || (to && !isValidDay(to))) {
      return NextResponse.json(
        { success: false, message: 'Invalid date. Use the YYYY-MM-DD format.' },
        { status: 400 }
      );
    }
    if (from && to && from > to) {
      return NextResponse.json(
        { success: false, message: '"from" date must be on or before "to" date.' },
        { status: 400 }
      );
    }
    const filter = await buildTransactionFilter(searchParams, auth);
    if (from || to) {
      filter.created_at = {
        ...(from && { $gte: new Date(`${from}T00:00:00.000${DAY_OFFSET}`) }),
        ...(to && { $lte: new Date(`${to}T23:59:59.999${DAY_OFFSET}`) }),
      };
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
