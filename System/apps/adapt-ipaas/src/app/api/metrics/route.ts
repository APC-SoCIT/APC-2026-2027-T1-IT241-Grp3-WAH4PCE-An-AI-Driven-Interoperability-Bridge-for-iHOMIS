import { NextRequest, NextResponse } from 'next/server';
import { getCollection } from '@/lib/mongodb';
import { requireAuth } from '@/lib/security';

export const dynamic = 'force-dynamic';

/**
 * GET /api/metrics
 * Returns aggregated dashboard metrics
 */
export async function GET(request: NextRequest) {
  const { error } = await requireAuth(request);
  if (error) return error;

  try {
    const col = await getCollection('adapt_transaction_logs');
    const [facet] = await col
      .aggregate<Record<string, { n: number }[]>>([
        {
          $facet: {
            total: [{ $count: 'n' }],
            success: [{ $match: { status: 'SUCCESS' } }, { $count: 'n' }],
            pending: [{ $match: { status: 'PENDING' } }, { $count: 'n' }],
            quarantined: [{ $match: { status: 'QUARANTINED' } }, { $count: 'n' }],
            transforming: [{ $match: { status: 'TRANSFORMING' } }, { $count: 'n' }],
            toWah: [{ $match: { destination_system: 'WAH' } }, { $count: 'n' }],
            fromWah: [{ $match: { source_system: 'WAH' } }, { $count: 'n' }],
            hl7v2: [{ $match: { source_format: 'HL7V2' } }, { $count: 'n' }],
            fhir: [{ $match: { source_format: 'FHIR_R4' } }, { $count: 'n' }],
          },
        },
      ])
      .toArray();
    const count = (k: string) => facet?.[k]?.[0]?.n ?? 0;

    const total = count('total');
    const success = count('success');
    const pending = count('pending');
    const quarantined = count('quarantined');
    const transforming = count('transforming');
    const toWah = count('toWah');
    const fromWah = count('fromWah');

    const successRate = total > 0 ? Number(((success / total) * 100).toFixed(1)) : 0;

    return NextResponse.json({
      success: true,
      metrics: {
        total_records: total,
        success_count: success,
        pending_count: pending,
        quarantined_count: quarantined,
        transforming_count: transforming,
        success_rate: successRate,
        ihomis_to_wah: toWah,
        wah_to_ihomis: fromWah,
        hl7v2_count: count('hl7v2'),
        fhir_count: count('fhir'),
      },
    });
  } catch (err) {
    console.error('[iPaaS Metrics] Error:', err);
    return NextResponse.json(
      { success: false, message: 'Failed to fetch metrics' },
      { status: 500 }
    );
  }
}
