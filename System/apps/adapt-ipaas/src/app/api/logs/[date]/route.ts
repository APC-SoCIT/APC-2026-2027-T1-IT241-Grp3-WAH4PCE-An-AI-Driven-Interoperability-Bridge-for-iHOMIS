import { NextRequest } from 'next/server';
import { getCollection } from '@/lib/mongodb';
import { fail, LOGS_COL, ok, type GatewayLogRecord } from '@/lib/batch1';
import { requireAdmin } from '@/lib/security';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest, { params }: { params: Promise<{ date: string }> }) {
  const { error } = await requireAdmin(request);
  if (error) return error;

  try {
    const { date } = await params;
    const sp = new URL(request.url).searchParams;
    const page = Math.max(1, parseInt(sp.get('page') || '1', 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(sp.get('limit') || '30', 10) || 30));

    const col = await getCollection<GatewayLogRecord>(LOGS_COL);
    const [logs, total] = await Promise.all([
      col.find({ date }, { projection: { _id: 0, content: 0 } }).sort({ timestamp: -1 }).skip((page - 1) * limit).limit(limit).toArray(),
      col.countDocuments({ date }),
    ]);
    return ok({ logs, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) });
  } catch (e) {
    console.error('[Logs date]', e);
    return fail('Failed to load logs');
  }
}
