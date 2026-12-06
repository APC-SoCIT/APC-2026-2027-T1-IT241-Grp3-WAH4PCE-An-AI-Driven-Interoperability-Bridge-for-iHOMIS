import { NextRequest, NextResponse } from 'next/server';
import { findOneDoc, updateDoc } from '@/lib/mongodb';

/**
 * GET /api/ai-toggle
 * Returns the current AI enabled/disabled state from the settings table.
 */
export async function GET() {
  try {
    const data = await findOneDoc<{ value: string }>('adapt_settings', { key: 'ai_enabled' });
    if (!data) {
      // Default to AI enabled if no setting exists
      return NextResponse.json({ ai_enabled: true });
    }
    return NextResponse.json({ ai_enabled: data.value === 'true' });
  } catch {
    return NextResponse.json({ ai_enabled: true });
  }
}

/**
 * POST /api/ai-toggle
 * Toggles AI on or off.
 * Body: { ai_enabled: boolean }
 */
export async function POST(request: NextRequest) {
  let ai_enabled: unknown;
  try {
    ({ ai_enabled } = await request.json());
  } catch {
    return NextResponse.json({ success: false, error: 'Request body must be valid JSON' }, { status: 400 });
  }

  // Only an explicit boolean is accepted. Anything else (missing, "false", 0...) would otherwise be
  // stored as a string like "undefined" and silently read back as "AI off".
  if (typeof ai_enabled !== 'boolean') {
    return NextResponse.json({ success: false, error: 'ai_enabled must be true or false' }, { status: 400 });
  }

  try {
    await updateDoc('adapt_settings', { key: 'ai_enabled' }, { value: String(ai_enabled) }, { upsert: true });
  } catch (error) {
    console.error('[AI Toggle] Failed to save setting:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Failed to save setting' },
      { status: 500 }
    );
  }

  console.log(`[AI Toggle] AI transformation is now ${ai_enabled ? 'ENABLED' : 'DISABLED (Go Algorithm Mode)'}`);
  return NextResponse.json({ success: true, ai_enabled });
}
