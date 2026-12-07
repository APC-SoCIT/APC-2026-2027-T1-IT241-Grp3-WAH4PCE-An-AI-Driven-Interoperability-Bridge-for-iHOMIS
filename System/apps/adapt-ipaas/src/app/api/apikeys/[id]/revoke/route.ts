import { NextRequest } from 'next/server';
import { updateById } from '@/lib/mongodb';
import { API_KEYS_COL, fail, ok, recordGatewayLog, type ApiKeyRecord } from '@/lib/batch1';

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const started = Date.now();
  try {
    const { id } = await params;
    const updated = await updateById<ApiKeyRecord>(API_KEYS_COL, id, { isActive: false });
    if (!updated) return fail('API key not found', 404);
    await recordGatewayLog({ method: 'POST', url: `/api/apikeys/${id}/revoke`, statusCode: 200, durationMs: Date.now() - started, providerId: updated.providerId });
    return ok({ message: 'API key revoked' });
  } catch (e) { console.error('[API Key revoke]', e); return fail('Failed to revoke API key'); }
}
