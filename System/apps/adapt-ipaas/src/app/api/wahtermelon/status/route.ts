import { NextResponse } from 'next/server';
import { checkWahtermelonStatus } from '@/lib/wahtermelon';

export const dynamic = 'force-dynamic';

/** GET /api/wahtermelon/status — Live Partner API connectivity & auth check (never returns raw key). */
export async function GET() {
  const status = await checkWahtermelonStatus();
  return NextResponse.json({ success: true, ...status });
}
