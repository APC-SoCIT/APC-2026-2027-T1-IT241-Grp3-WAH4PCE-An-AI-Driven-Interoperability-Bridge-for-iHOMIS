import { NextRequest, NextResponse } from 'next/server';
import { findOneDoc } from '@/lib/mongodb';
import { LOGS_COL, type GatewayLogRecord } from '@/lib/batch1';

export const dynamic = 'force-dynamic';

export async function GET(_request: NextRequest, context: { params: Promise<{ date: string; id: string }> }) {
  try {
    const { date, id } = await context.params;
    const log = await findOneDoc<GatewayLogRecord>(LOGS_COL, { date, id });
    if (!log) {
      return NextResponse.json({ success: false, error: 'Log entry not found' }, { status: 404 });
    }
    return NextResponse.json({
      success: true,
      data: {
        id: log.id,
        timestamp: log.timestamp,
        content: log.content,
      },
    });
  } catch (error) {
    console.error('[Log detail GET] error:', error);
    return NextResponse.json({ success: false, error: 'Failed to load log detail' }, { status: 500 });
  }
}
