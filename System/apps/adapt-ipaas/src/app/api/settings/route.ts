import { NextRequest } from 'next/server';
import { fail, getGatewaySettings, ok, recordGatewayLog, saveGatewaySettings } from '@/lib/batch1';

export const dynamic = 'force-dynamic';

export async function GET() {
  return ok(await getGatewaySettings());
}

export async function PUT(request: NextRequest) {
  const started = Date.now();
  try {
    const body = await request.json();
    const updated = await saveGatewaySettings({ validatorDisabled: Boolean(body.validatorDisabled) });
    await recordGatewayLog({ method: 'PUT', url: '/api/settings', statusCode: 200, durationMs: Date.now() - started, requestBody: updated, responseBody: updated });
    return ok(updated);
  } catch (e) { console.error('[Settings PUT]', e); return fail('Failed to save settings'); }
}
