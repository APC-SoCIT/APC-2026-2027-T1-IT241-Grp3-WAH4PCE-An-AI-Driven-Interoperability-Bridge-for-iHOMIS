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
  const { ai_enabled } = await request.json();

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
