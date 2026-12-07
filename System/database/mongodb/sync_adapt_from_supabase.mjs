#!/usr/bin/env node
// Fetches live rows from the ADAPT iPaaS Supabase REST API over HTTPS (port 443)
// and idempotently upserts them into MongoDB `adapt_ipaas`.
// Zero extra dependencies — uses built-in fetch + the workspace `mongodb` driver.
//
// Usage:
//   MONGODB_URI="mongodb+srv://..." node database/mongodb/sync_adapt_from_supabase.mjs

import { MongoClient } from 'mongodb';

const SUPABASE_URL = process.env.ADAPT_SUPABASE_URL;
const SUPABASE_KEY = process.env.ADAPT_SUPABASE_KEY;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017';
const DB_NAME = process.env.MONGODB_DB_NAME || 'adapt_ipaas';

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('Set ADAPT_SUPABASE_URL and ADAPT_SUPABASE_KEY in your environment before running.');
  process.exit(1);
}

async function fetchTable(table) {
  const rows = [];
  for (let offset = 0; ; offset += 1000) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?select=*&limit=1000&offset=${offset}`, {
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
      },
    });
    if (!res.ok) throw new Error(`Supabase ${table} returned HTTP ${res.status}: ${await res.text()}`);
    const page = await res.json();
    rows.push(...page);
    if (page.length < 1000) break;
  }
  return rows;
}

const toDate = (v) => (v ? new Date(v) : null);

const client = new MongoClient(MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
try {
  const [settingsRaw, logsRaw, usersRaw] = await Promise.all([
    fetchTable('adapt_settings'),
    fetchTable('adapt_transaction_logs'),
    fetchTable('app_users'),
  ]);

  const settings = settingsRaw.map((r) => ({ ...r, updated_at: toDate(r.updated_at) }));
  const logs = logsRaw.map((r) => ({
    ...r,
    version_etag: r.version_etag ?? null,
    created_at: toDate(r.created_at),
    updated_at: toDate(r.updated_at),
  }));
  const users = usersRaw.map((r) => ({ ...r, created_at: toDate(r.created_at) }));

  await client.connect();
  const db = client.db(DB_NAME);

  const upsertAll = async (colName, docs, keyField) => {
    if (!docs.length) return console.log(`  ${colName}: 0 rows`);
    const res = await db.collection(colName).bulkWrite(
      docs.map((d) => ({ updateOne: { filter: { [keyField]: d[keyField] }, update: { $set: d }, upsert: true } })),
      { ordered: true }
    );
    console.log(`  ✔ ${colName}: ${docs.length} fetched (${res.upsertedCount} inserted, ${res.modifiedCount} updated)`);
  };

  await upsertAll('adapt_settings', settings, 'key');
  await upsertAll('adapt_transaction_logs', logs, 'id');
  await upsertAll('app_users', users, 'id');
} catch (err) {
  console.error('Sync failed:', err.message);
  process.exitCode = 1;
} finally {
  await client.close();
}
