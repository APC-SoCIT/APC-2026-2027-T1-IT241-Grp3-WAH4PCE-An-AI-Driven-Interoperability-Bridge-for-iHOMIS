import { NextRequest } from 'next/server';
import { getCollection, insertDoc } from '@/lib/mongodb';
import { API_KEYS_COL, fail, generateApiKeyToken, ok, recordGatewayLog, type ApiKeyRecord, type ApiKeyRole } from '@/lib/batch1';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const keys = await (await getCollection<ApiKeyRecord>(API_KEYS_COL))
      .find({}, { projection: { _id: 0, keyHash: 0 } }).sort({ createdAt: -1 }).toArray();
    return ok(keys);
  } catch (e) { console.error('[API Keys GET]', e); return fail('Failed to load API keys'); }
}

export async function POST(request: NextRequest) {
  const started = Date.now();
  try {
    const body = await request.json();
    const owner = String(body.owner || '').trim();
    const role: ApiKeyRole = body.role === 'admin' ? 'admin' : 'user';
    const providerId = body.providerId ? String(body.providerId).trim() : undefined;
    const rateLimit = Number.isFinite(Number(body.rateLimit)) ? Number(body.rateLimit) : 100;

    if (!owner) return fail('Owner is required', 400);
    if (role === 'user' && !providerId) return fail('Provider is required for user role keys', 400);

    const { rawKey, prefix, keyHash } = generateApiKeyToken();
    const now = new Date().toISOString();
    const created = await insertDoc<ApiKeyRecord>(API_KEYS_COL, {
      prefix, keyHash, owner, providerId, role, rateLimit, isActive: true, createdAt: now, lastUsedAt: now,
    });

    await recordGatewayLog({
      method: 'POST', url: '/api/apikeys', statusCode: 201, durationMs: Date.now() - started,
      providerId, requestBody: { owner, role, providerId, rateLimit }, responseBody: { id: created.id, prefix },
    });
    return ok({ id: created.id, key: rawKey, prefix, owner, providerId, role, rateLimit, isActive: true, createdAt: created.createdAt }, 201);
  } catch (e) { console.error('[API Keys POST]', e); return fail('Failed to generate API key'); }
}
