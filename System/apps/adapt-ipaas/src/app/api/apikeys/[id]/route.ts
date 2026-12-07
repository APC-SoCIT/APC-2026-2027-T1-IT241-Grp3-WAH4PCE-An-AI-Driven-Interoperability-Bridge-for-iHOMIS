import { NextRequest, NextResponse } from 'next/server';
import { getCollection } from '@/lib/mongodb';
import { API_KEYS_COL, fail, ok, recordGatewayLog, type ApiKeyRecord } from '@/lib/batch1';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  try {
    const keyDoc = await (await getCollection<ApiKeyRecord>(API_KEYS_COL)).findOne({ id: (await params).id }, { projection: { _id: 0, keyHash: 0 } });
    return keyDoc ? ok(keyDoc) : fail('API key not found', 404);
  } catch (e) { console.error('[API Key GET]', e); return fail('Failed to load API key'); }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const started = Date.now();
  try {
    const { id } = await params;
    const res = await (await getCollection<ApiKeyRecord>(API_KEYS_COL)).deleteOne({ id });
    if (res.deletedCount === 0) return fail('API key not found', 404);
    await recordGatewayLog({ method: 'DELETE', url: `/api/apikeys/${id}`, statusCode: 204, durationMs: Date.now() - started });
    return new NextResponse(null, { status: 204 });
  } catch (e) { console.error('[API Key DELETE]', e); return fail('Failed to delete API key'); }
}
