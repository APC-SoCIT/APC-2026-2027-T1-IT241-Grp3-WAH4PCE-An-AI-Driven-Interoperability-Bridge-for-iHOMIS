import { NextRequest } from 'next/server';
import { fail, getGatewaySettings, ok, recordGatewayLog, saveGatewaySettings } from '@/lib/batch1';
import { enforceRateLimit, getClientIp, requireAdmin, requireAuth } from '@/lib/security';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const { error } = await requireAuth(request);
  if (error) return error;
  return ok(await getGatewaySettings());
}

async function handleSettingsWrite(request: NextRequest, method: 'PUT' | 'PATCH') {
  const started = Date.now();
  const { error } = await requireAdmin(request);
  if (error) return error;

  const limited = enforceRateLimit(`settings:${getClientIp(request)}`, 20, 60_000);
  if (limited) return limited;

  try {
    const body = await request.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return fail('Request body must be a JSON object', 400);
    }
    const keys = Object.keys(body);
    if (keys.some((k) => k !== 'validatorDisabled')) {
      return fail('Only validatorDisabled may be updated', 400);
    }
    if (typeof body.validatorDisabled !== 'boolean') {
      return fail('validatorDisabled must be a boolean', 400);
    }

    const updated = await saveGatewaySettings({ validatorDisabled: body.validatorDisabled });
    await recordGatewayLog({
      method,
      url: '/api/settings',
      statusCode: 200,
      durationMs: Date.now() - started,
      clientIp: getClientIp(request),
      requestBody: updated,
      responseBody: updated,
    });
    return ok(updated);
  } catch (e) {
    console.error(`[Settings ${method}]`, e);
    return fail('Failed to save settings');
  }
}

export async function PUT(request: NextRequest) {
  return handleSettingsWrite(request, 'PUT');
}

export async function PATCH(request: NextRequest) {
  return handleSettingsWrite(request, 'PATCH');
}
