import { NextRequest } from 'next/server';
import { insertDoc } from '@/lib/mongodb';
import { fail, listProviders, ok, PROVIDERS_COL, recordGatewayLog, type ProviderRecord, type ProviderType } from '@/lib/batch1';

export const dynamic = 'force-dynamic';
const VALID_TYPES = new Set<ProviderType>(['hospital', 'clinic', 'laboratory', 'pharmacy', 'imaging', 'other']);

export async function GET() {
  try { return ok(await listProviders()); }
  catch (e) { console.error('[Providers GET]', e); return fail('Failed to load providers'); }
}

export async function POST(request: NextRequest) {
  const started = Date.now();
  try {
    const body = await request.json();
    const name = String(body.name || '').trim();
    const type = String(body.type || 'hospital').trim() as ProviderType;
    const facilityCode = String(body.facilityCode || '').trim();
    const location = String(body.location || '').trim();
    const baseUrl = String(body.baseUrl || '').trim();
    const gatewayAuthKey = String(body.gatewayAuthKey || '').trim();

    if (!name || !facilityCode || !location || !baseUrl || !gatewayAuthKey) {
      return fail('name, facilityCode, location, baseUrl, and gatewayAuthKey are required', 400);
    }
    if (!VALID_TYPES.has(type)) return fail('Invalid provider type', 400);

    const now = new Date().toISOString();
    const created = await insertDoc<ProviderRecord>(PROVIDERS_COL, {
      name, type, facilityCode, location, baseUrl, gatewayAuthKey,
      practitionerListEndpoint: String(body.practitionerListEndpoint || '').trim(),
      practitionerList: Array.isArray(body.practitionerList) ? body.practitionerList : [],
      isActive: body.isActive !== false, createdAt: now, updatedAt: now,
    });

    await recordGatewayLog({
      method: 'POST', url: '/api/providers', statusCode: 201, durationMs: Date.now() - started,
      providerId: created.id, requestBody: { name, type, facilityCode, location, baseUrl }, responseBody: { id: created.id, name },
    });
    return ok(created, 201);
  } catch (e) { console.error('[Providers POST]', e); return fail('Failed to create provider'); }
}
