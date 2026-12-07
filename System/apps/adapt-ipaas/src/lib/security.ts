import { createHash } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { jwtVerify } from 'jose';
import { findOneDoc, updateById } from './mongodb';
import { API_KEYS_COL, type ApiKeyRecord, type ApiKeyRole } from './batch1';

export type UserRole = 'admin' | 'viewer';

export type AuthContext =
  | { kind: 'session'; userId: string; username: string; email: string; role: UserRole }
  | { kind: 'apikey'; keyId: string; owner: string; role: ApiKeyRole; providerId?: string; rateLimit: number };

const WEAK_FALLBACK_SECRET = 'super-secret-fallback-key-replace-me-in-production';

/** Returns the HMAC secret for HS256 JWTs, failing closed in production if weak or missing. */
export function getJwtSecret(): Uint8Array {
  const raw = process.env.JWT_SECRET || '';
  if (process.env.NODE_ENV === 'production') {
    if (!raw || raw.length < 32 || raw === WEAK_FALLBACK_SECRET) {
      throw new Error('JWT_SECRET must be set to at least 32 characters in production');
    }
    return new TextEncoder().encode(raw);
  }
  return new TextEncoder().encode(raw || WEAK_FALLBACK_SECRET);
}

/** Verifies an HS256 session JWT and returns its claims, or null if invalid. */
export async function verifySessionToken(
  token: string
): Promise<{ id: string; username: string; email: string; role: UserRole } | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret(), { algorithms: ['HS256'] });
    const id = typeof payload.id === 'string' ? payload.id : '';
    const username = typeof payload.username === 'string' ? payload.username : '';
    const email = typeof payload.email === 'string' ? payload.email : '';
    if (!id) return null;
    const role: UserRole = payload.role === 'admin' ? 'admin' : 'viewer';
    return { id, username, email, role };
  } catch {
    return null;
  }
}

function extractApiKeyHeader(request: NextRequest): string | null {
  const direct = request.headers.get('x-api-key')?.trim();
  if (direct) return direct;
  const authHeader = request.headers.get('authorization')?.trim();
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token.startsWith('wah_live_')) return token;
  }
  return null;
}

/** Authenticates a request via session cookie (`auth_token`) or `X-API-Key` header. */
export async function authenticateRequest(request: NextRequest): Promise<AuthContext | null> {
  const sessionCookie = request.cookies.get('auth_token')?.value;
  if (sessionCookie) {
    const claims = await verifySessionToken(sessionCookie);
    if (claims) {
      const user = await findOneDoc<{ id: string; username: string; email: string; role?: string }>(
        'app_users',
        { id: claims.id }
      );
      if (user) {
        return {
          kind: 'session',
          userId: user.id,
          username: user.username,
          email: user.email,
          role: user.role === 'admin' ? 'admin' : 'viewer',
        };
      }
    }
  }

  const rawKey = extractApiKeyHeader(request);
  if (rawKey && rawKey.startsWith('wah_live_')) {
    const keyHash = createHash('sha256').update(rawKey).digest('hex');
    const keyDoc = await findOneDoc<ApiKeyRecord>(API_KEYS_COL, { keyHash, isActive: true });
    if (keyDoc) {
      void updateById<ApiKeyRecord>(API_KEYS_COL, keyDoc.id, { lastUsedAt: new Date().toISOString() }).catch(() => {});
      return {
        kind: 'apikey',
        keyId: keyDoc.id,
        owner: keyDoc.owner,
        role: keyDoc.role === 'admin' ? 'admin' : 'user',
        providerId: keyDoc.providerId,
        rateLimit: Number.isFinite(keyDoc.rateLimit) && keyDoc.rateLimit > 0 ? keyDoc.rateLimit : 100,
      };
    }
  }

  return null;
}

export async function requireAuth(
  request: NextRequest
): Promise<{ auth: AuthContext; error?: never } | { auth?: never; error: NextResponse }> {
  const auth = await authenticateRequest(request);
  if (!auth) {
    return { error: NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 }) };
  }
  return { auth };
}

export async function requireAdmin(
  request: NextRequest
): Promise<{ auth: AuthContext; error?: never } | { auth?: never; error: NextResponse }> {
  const res = await requireAuth(request);
  if (res.error) return res;
  if (res.auth.role !== 'admin') {
    return { error: NextResponse.json({ success: false, error: 'Forbidden: admin role required' }, { status: 403 }) };
  }
  return { auth: res.auth };
}

