import { randomUUID } from 'crypto';
import { MongoClient, type Collection, type Db, type Document, type Filter } from 'mongodb';

/**
 * MongoDB connection layer (replaces the former Supabase client).
 * - MongoClient promise is cached on globalThis (safe for Next.js HMR + standalone builds).
 * - Documents keep a UUID v4 string `id`; the internal `_id` is never returned to callers.
 * - Every update helper injects `updated_at` (parity with the PostgreSQL BEFORE UPDATE trigger).
 */

const DEFAULT_DB_NAME = 'wah_hospital';

const globalForMongo = globalThis as unknown as { __mongoClientPromise?: Promise<MongoClient> };

function getClient(): Promise<MongoClient> {
  if (!globalForMongo.__mongoClientPromise) {
    const uri = process.env.MONGODB_URI;
    if (!uri) {
      throw new Error('MONGODB_URI is not configured. Set MONGODB_URI (e.g. mongodb://localhost:27017) in your environment.');
    }
    const promise = new MongoClient(uri).connect();
    // Drop the cached promise on failure so the next request can retry.
    promise.catch(() => {
      globalForMongo.__mongoClientPromise = undefined;
    });
    globalForMongo.__mongoClientPromise = promise;
  }
  return globalForMongo.__mongoClientPromise;
}

export async function getDb(): Promise<Db> {
  const client = await getClient();
  return client.db(process.env.MONGODB_DB_NAME || DEFAULT_DB_NAME);
}

export async function getCollection<T extends Document = Document>(name: string): Promise<Collection<T>> {
  const db = await getDb();
  return db.collection<T>(name);
}

/** Generate a UUID v4 string for the `id` field. */
export function newId(): string {
  return randomUUID();
}

/** True when the error is a MongoDB duplicate-key violation (code 11000). */
export function isDuplicateKeyError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: number }).code === 11000;
}

/** Strip the internal `_id` field from a document. */
export function stripId<T extends Document>(doc: T): Omit<T, '_id'> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { _id, ...rest } = doc;
  return rest;
}

/** Escape user input for safe use inside a RegExp. */
export function escapeRegex(input: string): string {
  const BACKSLASH = String.fromCharCode(92);
  const special = '.*+?^${}()|[]' + BACKSLASH;
  return Array.from(input, (c) => (special.includes(c) ? BACKSLASH + c : c)).join('');
}

/** Drop keys whose value is `undefined` (BSON would store them as null). */
function clean<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) if (v !== undefined) out[k] = v;
  return out as T;
}

/**
 * Insert a document. Adds `id` (UUID v4), `created_at` and `updated_at` unless provided.
 * Returns the stored document without `_id`.
 */
export async function insertDoc<T extends Document = Document>(
  collection: string,
  doc: Record<string, unknown>
): Promise<T> {
  const col = await getCollection(collection);
  const now = new Date();
  const toInsert = clean({ id: newId(), created_at: now, updated_at: now, ...doc });
  await col.insertOne({ ...toInsert });
  return toInsert as unknown as T;
}

/** Find a single document by filter (no `_id`). */
export async function findOneDoc<T extends Document = Document>(
  collection: string,
  filter: Filter<Document>
): Promise<T | null> {
  const col = await getCollection(collection);
  return (await col.findOne(filter, { projection: { _id: 0 } })) as unknown as T | null;
}

/**
 * Update the first document matching `filter` with `$set` fields (+ automatic `updated_at`).
 * Returns the updated document (no `_id`) or null when nothing matched.
 */
export async function updateDoc<T extends Document = Document>(
  collection: string,
  filter: Filter<Document>,
  set: Record<string, unknown>,
  options: { upsert?: boolean } = {}
): Promise<T | null> {
  const col = await getCollection(collection);
  const doc = await col.findOneAndUpdate(
    filter,
    { $set: { ...clean(set), updated_at: new Date() } },
    { returnDocument: 'after', projection: { _id: 0 }, upsert: options.upsert ?? false }
  );
  return doc as unknown as T | null;
}

/** Convenience wrapper: update by UUID `id`. */
export function updateById<T extends Document = Document>(
  collection: string,
  id: string,
  set: Record<string, unknown>
): Promise<T | null> {
  return updateDoc<T>(collection, { id }, set);
}
