import { NextRequest, NextResponse } from 'next/server';
import { findOneDoc, getCollection, insertDoc, isDuplicateKeyError } from '@/lib/mongodb';
import bcrypt from 'bcryptjs';
import { SignJWT } from 'jose';
import { enforceRateLimit, getClientIp, getJwtSecret, requireAdmin, type UserRole } from '@/lib/security';
import { recordGatewayLog } from '@/lib/batch1';

export async function POST(request: NextRequest) {
  const started = Date.now();
  const ip = getClientIp(request);
  const limited = enforceRateLimit(`register:${ip}`, 5, 60_000);
  if (limited) return limited;

  try {
    const userCount = await (await getCollection('app_users')).countDocuments({}, { limit: 1 });
    const isBootstrap = userCount === 0;
    let adminActor = false;

    if (!isBootstrap) {
      if (process.env.ALLOW_SELF_REGISTER !== 'true') {
        const adminCheck = await requireAdmin(request);
        if (adminCheck.error) {
          return NextResponse.json(
            { error: 'Public registration is disabled. Sign in as an admin to add users.' },
            { status: 403 }
          );
        }
        adminActor = true;
      }
    }

    const body = await request.json();
    const { username, name, email, password } = body;

    if (
      typeof username !== 'string' || typeof name !== 'string' ||
      typeof email !== 'string' || typeof password !== 'string' ||
      !username.trim() || !name.trim() || !email.trim() || !password
    ) {
      return NextResponse.json({ error: 'All fields are required' }, { status: 400 });
    }

    const cleanUsername = username.trim();
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    const existingUser = await findOneDoc('app_users', { $or: [{ email: cleanEmail }, { username: cleanUsername }] });
    if (existingUser) {
      return NextResponse.json({ error: 'Username or email already taken' }, { status: 409 });
    }

    const role: UserRole = isBootstrap
      ? 'admin'
      : adminActor && body.role === 'admin'
        ? 'admin'
        : 'viewer';

    const salt = await bcrypt.genSalt(10);
    const password_hash = await bcrypt.hash(password, salt);

    let newUser: { id: string; username: string; email: string; name: string; role: UserRole };
    try {
      const created = await insertDoc<{ id: string; username: string; email: string; name: string; role: UserRole }>('app_users', {
        username: cleanUsername,
        name: cleanName,
        email: cleanEmail,
        role,
        password_hash,
      });
      newUser = { id: created.id, username: created.username, email: created.email, name: created.name, role: created.role };
    } catch (insertError) {
      if (isDuplicateKeyError(insertError)) {
        return NextResponse.json({ error: 'Username or email already taken' }, { status: 409 });
      }
      console.error('Registration error:', insertError);
      return NextResponse.json({ error: 'Failed to create user' }, { status: 500 });
    }

    await recordGatewayLog({
      method: 'POST', url: '/api/auth/register', statusCode: 201, durationMs: Date.now() - started,
      clientIp: ip, requestBody: { username: cleanUsername, email: cleanEmail, role }, responseBody: { id: newUser.id },
    });

    const response = NextResponse.json({ user: newUser }, { status: 201 });

    // Only issue a session cookie during initial bootstrap or public self-registration, never overwriting an admin's session.
    if (!adminActor) {
      const token = await new SignJWT({ id: newUser.id, username: newUser.username, email: newUser.email, role: newUser.role })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuedAt()
        .setExpirationTime('7d')
        .sign(getJwtSecret());

      const isHttps = request.headers.get('x-forwarded-proto') === 'https' || request.url.startsWith('https://');
      response.cookies.set('auth_token', token, {
        httpOnly: true,
        secure: process.env.COOKIE_SECURE === 'true' || isHttps,
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 24 * 7,
      });
    }

    return response;
  } catch (error) {
    console.error('Registration API error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
