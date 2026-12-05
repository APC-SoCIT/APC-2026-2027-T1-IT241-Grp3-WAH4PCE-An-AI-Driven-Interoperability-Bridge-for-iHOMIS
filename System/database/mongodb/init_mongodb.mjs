#!/usr/bin/env node
// Creates the 3 databases, 8 collections, $jsonSchema validators and indexes.
// Idempotent: safe to re-run (uses collMod / createIndex).
//
// Usage:  MONGODB_URI=mongodb://localhost:27017 node database/mongodb/init_mongodb.mjs

import { MongoClient } from 'mongodb';
import { DATABASES, validatorFor } from './schema.mjs';

const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017';

const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8000 });
try {
  await client.connect();
  let collections = 0;
  let indexes = 0;

  for (const [dbName, cols] of Object.entries(DATABASES)) {
    const db = client.db(dbName);
    const existing = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name));

    for (const [name, def] of Object.entries(cols)) {
      const validator = validatorFor(def);
      if (existing.has(name)) {
        await db.command({ collMod: name, validator, validationLevel: 'strict', validationAction: 'error' });
      } else {
        await db.createCollection(name, { validator, validationLevel: 'strict', validationAction: 'error' });
      }
      collections++;

      const col = db.collection(name);
      for (const ix of def.indexes) {
        await col.createIndex(ix.key, { name: ix.name, unique: ix.unique });
        indexes++;
      }
      console.log(`  ✔ ${dbName}.${name} (${def.indexes.length} indexes)`);
    }
  }
  console.log(`\nInitialized ${Object.keys(DATABASES).length} databases, ${collections} collections, ${indexes} indexes.`);
} catch (err) {
  console.error('init_mongodb failed:', err.message);
  process.exitCode = 1;
} finally {
  await client.close();
}
