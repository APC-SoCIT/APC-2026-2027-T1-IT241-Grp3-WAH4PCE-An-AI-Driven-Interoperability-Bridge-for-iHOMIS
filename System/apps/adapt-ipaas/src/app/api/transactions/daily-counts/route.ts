import { NextRequest, NextResponse } from 'next/server';
import { getCollection } from '@/lib/mongodb';
import { enforceRateLimit, getClientIp, requireAuth } from '@/lib/security';
import { buildTransactionFilter, DAY_OFFSET, isValidDay } from '@/lib/transaction-filters';

export const dynamic = 'force-dynamic';

/**
 * GET /api/transactions/daily-counts
 * Number of transactions on each day of one month, for the date filter calendar.
 * Query params: ?month=2026-11&status=SUCCESS&source=iHOMIS&engine=AI
 */
export async function GET(request: NextRequest) {
  const { auth, error } = await requireAuth(request);
  if (error) return error;

  const limited = enforceRateLimit(`tx-days:${getClientIp(request)}`, 30, 10_000);
  if (limited) return limited;

  try {
    const { searchParams } = new URL(request.url);
    const month = searchParams.get('month') || '';
    if (!isValidDay(`${month}-01`)) {
      return NextResponse.json(
        { success: false, message: 'Invalid month. Use the YYYY-MM format.' },
        { status: 400 }
      );
    }

    const start = new Date(`${month}-01T00:00:00.000${DAY_OFFSET}`);
    const [year, monthNumber] = month.split('-').map(Number);
    const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
    const end = new Date(start.getTime() + daysInMonth * 86_400_000);

    const filter = await buildTransactionFilter(searchParams, auth);
    filter.created_at = { $gte: start, $lt: end };

    const col = await getCollection('adapt_transaction_logs');
    const rows = await col
      .aggregate<{ _id: string; count: number }>([
        { $match: filter },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$created_at', timezone: DAY_OFFSET } },
            count: { $sum: 1 },
          },
        },
      ])
      .toArray();

    return NextResponse.json({
      success: true,
      data: Object.fromEntries(rows.map(row => [row._id, row.count])),
    });
  } catch (err) {
    console.error('[iPaaS Transaction Counts] Unexpected error:', err);
    return NextResponse.json(
      { success: false, message: 'Internal server error' },
      { status: 500 }
    );
  }
}
