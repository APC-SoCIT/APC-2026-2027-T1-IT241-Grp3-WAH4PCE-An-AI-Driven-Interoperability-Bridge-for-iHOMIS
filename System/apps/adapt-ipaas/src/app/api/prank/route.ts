import { NextRequest, NextResponse } from 'next/server';
import { getHideBatch1Tabs, setHideBatch1Tabs } from '@/lib/batch1';

export const dynamic = 'force-dynamic';

export async function GET() {
  const hidden = await getHideBatch1Tabs();
  return NextResponse.json({ success: true, hidden });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const current = await getHideBatch1Tabs();
    const next = typeof body.hidden === 'boolean' ? body.hidden : !current;
    await setHideBatch1Tabs(next);
    return NextResponse.json({ success: true, hidden: next });
  } catch (error) {
    console.error('[Prank toggle POST] error:', error);
    return NextResponse.json({ success: false, error: 'Failed to toggle visibility' }, { status: 500 });
  }
}
