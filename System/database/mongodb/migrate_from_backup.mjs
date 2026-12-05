#!/usr/bin/env node
// Parses the Supabase pg_dump backup and upserts adapt_settings, adapt_transaction_logs and app_users
// into MongoDB database `adapt_ipaas`. Idempotent (upsert keyed by `key` / `id`).
//
// Usage:
//   MONGODB_URI=mongodb://localhost:27017 node database/mongodb/migrate_from_backup.mjs [path-to-backup]
// Default backup path can also be set with BACKUP_FILE.

import { readFileSync } from 'node:fs';
import { MongoClient } from 'mongodb';

const DEFAULT_BACKUP = 'd:\\WAH4PCE\\db_cluster-05-11-2026@19-04-15.backup\\db_cluster-05-11-2026@19-04-15.backup';
const backupPath = process.argv[2] || process.env.BACKUP_FILE || DEFAULT_BACKUP;
const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017';
const dbName = process.env.MONGODB_DB_NAME || 'adapt_ipaas';

const EXPECTED = { adapt_settings: 1, adapt_transaction_logs: 143, app_users: 4 };

/** Unescape a PostgreSQL COPY text-format field. */
function pgUnescape(field) {
  if (field === '\\N') return null;
  return field.replace(/\\(.)/g, (_, c) => {
    switch (c) {
      case 't': return '\t';
      case 'n': return '\n';
      case 'r': return '\r';
      case 'b': return '\b';
      case 'f': return '\f';
      case 'v': return '\v';
      case '\\': return '\\';
      default: return c;
    }
  });
}

/** Extract rows of `COPY public.<table> (...) FROM stdin;` as arrays of objects. */
function parseCopy(text, table) {
  const lines = text.split('\n');
  const startRe = new RegExp(`^COPY public\\.${table} \\(([^)]*)\\) FROM stdin;`);
  const start = lines.findIndex((l) => startRe.test(l));
  if (start === -1) throw new Error(`COPY block for public.${table} not found in backup`);
  const columns = lines[start].match(startRe)[1].split(',').map((c) => c.trim());
  const rows = [];
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i].replace(/\r$/, '');
    if (line === '\\.') break;
    if (line === '') continue;
    const fields = line.split('\t'); // tabs inside values are escaped as \t, so a raw split is safe
    if (fields.length !== columns.length) throw new Error(`${table}: row ${i} has ${fields.length} fields, expected ${columns.length}`);
    const row = {};
    columns.forEach((c, idx) => (row[c] = pgUnescape(fields[idx])));
    rows.push(row);
  }
  return rows;
}

const toDate = (v) => (v == null ? null : new Date(v.replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00')));
const toJson = (v) => (v == null ? null : JSON.parse(v));

const text = readFileSync(backupPath, 'utf8');
console.log(`Reading backup: ${backupPath}`);

const settings = parseCopy(text, 'adapt_settings').map((r) => ({
  key: r.key,
  value: r.value,
  updated_at: toDate(r.updated_at),
}));

const logs = parseCopy(text, 'adapt_transaction_logs').map((r) => ({
  id: r.id,
  source_system: r.source_system,
  destination_system: r.destination_system,
  source_format: r.source_format,
  destination_format: r.destination_format,
  raw_payload: toJson(r.raw_payload),
  transformed_payload: toJson(r.transformed_payload),
  status: r.status,
  error_message: r.error_message,
  transform_engine: r.transform_engine,
  user_id: r.user_id,
  version_etag: null,
  created_at: toDate(r.created_at),
  updated_at: toDate(r.updated_at),
}));

const users = parseCopy(text, 'app_users').map((r) => ({
  id: r.id,
  username: r.username,
  name: r.name,
  email: r.email,
  password_hash: r.password_hash,
  created_at: toDate(r.created_at),
}));

const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8000 });
let failed = false;
try {
  await client.connect();
  const db = client.db(dbName);

  const upsertAll = async (name, docs, keyField) => {
    if (!docs.length) return;
    const res = await db.collection(name).bulkWrite(
      docs.map((d) => ({ updateOne: { filter: { [keyField]: d[keyField] }, update: { $set: d }, upsert: true } })),
      { ordered: true }
    );
    console.log(`  ${name}: ${res.upsertedCount} inserted, ${res.modifiedCount} updated, ${res.matchedCount - res.modifiedCount} unchanged`);
  };

  await upsertAll('adapt_settings', settings, 'key');
  await upsertAll('adapt_transaction_logs', logs, 'id');
  await upsertAll('app_users', users, 'id');

  console.log('\nVerification (MongoDB count vs expected):');
  for (const [name, expected] of Object.entries(EXPECTED)) {
    const actual = await db.collection(name).countDocuments();
    const ok = actual >= expected && ({ adapt_settings: settings, adapt_transaction_logs: logs, app_users: users }[name].length === expected);
    if (!ok) failed = true;
    console.log(`  ${ok ? '✔' : '✘'} ${name}: ${actual} (expected ${expected})`);
  }
} catch (err) {
  console.error('migrate_from_backup failed:', err.message);
  failed = true;
} finally {
  await client.close();
}
process.exitCode = failed ? 1 : 0;
