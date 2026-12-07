import { createHash, randomBytes } from 'crypto';
import { getCollection, insertDoc, findOneDoc, updateDoc } from './mongodb';

export type ProviderType = 'hospital' | 'clinic' | 'laboratory' | 'pharmacy' | 'imaging' | 'other';

export interface PractitionerItem {
  code: string;
  display: string;
  active: boolean;
}

export interface ProviderRecord {
  id: string;
  name: string;
  type: ProviderType;
  facilityCode: string;
  location: string;
  baseUrl: string;
  practitionerListEndpoint?: string;
  practitionerList: PractitionerItem[];
  gatewayAuthKey?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ApiKeyRole = 'admin' | 'user';

export interface ApiKeyRecord {
  id: string;
  prefix: string;
  keyHash: string;
  owner: string;
  providerId?: string;
  role: ApiKeyRole;
  rateLimit: number;
  isActive: boolean;
  createdAt: string;
  lastUsedAt: string;
}

export interface GatewayLogRecord {
  id: string;
  date: string;
  timestamp: string;
  method: string;
  url: string;
  statusCode: number;
  durationMs: number;
  clientIp: string;
  keyId?: string;
  role?: string;
  providerId?: string;
  content: string;
}

export interface GatewaySettings {
  id: string;
  validatorDisabled: boolean;
}

export const PROVIDERS_COL = 'gateway_providers';
export const API_KEYS_COL = 'gateway_api_keys';
export const LOGS_COL = 'gateway_logs';

export function hashApiKey(rawKey: string): string {
  return createHash('sha256').update(rawKey).digest('hex');
}

export function generateApiKeyToken(): { rawKey: string; prefix: string; keyHash: string } {
  const token = `wah_live_${randomBytes(24).toString('hex')}`;
  return {
    rawKey: token,
    prefix: token.slice(0, 14),
    keyHash: hashApiKey(token),
  };
}

export function formatIsoDate(d = new Date()): string {
  return d.toISOString().slice(0, 10);
}

/** Fire-and-forget audit log entry stored in MongoDB `gateway_logs`. */
export async function recordGatewayLog(entry: {
  method: string;
  url: string;
  statusCode: number;
  durationMs?: number;
  clientIp?: string;
  providerId?: string;
  requestBody?: unknown;
  responseBody?: unknown;
}): Promise<void> {
  try {
    const now = new Date();
    const date = formatIsoDate(now);
    const timestamp = now.toISOString();
    const content = [
      '┌─ METADATA',
      `  Method: ${entry.method}`,
      `  URL: ${entry.url}`,
      `  Status: ${entry.statusCode}`,
      `  Duration: ${entry.durationMs ?? 0}ms`,
      '└─',
      '┌─ CLIENT INFORMATION',
      `  IP: ${entry.clientIp || '127.0.0.1'}`,
      entry.providerId ? `  Provider ID: ${entry.providerId}` : '  Provider ID: system',
      '└─',
      entry.requestBody !== undefined
        ? `┌─ REQUEST BODY\n  ${JSON.stringify(entry.requestBody, null, 2).replace(/\n/g, '\n  ')}\n└─`
        : '',
      entry.responseBody !== undefined
        ? `┌─ RESPONSE BODY\n  ${JSON.stringify(entry.responseBody, null, 2).replace(/\n/g, '\n  ')}\n└─`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    await insertDoc<GatewayLogRecord>(LOGS_COL, {
      date,
      timestamp,
      method: entry.method,
      url: entry.url,
      statusCode: entry.statusCode,
      durationMs: entry.durationMs ?? 0,
      clientIp: entry.clientIp || '127.0.0.1',
      providerId: entry.providerId,
      content,
    });
  } catch {
    // Audit logging must never break primary API execution.
  }
}

export async function getGatewaySettings(): Promise<GatewaySettings> {
  try {
    const doc = await findOneDoc<{ value: string }>('adapt_settings', { key: 'gateway_settings' });
    if (!doc) return { id: 'global', validatorDisabled: false };
    const parsed = JSON.parse(doc.value) as Partial<GatewaySettings>;
    return {
      id: 'global',
      validatorDisabled: Boolean(parsed.validatorDisabled),
    };
  } catch {
    return { id: 'global', validatorDisabled: false };
  }
}

export async function saveGatewaySettings(next: Partial<GatewaySettings>): Promise<GatewaySettings> {
  const settings: GatewaySettings = {
    id: 'global',
    validatorDisabled: Boolean(next.validatorDisabled),
  };
  await updateDoc(
    'adapt_settings',
    { key: 'gateway_settings' },
    { value: JSON.stringify(settings) },
    { upsert: true }
  );
  return settings;
}

export async function getHideBatch1Tabs(): Promise<boolean> {
  try {
    const doc = await findOneDoc<{ value: string }>('adapt_settings', { key: 'hide_batch1_tabs' });
    return doc?.value === 'true';
  } catch {
    return false;
  }
}

export async function setHideBatch1Tabs(hidden: boolean): Promise<boolean> {
  await updateDoc(
    'adapt_settings',
    { key: 'hide_batch1_tabs' },
    { value: String(hidden) },
    { upsert: true }
  );
  return hidden;
}

export async function listProviders(): Promise<ProviderRecord[]> {
  const col = await getCollection<ProviderRecord>(PROVIDERS_COL);
  return col.find({}, { projection: { _id: 0 } }).sort({ createdAt: -1 }).toArray();
}
