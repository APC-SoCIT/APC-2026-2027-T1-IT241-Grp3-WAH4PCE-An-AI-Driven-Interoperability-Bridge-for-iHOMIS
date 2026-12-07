import { NextRequest, NextResponse } from 'next/server';
import { updateById } from '@/lib/mongodb';
import { PROVIDERS_COL, recordGatewayLog, type ProviderRecord } from '@/lib/batch1';

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const started = Date.now();
  try {
    const { id } = await context.params;
    const body = await request.json();
    if (typeof body.active !== 'boolean') {
      return NextResponse.json({ success: false, error: 'active must be boolean' }, { status: 400 });
    }

    const updated = await updateById<ProviderRecord>(PROVIDERS_COL, id, {
      isActive: body.active,
      updatedAt: new Date().toISOString(),
    });
    if (!updated) {
      return NextResponse.json({ success: false, error: 'Provider not found' }, { status: 404 });
    }

    await recordGatewayLog({
      method: 'POST',
      url: `/api/providers/${id}/status`,
      statusCode: 200,
      durationMs: Date.now() - started,
      providerId: id,
      requestBody: { active: body.active },
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error('[Provider status POST] error:', error);
    return NextResponse.json({ success: false, error: 'Failed to update provider status' }, { status: 500 });
  }
}
