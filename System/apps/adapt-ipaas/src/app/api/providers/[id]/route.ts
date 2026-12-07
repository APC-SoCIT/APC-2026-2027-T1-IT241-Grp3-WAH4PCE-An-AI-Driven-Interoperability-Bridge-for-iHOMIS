import { NextRequest, NextResponse } from 'next/server';
import { findOneDoc, getCollection, updateById } from '@/lib/mongodb';
import { PROVIDERS_COL, recordGatewayLog, type ProviderRecord } from '@/lib/batch1';

export const dynamic = 'force-dynamic';

export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const provider = await findOneDoc<ProviderRecord>(PROVIDERS_COL, { id });
    if (!provider) {
      return NextResponse.json({ success: false, error: 'Provider not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true, data: provider });
  } catch (error) {
    console.error('[Provider GET] error:', error);
    return NextResponse.json({ success: false, error: 'Failed to fetch provider' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const started = Date.now();
  try {
    const { id } = await context.params;
    const body = await request.json();

    const updateFields: Record<string, unknown> = {
      updatedAt: new Date().toISOString(),
    };
    for (const key of [
      'name',
      'type',
      'facilityCode',
      'location',
      'baseUrl',
      'practitionerListEndpoint',
      'gatewayAuthKey',
      'practitionerList',
      'isActive',
    ]) {
      if (body[key] !== undefined) updateFields[key] = body[key];
    }

    const updated = await updateById<ProviderRecord>(PROVIDERS_COL, id, updateFields);
    if (!updated) {
      return NextResponse.json({ success: false, error: 'Provider not found' }, { status: 404 });
    }

    await recordGatewayLog({
      method: 'PUT',
      url: `/api/providers/${id}`,
      statusCode: 200,
      durationMs: Date.now() - started,
      providerId: id,
      responseBody: { id, updated: true },
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error('[Provider PUT] error:', error);
    return NextResponse.json({ success: false, error: 'Failed to update provider' }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const started = Date.now();
  try {
    const { id } = await context.params;
    const col = await getCollection<ProviderRecord>(PROVIDERS_COL);
    const res = await col.deleteOne({ id });
    if (res.deletedCount === 0) {
      return NextResponse.json({ success: false, error: 'Provider not found' }, { status: 404 });
    }

    await recordGatewayLog({
      method: 'DELETE',
      url: `/api/providers/${id}`,
      statusCode: 204,
      durationMs: Date.now() - started,
      providerId: id,
    });

    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error('[Provider DELETE] error:', error);
    return NextResponse.json({ success: false, error: 'Failed to delete provider' }, { status: 500 });
  }
}