export function getClientIp(request: NextRequest): string {
  return (
    request.headers.get('cf-connecting-ip')?.trim() ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    '127.0.0.1'
  );
}

const rateBuckets = new Map<string, number[]>();

/** Sliding-window rate limiter. Returns a 429 response if exceeded, or null when allowed. */
export function enforceRateLimit(key: string, limit: number, windowMs: number): NextResponse | null {
  const now = Date.now();
  const cutoff = now - windowMs;
  const timestamps = (rateBuckets.get(key) || []).filter((t) => t > cutoff);
  if (timestamps.length >= limit) {
    const oldest = timestamps[0] ?? now;
    const retryAfter = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    rateBuckets.set(key, timestamps);
    return NextResponse.json(
      { success: false, error: 'Too many requests' },
      { status: 429, headers: { 'Retry-After': String(retryAfter) } }
    );
  }
  timestamps.push(now);
  rateBuckets.set(key, timestamps);
  return null;
}

function isPrivateOrReservedIpv4(host: string): boolean {
  const parts = host.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function isBlockedHostname(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    h === 'localhost' ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h === 'metadata.google.internal' ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h.endsWith('.localhost')
  ) {
    return true;
  }
  if (h.includes(':')) {
    const lower = h.toLowerCase();
    if (lower === '::1' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) {
      return true;
    }
  }
  return isPrivateOrReservedIpv4(h);
}

const TRUSTED_LOCAL_BRIDGES = new Set(['127.0.0.1:3001', '127.0.0.1:3002']);

/** Validates outbound provider/webhook URLs against SSRF (blocks metadata, private IPs, localhost). */
export function validateOutboundUrl(rawUrl: string): { ok: true; url: string } | { ok: false; error: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, error: 'Invalid URL format' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'Only http and https URLs are allowed' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'URLs with embedded credentials are not allowed' };
  }

  const hostPort = `${parsed.hostname.toLowerCase()}${parsed.port ? `:${parsed.port}` : ''}`;
  if (process.env.ALLOW_LOCAL_DUMMY_PROVIDERS === 'true' && TRUSTED_LOCAL_BRIDGES.has(hostPort)) {
    return { ok: true, url: parsed.toString().replace(/\/+$/, '') };
  }

  if (isBlockedHostname(parsed.hostname)) {
    return { ok: false, error: 'Outbound URLs targeting localhost, private networks, or metadata services are blocked' };
  }

  if (process.env.NODE_ENV === 'production' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'HTTPS is required for outbound URLs in production' };
  }

  return { ok: true, url: parsed.toString().replace(/\/+$/, '') };
}

/** Verifies patient consent (RA 10173) inside the payload itself rather than trusting bare root flags. */
export function hasPayloadConsent(payload: unknown): boolean {
  if (typeof payload === 'string') {
    return /(?:^|[\r\n])ZCN\|SIGNED(?:\||$)/i.test(payload);
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return false;
  }
  const obj = payload as Record<string, unknown>;
  if (obj.consent_signed === true) return true;
  if (obj.consent && typeof obj.consent === 'object' && (obj.consent as Record<string, unknown>).signed === true) {
    return true;
  }
  if (Array.isArray(obj.entry)) {
    return obj.entry.some((item) => {
      if (!item || typeof item !== 'object') return false;
      const resource = (item as Record<string, unknown>).resource as Record<string, unknown> | undefined;
      return resource?.resourceType === 'Consent' && resource?.status === 'active';
    });
  }
  return false;
}

/** Strips internal env names, partner auth hints, and stack-like details from external errors. */
export function sanitizeExternalError(raw: string): string {
  const text = (raw || '').trim();
  if (!text) return 'External forwarding failed';
  if (/partner api key|unauthenticated|EXTERNAL_PARTNER_|WAHTERMELON_|SYSTEM_USER_ID|is not configured/i.test(text)) {
    return 'External partner authentication or configuration error';
  }
  if (/at\s+\S+\s+\(|Error:\s|\n\s+at\s/i.test(text)) {
    return 'External forwarding failed';
  }
  return text.slice(0, 180);
}
