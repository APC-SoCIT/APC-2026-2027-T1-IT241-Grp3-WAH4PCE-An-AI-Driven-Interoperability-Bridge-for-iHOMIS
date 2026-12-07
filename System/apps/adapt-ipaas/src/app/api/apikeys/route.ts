import { NextRequest, NextResponse } from 'next/server';
import { getCollection, insertDoc } from '@/lib/mongodb';
import {
  API_KEYS_COL,
  generateApiKeyToken,
  recordGatewayLog,
  type ApiKeyRecord,
  type ApiKeyRole,
} from '@/lib/batch1';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const col = await getCollection<ApiKeyRecord>(API_KEYS_COL);
    const keys = await col
      .find({}, { projection: { _id: 0, keyHash: 0 } })
      .sort({ createdAt: -1 })
      .toArray();
    return NextResponse.json({ success: true, data: keys });
  } catch (error) {
    console.error('[API Keys GET] error:', error);
    return NextResponse.json({ success: false, error: 'Failed to load API keys' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const started = Date.now();
  try {
    const body = await request.json();
    const owner = String(body.owner || '').trim();
    const role: ApiKeyRole = body.role === 'admin' ? 'admin' : 'user';
    const providerId = body.providerId ? String(body.providerId).trim() : undefined;
    const rateLimit = Number.isFinite(Number(body.rateLimit)) ? Number(body.rateLimit) : 100;

    if (!owner) {
      return NextResponse.json({ success: false, error: 'Owner is required' }, { status: 400 });
    }
    if (role === 'user' && !providerId) {
      return NextResponse.json({ success: false, error: 'Provider is required for user role keys' }, { status: 400 });
    }

    const { rawKey, prefix, keyHash } = generateApiKeyToken();
    const nowIso = new Date().toISOString();
    const created = await insertDoc<ApiKeyRecord>(API_KEYS_COL, {
      prefix,
      keyHash,
      owner,
      providerId,
      role,
      rateLimit,
      isActive: true,
      createdAt: nowIso,
      lastUsedAt: nowIso,
    });

    await recordGatewayLog({
      method: 'POST',
      url: '/api/apikeys',
      statusCode: 201,
      durationMs: Date.now() - started,
      providerId,
      requestBody: { owner, role, providerId, rateLimit },
      responseBody: { id: created.id, prefix },
    });

    return NextResponse.json(
      {
        success: true,
        data: {
          id: created.id,
          key: rawKey,
          prefix,
          owner,
          providerId,
          role,
          rateLimit,
          isActive: true,
          createdAt: created.createdAt,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('[API Keys POST] error:', error);
    return NextResponse.json({ success: false, error: 'Failed to generate API key' }, { status: 500 });
  }
}
