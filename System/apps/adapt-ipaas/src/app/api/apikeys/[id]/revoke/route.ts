import { NextRequest, NextResponse } from 'next/server';
import { updateById } from '@/lib/mongodb';
import { API_KEYS_COL, recordGatewayLog, type ApiKeyRecord } from '@/lib/batch1';

export async function POST(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const started = Date.now();
  try {
    const { id } = await context.params;
    const updated = await updateById<ApiKeyRecord>(API_KEYS_COL, id, { isActive: false });
    if (!updated) {
      return NextResponse.json({ success: false, error: 'API key not found' }, { status: 404 });
    }

    await recordGatewayLog({
      method: 'POST',
      url: `/api/apikeys/${id}/revoke`,
      statusCode: 200,
      durationMs: Date.now() - started,
      providerId: updated.providerId,
    });

    return NextResponse.json({ success: true, data: { message: 'API key revoked' } });
  } catch (error) {
    console.error('[API Key revoke] error:', error);
    return NextResponse.json({ success: false, error: 'Failed to revoke API key' }, { status: 500 });
  }
}
