import { NextRequest } from 'next/server';
import { findOneDoc } from '@/lib/mongodb';
import { fail, LOGS_COL, ok, type GatewayLogRecord } from '@/lib/batch1';

export const dynamic = 'force-dynamic';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ date: string; id: string }> }) {
  try {
    const { date, id } = await params;
    const log = await findOneDoc<GatewayLogRecord>(LOGS_COL, { date, id });
    return log ? ok({ id: log.id, timestamp: log.timestamp, content: log.content }) : fail('Log entry not found', 404);
  } catch (e) { console.error('[Log detail]', e); return fail('Failed to load log detail'); }
}
