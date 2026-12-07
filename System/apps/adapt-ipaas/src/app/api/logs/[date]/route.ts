import { NextRequest, NextResponse } from 'next/server';
import { getCollection } from '@/lib/mongodb';
import { LOGS_COL, type GatewayLogRecord } from '@/lib/batch1';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest, context: { params: Promise<{ date: string }> }) {
  try {
    const { date } = await context.params;
    const { searchParams } = new URL(request.url);
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '30', 10) || 30));

    const col = await getCollection<GatewayLogRecord>(LOGS_COL);
    const filter = { date };
    const [logs, total] = await Promise.all([
      col
        .find(filter, { projection: { _id: 0, content: 0 } })
        .sort({ timestamp: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .toArray(),
      col.countDocuments(filter),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        logs,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    console.error('[Logs by date GET] error:', error);
    return NextResponse.json({ success: false, error: 'Failed to load logs' }, { status: 500 });
  }
}
