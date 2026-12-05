#!/usr/bin/env node
// OPTIONAL: copies live rows from the iHOMIS and WAH Supabase projects into MongoDB
// databases `ihomis` and `wah_hospital`. Idempotent (upsert by `id`).
//
// Needs @supabase/supabase-js only for this one-off script (not an app dependency):
//   npx --yes -p @supabase/supabase-js -p mongodb node database/mongodb/export_ihomis_wah_from_supabase.mjs
// or install it temporarily:  npm i --no-save @supabase/supabase-js
//
// Environment (do NOT commit real values):
//   MONGODB_URI
//   IHOMIS_SUPABASE_URL, IHOMIS_SUPABASE_KEY   (iHOMIS Supabase project)
//   WAH_SUPABASE_URL,    WAH_SUPABASE_KEY      (WAH Supabase project)

import { MongoClient } from 'mongodb';

let createClient;
try {
  ({ createClient } = await import('@supabase/supabase-js'));
} catch {
  console.error('Missing @supabase/supabase-js. Run: npm i --no-save @supabase/supabase-js');
  process.exit(1);
}

const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017';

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

const DATE_FIELDS = ['created_at', 'updated_at'];
const toDoc = (row) => {
  const doc = { ...row };
  for (const f of DATE_FIELDS) if (doc[f]) doc[f] = new Date(doc[f]);
  return doc; // dob / birth_date stay as YYYY-MM-DD strings; JSONB columns arrive as objects
};

const mongo = new MongoClient(uri, { serverSelectionTimeoutMS: 8000 });
try {
  await mongo.connect();
  for (const src of SOURCES) {
    if (!src.url || !src.key) {
      console.log(`- ${src.label}: skipped (credentials not provided)`);
      continue;
    }
    const supabase = createClient(src.url, src.key);
    for (const table of src.tables) {
      const rows = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase.from(table).select('*').range(from, from + 999);
        if (error) throw new Error(`${src.label}.${table}: ${error.message}`);
        rows.push(...data);
        if (data.length < 1000) break;
      }
      if (rows.length) {
        await mongo.db(src.db).collection(table).bulkWrite(
          rows.map((r) => ({ updateOne: { filter: { id: r.id }, update: { $set: toDoc(r) }, upsert: true } }))
        );
      }
      console.log(`  ✔ ${src.label}.${table}: ${rows.length} rows copied -> ${src.db}.${table}`);
    }
  }
} catch (err) {
  console.error('export failed:', err.message);
  process.exitCode = 1;
} finally {
  await mongo.close();
}
