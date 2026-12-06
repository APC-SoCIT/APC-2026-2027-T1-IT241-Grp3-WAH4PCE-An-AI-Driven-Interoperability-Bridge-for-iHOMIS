#!/usr/bin/env node
// Repairs the false "Missing Consent" flag on records that were RECEIVED through the iPaaS.
//
// Why: the receiving webhooks used to hardcode `consent_signed: false`. A RECEIVED record can only
// be created by the webhook, which only the iPaaS calls AFTER its consent gate passed
// (api/ingest quarantines unconsented input before it forwards anything), so every RECEIVED record
// was in fact consented. LOCAL records are never touched: their flag comes from the form checkbox.
//
// SAFE BY DEFAULT: runs as a DRY RUN and only prints what would change.
// Add --apply to actually write.
//
// Usage:
//   MONGODB_URI=mongodb+srv://... node database/mongodb/backfill_consent.mjs            # dry run
//   MONGODB_URI=mongodb+srv://... node database/mongodb/backfill_consent.mjs --apply    # write
//
// Optional: IHOMIS_DB_NAME (default "ihomis"), WAH_DB_NAME (default "wah_hospital").

import { MongoClient } from 'mongodb';

const apply = process.argv.includes('--apply');
const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017';

const TARGETS = [
  { db: process.env.IHOMIS_DB_NAME || 'ihomis', collection: 'ihomis_patients' },
  { db: process.env.WAH_DB_NAME || 'wah_hospital', collection: 'wah_patients' },
];

// RECEIVED records whose flag is anything other than an explicit true.
const FILTER = { source: 'RECEIVED', consent_signed: { $ne: true } };

const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8000 });
try {
  await client.connect();
  console.log(apply ? 'MODE: APPLY (writing changes)\n' : 'MODE: DRY RUN (no changes will be written; pass --apply to write)\n');

  let total = 0;
  for (const { db, collection } of TARGETS) {
    const col = client.db(db).collection(collection);
    const docs = await col
      .find(FILTER, { projection: { _id: 0, id: 1, patient_name: 1, status: 1, consent_signed: 1, created_at: 1 } })
      .toArray();

    console.log(`${db}.${collection}: ${docs.length} record(s) to fix`);
    for (const d of docs) {
      console.log(`  - ${d.id}  ${d.patient_name ?? '(no name)'}  status=${d.status}  consent_signed=${d.consent_signed}`);
    }

    if (apply && docs.length > 0) {
      const res = await col.updateMany(FILTER, { $set: { consent_signed: true, updated_at: new Date() } });
      console.log(`  ✔ updated ${res.modifiedCount}`);
    }
    total += docs.length;
  }

  console.log(`\n${apply ? 'Fixed' : 'Would fix'} ${total} record(s).`);
  if (!apply && total > 0) console.log('Re-run with --apply to write these changes.');
} catch (err) {
  console.error('backfill_consent failed:', err.message);
  process.exitCode = 1;
} finally {
  await client.close();
}
