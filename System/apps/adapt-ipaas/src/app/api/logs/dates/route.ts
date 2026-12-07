import { NextResponse } from 'next/server';
import { getCollection } from '@/lib/mongodb';
import { LOGS_COL, type GatewayLogRecord } from '@/lib/batch1';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const col = await getCollection<GatewayLogRecord>(LOGS_COL);
    const agg = await col
      .aggregate<{ _id: string; count: number; sizeBytes: number }>([
        {
          $group: {
            _id: '$date',
            count: { $sum: 1 },
            sizeBytes: { $sum: { $strLenBytes: { $ifNull: ['$content', ''] } } },
          },
        },
        { $sort: { _id: -1 } },
      ])
      .toArray();

    const dates = agg.map((d) => ({
      date: d._id,
      count: d.count,
      sizeBytes: d.sizeBytes,
    }));

    return NextResponse.json({ success: true, data: dates });
  } catch (error) {
    console.error('[Logs dates GET] error:', error);
    return NextResponse.json({ success: false, error: 'Failed to load log dates' }, { status: 500 });
  }
}
