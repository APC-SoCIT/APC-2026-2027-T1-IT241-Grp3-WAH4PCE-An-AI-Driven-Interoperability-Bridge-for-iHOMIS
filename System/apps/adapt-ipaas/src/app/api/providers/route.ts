import { NextRequest } from 'next/server';
import { insertDoc } from '@/lib/mongodb';
import { fail, listProviders, ok, PROVIDERS_COL, recordGatewayLog, type ProviderRecord, type ProviderType } from '@/lib/batch1';
import { enforceRateLimit, getClientIp, requireAdmin, requireAuth, validateOutboundUrl } from '@/lib/security';

export const dynamic = 'force-dynamic';
const VALID_TYPES = new Set<ProviderType>(['hospital', 'clinic', 'laboratory', 'pharmacy', 'imaging', 'other']);
const ALLOWED_PROVIDER_FIELDS = new Set([
  'name',
  'type',
  'facilityCode',
  'location',
  'baseUrl',
  'practitionerListEndpoint',
  'gatewayAuthKey',
  'practitionerList',
  'isActive',
]);

export async function GET(request: NextRequest) {
  const { auth, error } = await requireAuth(request);
  if (error) return error;

  try {
    let providers = await listProviders();
    if (auth.kind === 'apikey' && auth.role !== 'admin' && auth.providerId) {
      providers = providers.filter((p) => p.id === auth.providerId);
    }
    if (auth.role !== 'admin') {
      providers = providers.map(({ gatewayAuthKey: _omit, ...rest }) => {
        void _omit;
        return rest;
      });
    }
    return ok(providers);
  } catch (e) {
    console.error('[Providers GET]', e);
    return fail('Failed to load providers');
  }
}

export async function POST(request: NextRequest) {
  const started = Date.now();
  const { error } = await requireAdmin(request);
  if (error) return error;

  const limited = enforceRateLimit(`providers-write:${getClientIp(request)}`, 20, 60_000);
  if (limited) return limited;

  try {
    const body = await request.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return fail('Request body must be a JSON object', 400);
    }
    const unexpected = Object.keys(body).filter((k) => !ALLOWED_PROVIDER_FIELDS.has(k));
    if (unexpected.length > 0) {
      return fail(`Unexpected field(s): ${unexpected.join(', ')}`, 400);
    }

    const name = String(body.name || '').trim();
    const type = String(body.type || 'hospital').trim() as ProviderType;
    const facilityCode = String(body.facilityCode || '').trim();
    const location = String(body.location || '').trim();
    const rawBaseUrl = String(body.baseUrl || '').trim();
    const gatewayAuthKey = String(body.gatewayAuthKey || '').trim();
    const practitionerListEndpoint = String(body.practitionerListEndpoint || '').trim();

    if (!name || !facilityCode || !location || !rawBaseUrl || !gatewayAuthKey) {
      return fail('name, facilityCode, location, baseUrl, and gatewayAuthKey are required', 400);
    }
    if (!VALID_TYPES.has(type)) return fail('Invalid provider type', 400);

    const urlCheck = validateOutboundUrl(rawBaseUrl);
    if (!urlCheck.ok) return fail(`Invalid baseUrl: ${urlCheck.error}`, 400);

    if (practitionerListEndpoint && /^https?:\/\//i.test(practitionerListEndpoint)) {
      const epCheck = validateOutboundUrl(practitionerListEndpoint);
      if (!epCheck.ok) return fail(`Invalid practitionerListEndpoint: ${epCheck.error}`, 400);
    }

    const now = new Date().toISOString();
    const created = await insertDoc<ProviderRecord>(PROVIDERS_COL, {
      name,
      type,
      facilityCode,
      location,
      baseUrl: urlCheck.url,
      gatewayAuthKey,
      practitionerListEndpoint,
      practitionerList: Array.isArray(body.practitionerList) ? body.practitionerList : [],
      isActive: body.isActive !== false,
      createdAt: now,
      updatedAt: now,
    });

    await recordGatewayLog({
      method: 'POST',
      url: '/api/providers',
      statusCode: 201,
      durationMs: Date.now() - started,
      clientIp: getClientIp(request),
      providerId: created.id,
      requestBody: { name, type, facilityCode, location, baseUrl: urlCheck.url },
      responseBody: { id: created.id, name },
    });
    return ok(created, 201);
  } catch (e) {
    console.error('[Providers POST]', e);
    return fail('Failed to create provider');
  }
}
