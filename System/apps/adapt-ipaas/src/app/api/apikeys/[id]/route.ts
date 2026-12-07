import { NextRequest, NextResponse } from 'next/server';
import { getCollection, updateById } from '@/lib/mongodb';
import { API_KEYS_COL, fail, ok, recordGatewayLog, type ApiKeyRecord, type ApiKeyRole } from '@/lib/batch1';
import { enforceRateLimit, getClientIp, requireAdmin } from '@/lib/security';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: Ctx) {
  const { error } = await requireAdmin(request);
  if (error) return error;

  try {
    const keyDoc = await (await getCollection<ApiKeyRecord>(API_KEYS_COL)).findOne({ id: (await params).id }, { projection: { _id: 0, keyHash: 0 } });
    return keyDoc ? ok(keyDoc) : fail('API key not found', 404);
  } catch (e) {
    console.error('[API Key GET]', e);
    return fail('Failed to load API key');
  }
}

export async function PUT(request: NextRequest, { params }: Ctx) {
  const started = Date.now();
  const { error } = await requireAdmin(request);
  if (error) return error;

  const limited = enforceRateLimit(`apikeys-write:${getClientIp(request)}`, 20, 60_000);
  if (limited) return limited;

  try {
    const { id } = await params;
    const body = await request.json();
    const fields: Record<string, unknown> = {};

    if (body.owner !== undefined) {
      const owner = String(body.owner).trim();
      if (!owner) return fail('Owner cannot be empty', 400);
      fields.owner = owner;
    }
    if (body.role !== undefined) {
      fields.role = (body.role === 'admin' ? 'admin' : 'user') as ApiKeyRole;
    }
    if (body.providerId !== undefined) {
      fields.providerId = body.providerId ? String(body.providerId).trim() : null;
    }
    if (body.rateLimit !== undefined) {
      const rl = Number(body.rateLimit);
      if (!Number.isFinite(rl) || rl < 1) return fail('rateLimit must be positive', 400);
      fields.rateLimit = Math.round(rl);
    }
    if (typeof body.isActive === 'boolean') {
      fields.isActive = body.isActive;
    }

    const col = await getCollection<ApiKeyRecord>(API_KEYS_COL);
    const existing = await col.findOne({ id }, { projection: { _id: 0 } });
    if (!existing) return fail('API key not found', 404);

    const nextRole = (fields.role as ApiKeyRole | undefined) ?? existing.role;
    const nextProviderId = fields.providerId !== undefined ? fields.providerId : existing.providerId;
    if (nextRole === 'user' && !nextProviderId) {
      return fail('Provider is required for user role keys', 400);
    }

    const updated = await updateById<ApiKeyRecord>(API_KEYS_COL, id, fields);
    if (!updated) return fail('API key not found', 404);
    const { keyHash: _omit, ...safeKey } = updated;
    void _omit;

    await recordGatewayLog({
      method: 'PUT', url: `/api/apikeys/${id}`, statusCode: 200, durationMs: Date.now() - started,
      clientIp: getClientIp(request), providerId: updated.providerId, responseBody: { id, updated: true },
    });
    return ok(safeKey);
  } catch (e) {
    console.error('[API Key PUT]', e);
    return fail('Failed to update API key');
  }
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  const started = Date.now();
  const { error } = await requireAdmin(request);
  if (error) return error;

  const limited = enforceRateLimit(`apikeys-write:${getClientIp(request)}`, 20, 60_000);
  if (limited) return limited;

  try {
    const { id } = await params;
    const res = await (await getCollection<ApiKeyRecord>(API_KEYS_COL)).deleteOne({ id });
    if (res.deletedCount === 0) return fail('API key not found', 404);
    await recordGatewayLog({
      method: 'DELETE', url: `/api/apikeys/${id}`, statusCode: 204, durationMs: Date.now() - started, clientIp: getClientIp(request),
    });
    return new NextResponse(null, { status: 204 });
  } catch (e) {
    console.error('[API Key DELETE]', e);
    return fail('Failed to delete API key');
  }
}
