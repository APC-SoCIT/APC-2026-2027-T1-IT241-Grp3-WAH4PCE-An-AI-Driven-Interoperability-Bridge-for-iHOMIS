import { NextRequest, NextResponse } from 'next/server';
import { findOneDoc, updateDoc } from '@/lib/mongodb';
import { enforceRateLimit, getClientIp, requireAdmin, requireAuth } from '@/lib/security';
import { recordGatewayLog } from '@/lib/batch1';

/**
 * GET /api/ai-toggle
 * Returns the current AI enabled/disabled state from the settings table.
 */
export async function GET(request: NextRequest) {
  const { error } = await requireAuth(request);
  if (error) return error;

  try {
    const data = await findOneDoc<{ value: string }>('adapt_settings', { key: 'ai_enabled' });
    if (!data) {
      return NextResponse.json({ ai_enabled: true });
    }
    return NextResponse.json({ ai_enabled: data.value === 'true' });
  } catch {
    return NextResponse.json({ ai_enabled: true });
  }
}

/**
 * POST /api/ai-toggle
 * Toggles AI on or off (admin only).
 */
export async function POST(request: NextRequest) {
  const started = Date.now();
  const { error } = await requireAdmin(request);
  if (error) return error;

  const limited = enforceRateLimit(`ai-toggle:${getClientIp(request)}`, 20, 60_000);
  if (limited) return limited;

  let ai_enabled: unknown;
  try {
    ({ ai_enabled } = await request.json());
  } catch {
    return NextResponse.json({ success: false, error: 'Request body must be valid JSON' }, { status: 400 });
  }

  if (typeof ai_enabled !== 'boolean') {
    return NextResponse.json({ success: false, error: 'ai_enabled must be true or false' }, { status: 400 });
  }

  try {
    await updateDoc('adapt_settings', { key: 'ai_enabled' }, { value: String(ai_enabled) }, { upsert: true });
    await recordGatewayLog({
      method: 'POST',
      url: '/api/ai-toggle',
      statusCode: 200,
      durationMs: Date.now() - started,
      clientIp: getClientIp(request),
      requestBody: { ai_enabled },
      responseBody: { success: true, ai_enabled },
    });
  } catch (err) {
    console.error('[AI Toggle] Failed to save setting:', err);
    return NextResponse.json({ success: false, error: 'Failed to save setting' }, { status: 500 });
  }

  return NextResponse.json({ success: true, ai_enabled });
}
