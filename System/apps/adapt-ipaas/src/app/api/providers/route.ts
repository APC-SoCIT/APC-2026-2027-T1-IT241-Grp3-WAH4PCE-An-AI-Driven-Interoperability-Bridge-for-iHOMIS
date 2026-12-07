import { NextRequest, NextResponse } from 'next/server';
import { insertDoc } from '@/lib/mongodb';
import { listProviders, PROVIDERS_COL, recordGatewayLog, type ProviderRecord, type ProviderType } from '@/lib/batch1';

export const dynamic = 'force-dynamic';

const VALID_TYPES = new Set<ProviderType>(['hospital', 'clinic', 'laboratory', 'pharmacy', 'imaging', 'other']);

export async function GET() {
  try {
    const providers = await listProviders();
    return NextResponse.json({ success: true, data: providers });
  } catch (error) {
    console.error('[Providers GET] error:', error);
    return NextResponse.json({ success: false, error: 'Failed to load providers' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const started = Date.now();
  try {
    const body = await request.json();
    const name = String(body.name || '').trim();
    const type = (String(body.type || 'hospital').trim() as ProviderType);
    const facilityCode = String(body.facilityCode || '').trim();
    const location = String(body.location || '').trim();
    const baseUrl = String(body.baseUrl || '').trim();
    const practitionerListEndpoint = String(body.practitionerListEndpoint || '').trim();
    const gatewayAuthKey = String(body.gatewayAuthKey || '').trim();
    const practitionerList = Array.isArray(body.practitionerList) ? body.practitionerList : [];

    if (!name || !facilityCode || !location || !baseUrl || !gatewayAuthKey) {
      return NextResponse.json(
        { success: false, error: 'name, facilityCode, location, baseUrl, and gatewayAuthKey are required' },
        { status: 400 }
      );
    }

    if (!VALID_TYPES.has(type)) {
      return NextResponse.json({ success: false, error: 'Invalid provider type' }, { status: 400 });
    }

    const nowIso = new Date().toISOString();
    const created = await insertDoc<ProviderRecord>(PROVIDERS_COL, {
      name,
      type,
      facilityCode,
      location,
      baseUrl,
      practitionerListEndpoint,
      practitionerList,
      gatewayAuthKey,
      isActive: body.isActive !== false,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    await recordGatewayLog({
      method: 'POST',
      url: '/api/providers',
      statusCode: 201,
      durationMs: Date.now() - started,
      providerId: created.id,
      requestBody: { name, type, facilityCode, location, baseUrl },
      responseBody: { id: created.id, name: created.name },
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (error) {
    console.error('[Providers POST] error:', error);
    return NextResponse.json({ success: false, error: 'Failed to create provider' }, { status: 500 });
  }
}
