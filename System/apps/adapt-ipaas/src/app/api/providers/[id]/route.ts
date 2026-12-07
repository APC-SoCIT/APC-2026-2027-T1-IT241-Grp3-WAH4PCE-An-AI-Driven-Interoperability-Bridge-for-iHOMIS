import { NextRequest, NextResponse } from 'next/server';
import { findOneDoc, getCollection, updateById } from '@/lib/mongodb';
import { fail, ok, PROVIDERS_COL, recordGatewayLog, type ProviderRecord } from '@/lib/batch1';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ id: string }> };
const PATCH_KEYS = ['name', 'type', 'facilityCode', 'location', 'baseUrl', 'practitionerListEndpoint', 'gatewayAuthKey', 'practitionerList', 'isActive'];

export async function GET(_req: NextRequest, { params }: Ctx) {
  try {
    const provider = await findOneDoc<ProviderRecord>(PROVIDERS_COL, { id: (await params).id });
    return provider ? ok(provider) : fail('Provider not found', 404);
  } catch (e) { console.error('[Provider GET]', e); return fail('Failed to fetch provider'); }
}

export async function PUT(request: NextRequest, { params }: Ctx) {
  const started = Date.now();
  try {
    const { id } = await params;
    const body = await request.json();
    const fields: Record<string, unknown> = { updatedAt: new Date().toISOString() };
    for (const k of PATCH_KEYS) if (body[k] !== undefined) fields[k] = body[k];

    const updated = await updateById<ProviderRecord>(PROVIDERS_COL, id, fields);
    if (!updated) return fail('Provider not found', 404);

    await recordGatewayLog({ method: 'PUT', url: `/api/providers/${id}`, statusCode: 200, durationMs: Date.now() - started, providerId: id, responseBody: { id, updated: true } });
    return ok(updated);
  } catch (e) { console.error('[Provider PUT]', e); return fail('Failed to update provider'); }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const started = Date.now();
  try {
    const { id } = await params;
    const res = await (await getCollection<ProviderRecord>(PROVIDERS_COL)).deleteOne({ id });
    if (res.deletedCount === 0) return fail('Provider not found', 404);
    await recordGatewayLog({ method: 'DELETE', url: `/api/providers/${id}`, statusCode: 204, durationMs: Date.now() - started, providerId: id });
    return new NextResponse(null, { status: 204 });
  } catch (e) { console.error('[Provider DELETE]', e); return fail('Failed to delete provider'); }
}
