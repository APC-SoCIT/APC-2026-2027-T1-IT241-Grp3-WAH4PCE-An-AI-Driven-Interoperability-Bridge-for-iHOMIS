import { createHash, randomBytes } from 'crypto';
import { headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { getCollection, insertDoc, findOneDoc, updateDoc } from './mongodb';

export type ProviderType = 'hospital' | 'clinic' | 'laboratory' | 'pharmacy' | 'imaging' | 'other';
export interface PractitionerItem { code: string; display: string; active: boolean }
export interface ProviderRecord {
  id: string; name: string; type: ProviderType; facilityCode: string; location: string;
  baseUrl: string; practitionerListEndpoint?: string; practitionerList: PractitionerItem[];
  gatewayAuthKey?: string; isActive: boolean; createdAt: string; updatedAt: string;
}

export type ApiKeyRole = 'admin' | 'user';
export interface ApiKeyRecord {
  id: string; prefix: string; keyHash: string; owner: string; providerId?: string;
  role: ApiKeyRole; rateLimit: number; isActive: boolean; createdAt: string; lastUsedAt: string;
}

export interface GatewayLogRecord {
  id: string; date: string; timestamp: string; method: string; url: string;
  statusCode: number; durationMs: number; clientIp: string; providerId?: string; content: string;
}

export interface GatewaySettings { id: string; validatorDisabled: boolean }

export const PROVIDERS_COL = 'gateway_providers';
export const API_KEYS_COL = 'gateway_api_keys';
export const LOGS_COL = 'gateway_logs';

export const ok = <T>(data: T, status = 200) => NextResponse.json({ success: true, data }, { status });
export const fail = (error: string, status = 500) => NextResponse.json({ success: false, error }, { status });

export function generateApiKeyToken() {
  const rawKey = `wah_live_${randomBytes(24).toString('hex')}`;
  return { rawKey, prefix: rawKey.slice(0, 14), keyHash: createHash('sha256').update(rawKey).digest('hex') };
}

/** Fire-and-forget audit log stored in MongoDB `gateway_logs`. */
export async function recordGatewayLog(entry: {
  method: string; url: string; statusCode: number; durationMs?: number;
  clientIp?: string; providerId?: string; requestBody?: unknown; responseBody?: unknown;
}): Promise<void> {
  try {
    let resolvedIp = entry.clientIp;
    if (!resolvedIp) {
      try {
        const h = await headers();
        resolvedIp = h.get('cf-connecting-ip') || h.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
      } catch { resolvedIp = '127.0.0.1'; }
    }
    const now = new Date();
    const block = (title: string, body: unknown) =>
      body === undefined ? '' : `┌─ ${title}\n  ${JSON.stringify(body, null, 2).replace(/\n/g, '\n  ')}\n└─`;
    const content = [
      `┌─ METADATA\n  Method: ${entry.method}\n  URL: ${entry.url}\n  Status: ${entry.statusCode}\n  Duration: ${entry.durationMs ?? 0}ms\n└─`,
      `┌─ CLIENT INFORMATION\n  IP: ${resolvedIp}\n  Provider ID: ${entry.providerId || 'system'}\n└─`,
      block('REQUEST BODY', entry.requestBody),
      block('RESPONSE BODY', entry.responseBody),
    ].filter(Boolean).join('\n');

    await insertDoc<GatewayLogRecord>(LOGS_COL, {
      date: now.toISOString().slice(0, 10),
      timestamp: now.toISOString(),
      method: entry.method, url: entry.url, statusCode: entry.statusCode,
      durationMs: entry.durationMs ?? 0, clientIp: resolvedIp,
      providerId: entry.providerId, content,
    });
  } catch { /* Audit logging must never break primary API execution. */ }
}

async function getSetting(key: string): Promise<string | null> {
  try {
    const doc = await findOneDoc<{ value: string }>('adapt_settings', { key });
    return doc?.value ?? null;
  } catch { return null; }
}

export async function getGatewaySettings(): Promise<GatewaySettings> {
  try {
    const raw = await getSetting('gateway_settings');
    return { id: 'global', validatorDisabled: raw ? Boolean(JSON.parse(raw).validatorDisabled) : false };
  } catch { return { id: 'global', validatorDisabled: false }; }
}

export async function saveGatewaySettings(next: Partial<GatewaySettings>): Promise<GatewaySettings> {
  const settings: GatewaySettings = { id: 'global', validatorDisabled: Boolean(next.validatorDisabled) };
  await updateDoc('adapt_settings', { key: 'gateway_settings' }, { value: JSON.stringify(settings) }, { upsert: true });
  return settings;
}

export async function getHideBatch1Tabs(): Promise<boolean> {
  return (await getSetting('hide_batch1_tabs')) === 'true';
}

export async function setHideBatch1Tabs(hidden: boolean): Promise<boolean> {
  await updateDoc('adapt_settings', { key: 'hide_batch1_tabs' }, { value: String(hidden) }, { upsert: true });
  return hidden;
}

export async function listProviders(): Promise<ProviderRecord[]> {
  return (await getCollection<ProviderRecord>(PROVIDERS_COL)).find({}, { projection: { _id: 0 } }).sort({ createdAt: -1 }).toArray();
}
