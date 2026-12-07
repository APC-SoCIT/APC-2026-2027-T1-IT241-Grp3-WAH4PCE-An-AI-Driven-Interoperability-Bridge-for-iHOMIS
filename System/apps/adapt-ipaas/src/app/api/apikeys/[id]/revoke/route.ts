import { NextRequest } from 'next/server';
import { updateById } from '@/lib/mongodb';
import { API_KEYS_COL, fail, ok, recordGatewayLog, type ApiKeyRecord } from '@/lib/batch1';
import { enforceRateLimit, getClientIp, requireAdmin } from '@/lib/security';

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const started = Date.now();
  const { error } = await requireAdmin(request);
  if (error) return error;

  const limited = enforceRateLimit(`apikeys-write:${getClientIp(request)}`, 20, 60_000);
  if (limited) return limited;

  try {
    const { id } = await params;
    const updated = await updateById<ApiKeyRecord>(API_KEYS_COL, id, { isActive: false });
    if (!updated) return fail('API key not found', 404);
    await recordGatewayLog({
      method: 'POST', url: `/api/apikeys/${id}/revoke`, statusCode: 200, durationMs: Date.now() - started,
      clientIp: getClientIp(request), providerId: updated.providerId,
    });
    return ok({ message: 'API key revoked' });
  } catch (e) {
    console.error('[API Key revoke]', e);
    return fail('Failed to revoke API key');
  }
}
