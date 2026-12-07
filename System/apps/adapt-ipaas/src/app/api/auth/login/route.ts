import { NextRequest, NextResponse } from 'next/server';
import { findOneDoc } from '@/lib/mongodb';
import bcrypt from 'bcryptjs';
import { SignJWT } from 'jose';
import { enforceRateLimit, getClientIp, getJwtSecret, type UserRole } from '@/lib/security';
import { recordGatewayLog } from '@/lib/batch1';

export async function POST(request: NextRequest) {
  const started = Date.now();
  const ip = getClientIp(request);
  const limited = enforceRateLimit(`login:${ip}`, 10, 60_000);
  if (limited) return limited;

  try {
    const { email, password } = await request.json();

    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      return NextResponse.json({ error: 'Email and password are required' }, { status: 400 });
    }

    const trimmedIdentifier = email.trim();

    const user = await findOneDoc<{
      id: string; username: string; email: string; name: string; role?: string; password_hash: string;
    }>(
      'app_users',
      { $or: [{ email: trimmedIdentifier }, { username: trimmedIdentifier }] }
    );

    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      await recordGatewayLog({
        method: 'POST', url: '/api/auth/login', statusCode: 401, durationMs: Date.now() - started,
        clientIp: ip, requestBody: { identifier: trimmedIdentifier }, responseBody: { error: 'Invalid credentials' },
      });
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }

    const role: UserRole = user.role === 'admin' ? 'admin' : 'viewer';
    const token = await new SignJWT({ id: user.id, username: user.username, email: user.email, role })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime('7d')
      .sign(getJwtSecret());

    const response = NextResponse.json(
      { user: { id: user.id, username: user.username, email: user.email, name: user.name, role } },
      { status: 200 }
    );

    const isHttps = request.headers.get('x-forwarded-proto') === 'https' || request.url.startsWith('https://');
    response.cookies.set('auth_token', token, {
      httpOnly: true,
      secure: process.env.COOKIE_SECURE === 'true' || isHttps,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });

    await recordGatewayLog({
      method: 'POST', url: '/api/auth/login', statusCode: 200, durationMs: Date.now() - started,
      clientIp: ip, requestBody: { identifier: trimmedIdentifier }, responseBody: { userId: user.id, role },
    });

    return response;
  } catch (error) {
    console.error('Login API error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
