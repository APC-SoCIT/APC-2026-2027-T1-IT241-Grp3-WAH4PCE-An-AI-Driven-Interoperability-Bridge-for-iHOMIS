import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

function resolveIpaasUrl(): string {
  const raw =
    process.env.IPAAS_API_URL ||
    process.env.NEXT_PUBLIC_IPAAS_API_URL ||
    (process.env.VERCEL || process.env.NODE_ENV === 'production'
      ? 'https://wah4pce-merge-conflict.vercel.app/api'
      : 'http://localhost:3000/api');
  return raw.replace(/\/+$/, '');
}

/** Server-side proxy so iHOMIS forwards to ADAPT iPaaS using its secret X-API-Key. */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { action?: string; data?: Record<string, unknown> };
    const action = body.action === 'decline' ? 'decline' : body.action === 'ingest' ? 'ingest' : null;
    if (!action || !body.data || typeof body.data !== 'object') {
      return NextResponse.json({ success: false, message: 'Invalid proxy request' }, { status: 400 });
    }

    const forwardBody: Record<string, unknown> = { ...body.data };
    if (action === 'ingest' && forwardBody.consent_signed === true) {
      const p = forwardBody.payload;
      if (p && typeof p === 'object' && !Array.isArray(p)) {
        forwardBody.payload = { ...(p as Record<string, unknown>), consent: { signed: true, act: 'RA-10173' } };
      } else if (typeof p === 'string' && !/ZCN\|SIGNED/i.test(p)) {
        forwardBody.payload = `${p.trimEnd()}\nZCN|SIGNED|RA10173`;
      }
    }

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (process.env.IPAAS_API_KEY) {
      headers['X-API-Key'] = process.env.IPAAS_API_KEY;
    }

    const res = await fetch(`${resolveIpaasUrl()}/${action}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(forwardBody),
      cache: 'no-store',
    });
    const json = await res.json().catch(() => ({ success: false, message: `iPaaS returned ${res.status}` }));
    return NextResponse.json(json, { status: res.status });
  } catch (error) {
    console.error('[iHOMIS iPaaS Proxy]', error);
    return NextResponse.json({ success: false, message: 'Failed to reach iPaaS' }, { status: 502 });
  }
}
