import { NextResponse } from 'next/server';
import { findOneDoc, insertDoc, isDuplicateKeyError } from '@/lib/mongodb';
import bcrypt from 'bcryptjs';
import { SignJWT } from 'jose';

const JWT_SECRET = new TextEncoder().encode(process.env.JWT_SECRET || 'super-secret-fallback-key-replace-me-in-production');

export async function POST(request: Request) {
  try {
    const { username, name, email, password } = await request.json();

    if (!username || !name || !email || !password) {
      return NextResponse.json({ error: 'All fields are required' }, { status: 400 });
    }

    // Check if user already exists
    const existingUser = await findOneDoc('app_users', { $or: [{ email }, { username }] });

    if (existingUser) {
      return NextResponse.json({ error: 'Username or email already taken' }, { status: 409 });
    }

    // Hash the password
    const salt = await bcrypt.genSalt(10);
    const password_hash = await bcrypt.hash(password, salt);

    // Insert the user
    let newUser: { id: string; username: string; email: string; name: string };
    try {
      const created = await insertDoc<{ id: string; username: string; email: string; name: string }>('app_users', {
        username,
        name,
        email,
        password_hash,
      });
      newUser = { id: created.id, username: created.username, email: created.email, name: created.name };
    } catch (insertError) {
      if (isDuplicateKeyError(insertError)) {
        return NextResponse.json({ error: 'Username or email already taken' }, { status: 409 });
      }
      console.error('Registration error:', insertError);
      return NextResponse.json({ error: 'Failed to create user' }, { status: 500 });
    }

    // Generate JWT
    const token = await new SignJWT({ id: newUser.id, username: newUser.username, email: newUser.email })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime('7d')
      .sign(JWT_SECRET);

    const response = NextResponse.json({ user: newUser }, { status: 201 });
    
    const isHttps = request.headers.get('x-forwarded-proto') === 'https' || request.url.startsWith('https://');
    response.cookies.set('auth_token', token, {
      httpOnly: true,
      secure: process.env.COOKIE_SECURE === 'true' || isHttps,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7, // 7 days
    });

    return response;
  } catch (error) {
    console.error('Registration API error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
