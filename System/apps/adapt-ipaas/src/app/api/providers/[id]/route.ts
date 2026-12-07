import { NextRequest, NextResponse } from 'next/server';
import { findOneDoc, getCollection, updateById } from '@/lib/mongodb';
import { fail, ok, PROVIDERS_COL, recordGatewayLog, type ProviderRecord, type ProviderType } from '@/lib/batch1';
import { enforceRateLimit, getClientIp, requireAdmin, requireAuth, validateOutboundUrl } from '@/lib/security';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ id: string }> };
const PATCH_KEYS = new Set(['name', 'type', 'facilityCode', 'location', 'baseUrl', 'practitionerListEndpoint', 'gatewayAuthKey', 'practitionerList', 'isActive']);
const VALID_TYPES = new Set<ProviderType>(['hospital', 'clinic', 'laboratory', 'pharmacy', 'imaging', 'other']);

export async function GET(request: NextRequest, { params }: Ctx) {
  const { auth, error } = await requireAuth(request);
  if (error) return error;

  try {
    const { id } = await params;
    if (auth.kind === 'apikey' && auth.role !== 'admin' && auth.providerId && auth.providerId !== id) {
      return fail('Forbidden', 403);
    }
    const provider = await findOneDoc<ProviderRecord>(PROVIDERS_COL, { id });
    if (!provider) return fail('Provider not found', 404);
    if (auth.role !== 'admin') {
      const { gatewayAuthKey: _omit, ...safeProvider } = provider;
      void _omit;
      return ok(safeProvider);
    }
    return ok(provider);
  } catch (e) {
    console.error('[Provider GET]', e);
    return fail('Failed to fetch provider');
  }
}

export async function PUT(request: NextRequest, { params }: Ctx) {
  const started = Date.now();
  const { error } = await requireAdmin(request);
  if (error) return error;

  const limited = enforceRateLimit(`providers-write:${getClientIp(request)}`, 20, 60_000);
  if (limited) return limited;

  try {
    const { id } = await params;
    const body = await request.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return fail('Request body must be a JSON object', 400);
    }
    const unexpected = Object.keys(body).filter((k) => !PATCH_KEYS.has(k));
    if (unexpected.length > 0) {
      return fail(`Unexpected field(s): ${unexpected.join(', ')}`, 400);
    }

    const fields: Record<string, unknown> = { updatedAt: new Date().toISOString() };
    for (const k of PATCH_KEYS) {
      if (body[k] === undefined) continue;
      if (k === 'type') {
        if (!VALID_TYPES.has(body.type as ProviderType)) return fail('Invalid provider type', 400);
      }
      if (k === 'baseUrl') {
        const urlCheck = validateOutboundUrl(String(body.baseUrl || ''));
        if (!urlCheck.ok) return fail(`Invalid baseUrl: ${urlCheck.error}`, 400);
        fields.baseUrl = urlCheck.url;
        continue;
      }
      if (k === 'practitionerListEndpoint' && body.practitionerListEndpoint && /^https?:\/\//i.test(String(body.practitionerListEndpoint))) {
        const epCheck = validateOutboundUrl(String(body.practitionerListEndpoint));
        if (!epCheck.ok) return fail(`Invalid practitionerListEndpoint: ${epCheck.error}`, 400);
      }
      fields[k] = body[k];
    }

    const updated = await updateById<ProviderRecord>(PROVIDERS_COL, id, fields);
    if (!updated) return fail('Provider not found', 404);

    await recordGatewayLog({
      method: 'PUT',
      url: `/api/providers/${id}`,
      statusCode: 200,
      durationMs: Date.now() - started,
      clientIp: getClientIp(request),
      providerId: id,
      responseBody: { id, updated: true },
    });
    return ok(updated);
  } catch (e) {
    console.error('[Provider PUT]', e);
    return fail('Failed to update provider');
  }
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  const started = Date.now();
  const { error } = await requireAdmin(request);
  if (error) return error;

  const limited = enforceRateLimit(`providers-write:${getClientIp(request)}`, 20, 60_000);
  if (limited) return limited;

  try {
    const { id } = await params;
    const res = await (await getCollection<ProviderRecord>(PROVIDERS_COL)).deleteOne({ id });
    if (res.deletedCount === 0) return fail('Provider not found', 404);
    await recordGatewayLog({
      method: 'DELETE',
      url: `/api/providers/${id}`,
      statusCode: 204,
      durationMs: Date.now() - started,
      clientIp: getClientIp(request),
      providerId: id,
    });
    return new NextResponse(null, { status: 204 });
  } catch (e) {
    console.error('[Provider DELETE]', e);
    return fail('Failed to delete provider');
  }
}
