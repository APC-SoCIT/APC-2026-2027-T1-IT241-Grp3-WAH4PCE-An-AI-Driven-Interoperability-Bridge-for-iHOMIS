import { getCollection } from '@/lib/mongodb';
import { fail, LOGS_COL, ok, type GatewayLogRecord } from '@/lib/batch1';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const agg = await (await getCollection<GatewayLogRecord>(LOGS_COL)).aggregate<{ _id: string; count: number; sizeBytes: number }>([
      { $group: { _id: '$date', count: { $sum: 1 }, sizeBytes: { $sum: { $strLenBytes: { $ifNull: ['$content', ''] } } } } },
      { $sort: { _id: -1 } },
    ]).toArray();
    return ok(agg.map(d => ({ date: d._id, count: d.count, sizeBytes: d.sizeBytes })));
  } catch (e) { console.error('[Logs dates]', e); return fail('Failed to load log dates'); }
}
