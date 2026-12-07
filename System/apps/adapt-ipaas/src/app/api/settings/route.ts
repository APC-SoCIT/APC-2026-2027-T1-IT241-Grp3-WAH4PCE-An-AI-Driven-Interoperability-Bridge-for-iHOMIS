import { NextRequest, NextResponse } from 'next/server';
import { getGatewaySettings, recordGatewayLog, saveGatewaySettings } from '@/lib/batch1';

export const dynamic = 'force-dynamic';

export async function GET() {
  const data = await getGatewaySettings();
  return NextResponse.json({ success: true, data });
}

export async function PUT(request: NextRequest) {
  const started = Date.now();
  try {
    const body = await request.json();
    const updated = await saveGatewaySettings({
      validatorDisabled: Boolean(body.validatorDisabled),
    });

    await recordGatewayLog({
      method: 'PUT',
      url: '/api/settings',
      statusCode: 200,
      durationMs: Date.now() - started,
      requestBody: { validatorDisabled: updated.validatorDisabled },
      responseBody: updated,
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error('[Settings PUT] error:', error);
    return NextResponse.json({ success: false, error: 'Failed to save settings' }, { status: 500 });
  }
}
