import { NextRequest, NextResponse } from 'next/server';
import { checkWahtermelonStatus } from '@/lib/wahtermelon';

export const dynamic = 'force-dynamic';

/** GET /api/wahtermelon/status — Live Partner API connectivity & auth check (never returns raw key). */
export async function GET(request: NextRequest) {
  const overrideKey = request.headers.get('x-partner-api-key') || undefined;
  const status = await checkWahtermelonStatus(overrideKey);
  return NextResponse.json({ success: true, ...status });
}
