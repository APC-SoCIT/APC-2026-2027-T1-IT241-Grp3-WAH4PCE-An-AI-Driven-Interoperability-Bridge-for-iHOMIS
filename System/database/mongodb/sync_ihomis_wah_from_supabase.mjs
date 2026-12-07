#!/usr/bin/env node
// Fetches live rows from the iHOMIS and WAH Hospital Supabase REST APIs over HTTPS (port 443)
// and idempotently upserts them into MongoDB databases `ihomis` and `wah_hospital`.
// Zero extra dependencies — uses built-in fetch + the workspace `mongodb` driver.

import { MongoClient } from 'mongodb';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017';

const SOURCES = [
  {
    label: 'iHOMIS',
    url: process.env.IHOMIS_SUPABASE_URL,
    key: process.env.IHOMIS_SUPABASE_KEY,
    db: 'ihomis',
    tables: ['ihomis_patients', 'ihomis_incoming_requests'],
  },
  {
    label: 'WAH',
    url: process.env.WAH_SUPABASE_URL,
    key: process.env.WAH_SUPABASE_KEY,
    db: 'wah_hospital',
    tables: ['wah_patients', 'wah_incoming_requests', 'wah_outbound_requests'],
  },
];

async function fetchTable(url, key, table) {
  const rows = [];
  for (let offset = 0; ; offset += 1000) {
    const res = await fetch(`${url}/rest/v1/${table}?select=*&limit=1000&offset=${offset}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    });
    if (!res.ok) throw new Error(`${table}: HTTP ${res.status} ${await res.text()}`);
    const page = await res.json();
    rows.push(...page);
    if (page.length < 1000) break;
  }
  return rows;
}

const toDoc = (row) => {
  const doc = { ...row };
  if (doc.created_at) doc.created_at = new Date(doc.created_at);
  if (doc.updated_at) doc.updated_at = new Date(doc.updated_at);
  return doc;
};

const client = new MongoClient(MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
try {
  await client.connect();
  for (const src of SOURCES) {
    if (!src.url || !src.key) {
      console.log(`- ${src.label}: skipped (missing env vars)`);
      continue;
    }
    for (const table of src.tables) {
      const raw = await fetchTable(src.url, src.key, table);
      const docs = raw.map(toDoc);
      if (docs.length) {
        const res = await client.db(src.db).collection(table).bulkWrite(
          docs.map((d) => ({ updateOne: { filter: { id: d.id }, update: { $set: d }, upsert: true } })),
          { ordered: true }
        );
        console.log(`  ✔ ${src.db}.${table}: ${docs.length} fetched (${res.upsertedCount} inserted, ${res.modifiedCount} updated)`);
      } else {
        console.log(`  ✔ ${src.db}.${table}: 0 rows`);
      }
    }
  }
} catch (err) {
  console.error('Sync failed:', err.message);
  process.exitCode = 1;
} finally {
  await client.close();
}
