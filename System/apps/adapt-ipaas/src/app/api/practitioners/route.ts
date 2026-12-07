import { NextRequest } from 'next/server';
import { findOneDoc, updateById } from '@/lib/mongodb';
import { fail, listProviders, ok, PROVIDERS_COL, recordGatewayLog, type PractitionerItem, type ProviderRecord } from '@/lib/batch1';
import { enforceRateLimit, getClientIp, requireAdmin, requireAuth } from '@/lib/security';

export const dynamic = 'force-dynamic';

/** GET /api/practitioners — Flatten all practitioners across registered providers. */
export async function GET(request: NextRequest) {
  const { auth, error } = await requireAuth(request);
  if (error) return error;

  try {
    let providers = await listProviders();
    if (auth.kind === 'apikey' && auth.role !== 'admin' && auth.providerId) {
      providers = providers.filter((p) => p.id === auth.providerId);
    }
    const rows = providers.flatMap((p) =>
      (p.practitionerList || []).map((pr) => ({ ...pr, providerId: p.id, providerName: p.name, facilityCode: p.facilityCode }))
    );
    return ok(rows);
  } catch (e) {
    console.error('[Practitioners GET]', e);
    return fail('Failed to load practitioners');
  }
}

/** POST /api/practitioners — Add a practitioner to a provider's practitionerList. */
export async function POST(request: NextRequest) {
  const started = Date.now();
  const { error } = await requireAdmin(request);
  if (error) return error;

  const limited = enforceRateLimit(`practitioners-write:${getClientIp(request)}`, 20, 60_000);
  if (limited) return limited;

  try {
    const body = await request.json();
    const providerId = String(body.providerId || '').trim();
    const code = String(body.code || '').trim();
    const display = String(body.display || '').trim();
    const active = body.active !== false;

    if (!providerId || !code || !display) {
      return fail('providerId, code, and display are required', 400);
    }

    const provider = await findOneDoc<ProviderRecord>(PROVIDERS_COL, { id: providerId });
    if (!provider) return fail('Provider not found', 404);

    const list = [...(provider.practitionerList || [])];
    if (list.some((p) => p.code.toLowerCase() === code.toLowerCase())) {
      return fail(`Practitioner code "${code}" already exists in this provider`, 409);
    }

    const item: PractitionerItem = { code, display, active };
    list.push(item);

    await updateById<ProviderRecord>(PROVIDERS_COL, providerId, {
      practitionerList: list,
      updatedAt: new Date().toISOString(),
    });

    await recordGatewayLog({
      method: 'POST', url: '/api/practitioners', statusCode: 201, durationMs: Date.now() - started,
      providerId, requestBody: item, responseBody: item,
    });
    return ok({ ...item, providerId }, 201);
  } catch (e) {
    console.error('[Practitioners POST]', e);
    return fail('Failed to create practitioner');
  }
}

/** PUT /api/practitioners — Update an existing practitioner inside a provider (or move providers). */
export async function PUT(request: NextRequest) {
  const started = Date.now();
  const { error } = await requireAdmin(request);
  if (error) return error;

  const limited = enforceRateLimit(`practitioners-write:${getClientIp(request)}`, 20, 60_000);
  if (limited) return limited;

  try {
    const body = await request.json();
    const providerId = String(body.providerId || '').trim();
    const targetProviderId = String(body.nextProviderId || providerId).trim();
    const originalCode = String(body.originalCode || body.code || '').trim();
    const code = body.code !== undefined ? String(body.code).trim() : originalCode;
    const display = body.display !== undefined ? String(body.display).trim() : undefined;
    const active = body.active;

    if (!providerId || !originalCode || !code) {
      return fail('providerId, originalCode, and code are required', 400);
    }

    const provider = await findOneDoc<ProviderRecord>(PROVIDERS_COL, { id: providerId });
    if (!provider) return fail('Provider not found', 404);

    const list = [...(provider.practitionerList || [])];
    const idx = list.findIndex((p) => p.code === originalCode);
    if (idx === -1) return fail('Practitioner not found', 404);

    const updatedItem: PractitionerItem = {
      code,
      display: display !== undefined ? display : list[idx].display,
      active: typeof active === 'boolean' ? active : list[idx].active,
    };
    if (!updatedItem.display) return fail('display is required', 400);

    if (targetProviderId !== providerId) {
      const nextProvider = await findOneDoc<ProviderRecord>(PROVIDERS_COL, { id: targetProviderId });
      if (!nextProvider) return fail('Target provider not found', 404);
      const nextList = [...(nextProvider.practitionerList || [])];
      if (nextList.some((p) => p.code.toLowerCase() === code.toLowerCase())) {
        return fail(`Practitioner code "${code}" already exists in target provider`, 409);
      }
      list.splice(idx, 1);
      nextList.push(updatedItem);
      const now = new Date().toISOString();
      await updateById<ProviderRecord>(PROVIDERS_COL, providerId, { practitionerList: list, updatedAt: now });
      await updateById<ProviderRecord>(PROVIDERS_COL, targetProviderId, { practitionerList: nextList, updatedAt: now });
    } else {
      if (
        code.toLowerCase() !== originalCode.toLowerCase() &&
        list.some((p, i) => i !== idx && p.code.toLowerCase() === code.toLowerCase())
      ) {
        return fail(`Practitioner code "${code}" already exists in this provider`, 409);
      }
      list[idx] = updatedItem;
      await updateById<ProviderRecord>(PROVIDERS_COL, providerId, {
        practitionerList: list,
        updatedAt: new Date().toISOString(),
      });
    }

    await recordGatewayLog({
      method: 'PUT', url: '/api/practitioners', statusCode: 200, durationMs: Date.now() - started,
      providerId: targetProviderId, requestBody: { providerId, originalCode, ...updatedItem }, responseBody: updatedItem,
    });
    return ok({ ...updatedItem, providerId: targetProviderId });
  } catch (e) {
    console.error('[Practitioners PUT]', e);
    return fail('Failed to update practitioner');
  }
}

/** DELETE /api/practitioners?providerId=...&code=... — Remove a practitioner from a provider. */
export async function DELETE(request: NextRequest) {
  const started = Date.now();
  const { error } = await requireAdmin(request);
  if (error) return error;

  const limited = enforceRateLimit(`practitioners-write:${getClientIp(request)}`, 20, 60_000);
  if (limited) return limited;

  try {
    const { searchParams } = new URL(request.url);
    const providerId = String(searchParams.get('providerId') || '').trim();
    const code = String(searchParams.get('code') || '').trim();

    if (!providerId || !code) return fail('providerId and code are required', 400);

    const provider = await findOneDoc<ProviderRecord>(PROVIDERS_COL, { id: providerId });
    if (!provider) return fail('Provider not found', 404);

    const list = provider.practitionerList || [];
    const nextList = list.filter((p) => p.code !== code);
    if (nextList.length === list.length) return fail('Practitioner not found', 404);

    await updateById<ProviderRecord>(PROVIDERS_COL, providerId, {
      practitionerList: nextList,
      updatedAt: new Date().toISOString(),
    });

    await recordGatewayLog({
      method: 'DELETE', url: `/api/practitioners?providerId=${providerId}&code=${encodeURIComponent(code)}`,
      statusCode: 200, durationMs: Date.now() - started, providerId,
    });
    return ok({ deleted: true, providerId, code });
  } catch (e) {
    console.error('[Practitioners DELETE]', e);
    return fail('Failed to delete practitioner');
  }
}
