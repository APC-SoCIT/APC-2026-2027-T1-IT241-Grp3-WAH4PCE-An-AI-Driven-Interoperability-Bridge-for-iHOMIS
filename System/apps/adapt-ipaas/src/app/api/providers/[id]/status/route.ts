import { NextRequest } from 'next/server';
import { updateById } from '@/lib/mongodb';
import { fail, ok, PROVIDERS_COL, recordGatewayLog, type ProviderRecord } from '@/lib/batch1';
import { enforceRateLimit, getClientIp, requireAdmin } from '@/lib/security';

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const started = Date.now();
  const { error } = await requireAdmin(request);
  if (error) return error;

  const limited = enforceRateLimit(`providers-write:${getClientIp(request)}`, 20, 60_000);
  if (limited) return limited;

  try {
    const { id } = await params;
    const { active } = await request.json();
    if (typeof active !== 'boolean') return fail('active must be boolean', 400);

    const updated = await updateById<ProviderRecord>(PROVIDERS_COL, id, { isActive: active, updatedAt: new Date().toISOString() });
    if (!updated) return fail('Provider not found', 404);

    await recordGatewayLog({
      method: 'POST',
      url: `/api/providers/${id}/status`,
      statusCode: 200,
      durationMs: Date.now() - started,
      clientIp: getClientIp(request),
      providerId: id,
      requestBody: { active },
    });
    return ok(updated);
  } catch (e) {
    console.error('[Provider status]', e);
    return fail('Failed to update provider status');
  }
}
