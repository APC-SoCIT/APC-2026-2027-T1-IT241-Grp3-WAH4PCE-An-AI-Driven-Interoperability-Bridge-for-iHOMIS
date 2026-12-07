import { NextRequest, NextResponse } from 'next/server';
import { getCollection } from '@/lib/mongodb';
import { API_KEYS_COL, recordGatewayLog, type ApiKeyRecord } from '@/lib/batch1';

export const dynamic = 'force-dynamic';

export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const col = await getCollection<ApiKeyRecord>(API_KEYS_COL);
    const keyDoc = await col.findOne({ id }, { projection: { _id: 0, keyHash: 0 } });
    if (!keyDoc) {
      return NextResponse.json({ success: false, error: 'API key not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true, data: keyDoc });
  } catch (error) {
    console.error('[API Key GET] error:', error);
    return NextResponse.json({ success: false, error: 'Failed to load API key' }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const started = Date.now();
  try {
    const { id } = await context.params;
    const col = await getCollection<ApiKeyRecord>(API_KEYS_COL);
    const res = await col.deleteOne({ id });
    if (res.deletedCount === 0) {
      return NextResponse.json({ success: false, error: 'API key not found' }, { status: 404 });
    }

    await recordGatewayLog({
      method: 'DELETE',
      url: `/api/apikeys/${id}`,
      statusCode: 204,
      durationMs: Date.now() - started,
    });

    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error('[API Key DELETE] error:', error);
    return NextResponse.json({ success: false, error: 'Failed to delete API key' }, { status: 500 });
  }
}
