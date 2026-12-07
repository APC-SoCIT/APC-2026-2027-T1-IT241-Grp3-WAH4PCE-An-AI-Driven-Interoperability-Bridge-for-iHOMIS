# Supabase (PostgreSQL) to MongoDB Migration — Implementation Plan

> **Target Executor:** Claude Sonnet 5.5 (via Claude Code)
> **Workspace Root:** `System/` (Turborepo monorepo: `apps/adapt-ipaas`, `apps/ihomis`, `apps/wah-hospital`)
> **Backup Source:** `d:\WAH4PCE\db_cluster-05-11-2026@19-04-15.backup\db_cluster-05-11-2026@19-04-15.backup`

---

## 1. Senior Engineering Architectural Decisions (Locked In)

| Decision Area | Chosen Solution | Rationale |
| :--- | :--- | :--- |
| **MongoDB Hosting Target** | **Self-hosted `mongo:7` container in `System/docker-compose.yml`** (with `mongo_data:/data/db` persistent volume, internal Docker URI `mongodb://mongo:27017`, and `127.0.0.1:27017:27017` exposed for local dev/migration tools). Standard `MONGODB_URI` env var remains compatible with MongoDB Atlas (`mongodb+srv://...`) if deployed externally. | `System/docker-compose.yml` and `DEPLOY_PROXMOX.md` deploy to a self-hosted Proxmox VM behind Cloudflare Tunnel. A co-located `mongo:7` container gives zero external latency, zero cloud cost/limits, works on school LAN/offline, and requires no external firewall rules. |
| **MongoDB Client Library** | **Official `mongodb` Node.js driver** (no Mongoose ODM). | Payloads (`raw_payload`, `transformed_payload`, `hl7v2_payload`, `fhir_bundle`) are dynamic JSON documents. Native `mongodb` + server-side `$jsonSchema` validators keep Next.js 16 standalone builds lean without Mongoose schema overhead. |
| **Database Isolation** | **3 isolated databases on the same MongoDB instance** (`adapt_ipaas`, `ihomis`, `wah_hospital`), configured via `MONGODB_URI` + `MONGODB_DB_NAME`. | Mirrors the 3 separate Supabase projects (`eylgfdfnyuygqsccsshm`, `ckzvrmvsbzcoivannzhl`, `muhataifpivawuzejtsx`) while running cleanly on one MongoDB server. |
| **Primary Key Strategy** | **Preserve UUID v4 `id: string`** (generated via `crypto.randomUUID()`) with a unique index on `id`, and **strip `_id`** (`projection: { _id: 0 }`) from all queries. | Every API contract, UI component, webhook, `request_id`, `ipaas_transaction_id`, and `user_id` expects UUID strings. Replacing `id` with `ObjectId` would break cross-service references. |
| **Trigger & Constraint Parity** | **Server-side `$jsonSchema` validators** (`validationLevel: 'strict'`, `validationAction: 'error'`) + **DB helper auto-updating `updated_at: new Date()`** on every update/upsert. | Replicates PostgreSQL `NOT NULL`, `CHECK` enums, and `BEFORE UPDATE` `update_modified_column()` triggers. |
| **Auth Strategy** | **Keep existing custom `bcryptjs` + `jose` JWT (`auth_token` cookie)** backed by `app_users` collection. | Backup inspection confirms all `auth.*`, `storage.*`, `realtime.*`, and `vault.*` tables are empty; Supabase Auth is not used. |
| **Data Migration Strategy** | **Primary:** Parse `COPY public.*` blocks from `db_cluster-05-11-2026@19-04-15.backup` (`adapt_settings`: 1 row, `adapt_transaction_logs`: 143 rows, `app_users`: 4 rows). **Secondary:** Provide `export_ihomis_wah_from_supabase.mjs` to optionally pull live rows from `ihomis` & `wah-hospital` Supabase projects using `.env` before cutover. | Ensures 100% lossless migration of the backup data plus an automated path if live data exists in the other two Supabase projects. |

---

## 2. Exact Schema Mapping (1:1 Parity with Supabase)

### Global Type Mapping
- `UUID` -> `string` (UUID v4)
- `VARCHAR(n)` / `TEXT` -> `string` (`maxLength: n` in `$jsonSchema` where specified)
- `JSONB` -> BSON `object` (never stringified)
- `TIMESTAMPTZ` -> BSON `date` (UTC)
- `DATE` -> `string` (`YYYY-MM-DD`) or `null` (matching existing API payloads)
- `BOOLEAN` -> `bool`

---

### Database 1: `adapt_ipaas` (Source: `db_cluster-05-11-2026@19-04-15.backup`)

#### Collection: `adapt_settings`
- **Columns**:
  - `key`: `string` (`NOT NULL`)
  - `value`: `string` (`NOT NULL`)
  - `updated_at`: `Date` (default `new Date()`)
- **Indexes**:
  - `{ key: 1 }` (`unique: true`, name: `adapt_settings_pkey`)
- **Seed/Migrated Data**: 1 row (`key: "ai_enabled"`, `value: "true"`, `updated_at: 2026-10-10T13:19:21.359Z`)

#### Collection: `adapt_transaction_logs`
- **Columns**:
  - `id`: `string` (UUID v4, `NOT NULL`)
  - `source_system`: `string` (`maxLength: 100`, `NOT NULL`)
  - `destination_system`: `string` (`maxLength: 100`, `NOT NULL`)
  - `source_format`: `string` (`enum: ['HL7V2', 'FHIR_R4', 'CDA_R2']`, default `'HL7V2'`, `NOT NULL`)
  - `destination_format`: `string` (`enum: ['HL7V2', 'FHIR_R4', 'CDA_R2']`, default `'FHIR_R4'`, `NOT NULL`)
  - `raw_payload`: `object` (`NOT NULL`)
  - `transformed_payload`: `object | null`
  - `status`: `string` (`enum: ['PENDING', 'TRANSFORMING', 'SUCCESS', 'QUARANTINED']`, default `'PENDING'`, `NOT NULL`)
  - `error_message`: `string | null`
  - `transform_engine`: `string | null`
  - `user_id`: `string | null` (references `app_users.id`; `ON DELETE SET NULL` in app logic if user deleted)
  - `version_etag`: `number | null` (supports optimistic locking in `POST /api/ingest`)
  - `created_at`: `Date`
  - `updated_at`: `Date`
- **Indexes**:
  - `{ id: 1 }` (`unique: true`, name: `adapt_transaction_logs_pkey`)
  - `{ created_at: -1 }` (`idx_adapt_created`)
  - `{ destination_system: 1 }` (`idx_adapt_dest`)
  - `{ destination_format: 1 }` (`idx_adapt_dest_fmt`)
  - `{ source_system: 1 }` (`idx_adapt_source`)
  - `{ source_format: 1 }` (`idx_adapt_src_fmt`)
  - `{ status: 1 }` (`idx_adapt_status`)
  - `{ user_id: 1 }` (`idx_adapt_transaction_logs_user_id`)
- **Migrated Data**: 143 rows from `COPY public.adapt_transaction_logs`

#### Collection: `app_users`
- **Columns**:
  - `id`: `string` (UUID v4, `NOT NULL`)
  - `username`: `string` (`NOT NULL`)
  - `name`: `string` (`NOT NULL`)
  - `email`: `string` (`NOT NULL`)
  - `password_hash`: `string` (`NOT NULL`, bcrypt)
  - `created_at`: `Date`
- **Indexes**:
  - `{ id: 1 }` (`unique: true`, name: `app_users_pkey`)
  - `{ email: 1 }` (`unique: true`, name: `app_users_email_key`)
  - `{ username: 1 }` (`unique: true`, name: `app_users_username_key`)
- **Migrated Data**: 4 rows (`vince`, `admin`, `Maru`, `Rick`)

---

### Database 2: `ihomis` (Source: `System/database/portal_schema.sql`)

#### Collection: `ihomis_patients`
- **Columns**: `id` (UUID, required), `patient_name` (string <= 200 | null), `philhealth_no` (string <= 30 | null), `sex` (string <= 1 | null), `dob` (string | null), `diagnosis_code` (string <= 20 | null), `diagnosis_desc` (string | null), `priority` (string <= 20, default `'ROUTINE'`), `hl7v2_payload` (object, required), `raw_source_payload` (object | null), `consent_signed` (boolean, default `false`), `status` (`enum: ['SAVED', 'QUEUED', 'SENT', 'RECEIVED', 'REJECTED']`, default `'SAVED'`), `source` (`enum: ['LOCAL', 'RECEIVED']`, default `'LOCAL'`), `rejection_reason` (string | null), `created_at` (Date), `updated_at` (Date)
- **Indexes**: `{ id: 1 }` (unique), `{ status: 1 }` (`idx_ihomis_status`), `{ source: 1 }` (`idx_ihomis_source`), `{ philhealth_no: 1 }` (`idx_ihomis_philhealth`), `{ created_at: -1 }` (`idx_ihomis_created`)

#### Collection: `ihomis_incoming_requests`
- **Columns**: `id` (UUID, required), `requesting_system` (string <= 100, required), `request_id` (UUID | null), `philhealth_no` (string <= 30 | null), `patient_name` (string <= 200 | null), `request_reason` (string | null), `ipaas_transaction_id` (UUID | null), `status` (`enum: ['PENDING', 'COMPLETED', 'DENIED', 'FAILED']`, default `'PENDING'`), `error_message` (string | null), `created_at` (Date), `updated_at` (Date)
- **Indexes**: `{ id: 1 }` (unique), `{ status: 1 }` (`idx_ihomis_incoming_status`), `{ created_at: -1 }` (`idx_ihomis_incoming_created`)

---

### Database 3: `wah_hospital` (Source: `System/database/wah_schema.sql`)

#### Collection: `wah_patients`
- **Columns**: `id` (UUID, required), `patient_name` (string <= 200 | null), `philhealth_no` (string <= 30 | null), `gender` (string <= 10 | null), `birth_date` (string | null), `diagnosis_code` (string <= 20 | null), `diagnosis_display` (string | null), `fhir_bundle` (object, required), `raw_source_payload` (object | null), `consent_signed` (boolean, default `false`), `status` (`enum: ['SAVED', 'QUEUED', 'SENT', 'RECEIVED', 'REJECTED']`, default `'SAVED'`), `source` (`enum: ['LOCAL', 'RECEIVED']`, default `'LOCAL'`), `rejection_reason` (string | null), `created_at` (Date), `updated_at` (Date)
- **Indexes**: `{ id: 1 }` (unique), `{ status: 1 }` (`idx_wah_status`), `{ source: 1 }` (`idx_wah_source`), `{ created_at: -1 }` (`idx_wah_created`)

#### Collection: `wah_incoming_requests`
- **Columns**: `id` (UUID, required), `request_id` (UUID | null), `requesting_org` (string <= 200, required), `requesting_org_id` (string <= 100 | null), `destination_format` (string <= 20, default `'HL7V2'`), `philhealth_no` (string <= 30 | null), `patient_name` (string <= 200 | null), `ipaas_transaction_id` (UUID | null), `status` (string <= 20, default `'PENDING'`), `created_at` (Date), `updated_at` (Date)
- **Indexes**: `{ id: 1 }` (unique), `{ status: 1 }` (`idx_wah_inc_status`)

#### Collection: `wah_outbound_requests`
- **Columns**: `id` (UUID, required), `request_id` (UUID | null), `target_org` (string <= 200, required), `target_org_id` (string <= 100 | null), `destination_format` (string <= 20, default `'FHIR_R4'`), `philhealth_no` (string <= 30 | null), `patient_name` (string <= 200 | null), `request_reason` (string | null), `status` (string <= 20, default `'PENDING'`), `error_message` (string | null), `created_at` (Date), `updated_at` (Date)
- **Indexes**: `{ id: 1 }` (unique), `{ status: 1 }` (`idx_wah_out_status`)

---

## 3. Step-by-Step Execution Checklist

### Step 1: Dependencies & Shared MongoDB Connection Layer
- Uninstall `@supabase/supabase-js` and `@supabase/ssr`; install `mongodb` in `apps/adapt-ipaas`, `apps/ihomis`, and `apps/wah-hospital`.
- Remove `src/lib/supabase.ts` in all 3 apps and create `src/lib/mongodb.ts`:
  - Cache `MongoClient` promise on `globalThis` (Next.js HMR + standalone safe).
  - Read `MONGODB_URI` (throw clear config error if missing) and `MONGODB_DB_NAME` (defaulting per app: `adapt_ipaas`, `ihomis`, `wah_hospital`).
  - Export `getDb()`, `getCollection(name)`, `newId()` (`crypto.randomUUID()`), and update helpers that automatically inject `updated_at: new Date()` and strip `_id` (`projection: { _id: 0 }`).

### Step 2: MongoDB Initialization & Data Migration Scripts (`System/database/mongodb/`)
- Create `System/database/mongodb/init_mongodb.mjs`:
  - Connects to `MONGODB_URI`, creates all 8 collections across `adapt_ipaas`, `ihomis`, `wah_hospital`, applies `$jsonSchema` validators (`collMod` if collection already exists), and creates all indexes with exact names.
- Create `System/database/mongodb/migrate_from_backup.mjs`:
  - Reads `d:\WAH4PCE\db_cluster-05-11-2026@19-04-15.backup\db_cluster-05-11-2026@19-04-15.backup`.
  - Parses `COPY public.adapt_settings`, `COPY public.adapt_transaction_logs`, and `COPY public.app_users` lines (handles `\N` -> `null`, PG `\t`/`\n`/`\\` unescaping, `JSON.parse()` on `raw_payload` and `transformed_payload`, `new Date(...)` on timestamps).
  - Idempotently upserts (`updateOne` with `upsert: true`) all rows keyed by `key` or `id`.
  - Verifies and prints counts (`adapt_settings: 1`, `adapt_transaction_logs: 143`, `app_users: 4`).
- Create `System/database/mongodb/export_ihomis_wah_from_supabase.mjs`:
  - Optional utility that reads the `ihomis` and `wah-hospital` Supabase credentials and copies any live rows into MongoDB `ihomis` and `wah_hospital` databases.

### Step 3: Migrate `apps/adapt-ipaas` API Routes
- `src/app/api/ai-toggle/route.ts`: `GET` via `findOne({ key: 'ai_enabled' })`; `POST` via `updateOne` upsert setting `value` + `updated_at`.
- `src/app/api/auth/login/route.ts`: Keep `admin-test-001` prototype login; query `app_users` with `findOne({ $or: [{ email: trimmedIdentifier }, { username: trimmedIdentifier }] })`.
- `src/app/api/auth/register/route.ts`: Check duplicate via `findOne({ $or: [{ email }, { username }] })`; insert with `id: newId()`, `created_at: new Date()`; handle Mongo duplicate error `11000` -> `409`.
- `src/app/api/ingest/route.ts`: Migrate `isAIEnabled()`, quarantine insert, `PENDING` insert, `ipaas_transaction_id` reuse with `version_etag` optimistic locking (`findOneAndUpdate` checking `{ id: ipaas_transaction_id, version_etag: body.version_etag }` when provided, incrementing `version_etag`), `TRANSFORMING`, `QUARANTINED`, and `SUCCESS` updates.
- `src/app/api/metrics/route.ts`: Use `$facet` aggregation (or parallel `countDocuments`) on `adapt_transaction_logs` returning the exact same `metrics` JSON structure.
- `src/app/api/transactions/route.ts`: `find(filter, { projection: { _id: 0 } }).sort({ created_at: -1 }).skip(offset).limit(limit)` + `countDocuments(filter)`.
- `src/app/api/request/route.ts` & `src/app/api/decline/route.ts`: Migrate inserts/updates on `adapt_transaction_logs`.

### Step 4: Migrate `apps/ihomis` (API Routes + Client Fix)
- **Critical Fix**: `src/app/(portal)/page.tsx` is a `'use client'` component calling `supabase.from('ihomis_patients').select('status')` directly. Replace with `fetch('/api/patients')` and compute stats from the API response.
- Migrate `src/app/api/patients/route.ts` (`GET`, `POST`, `PUT`, `DELETE`).
- Migrate `src/app/api/incoming-requests/route.ts` (`GET`, `POST`, `PUT`).
- Migrate `src/app/api/webhook/route.ts` (`POST`).

### Step 5: Migrate `apps/wah-hospital`
- Update `src/app/page.tsx` UI card text from `"Supabase"` to `"MongoDB"`.
- Migrate `src/app/api/patients/route.ts` (`GET`, `POST`, `PUT`, `DELETE`).
- Migrate `src/app/api/patients/search/route.ts` (`GET` — convert `.ilike` to regex-escaped `{ patient_name: { $regex: escapeRegex(name), $options: 'i' } }`).
- Migrate `src/app/api/outbound-requests/route.ts` (`GET`, `POST`).
- Migrate `src/app/api/requests/route.ts` (`GET`, `POST`, `PUT`).
- Migrate `src/app/api/webhook/route.ts` (`POST`).

### Step 6: Environment, Docker Compose & Deployment Updates
- Update `System/.env.example` and `System/apps/adapt-ipaas/.env.production.example` to use `MONGODB_URI` and `MONGODB_DB_NAME` instead of Supabase env vars.
- Update `System/docker-compose.yml`:
  - Add `mongo` service (`image: mongo:7`, volume `mongo_data:/data/db`, port `127.0.0.1:27017:27017`, `mongosh` healthcheck, `restart: unless-stopped`).
  - Add `MONGODB_URI=mongodb://mongo:27017` and `MONGODB_DB_NAME=adapt_ipaas` defaults to `adapt-ipaas`, and `depends_on: mongo: condition: service_healthy`.
- Update `System/scripts/deploy-proxmox.ps1` and `System/scripts/deploy-vm.sh` to reference `MONGODB_URI` instead of Supabase keys.

### Step 7: Verification
1. Start MongoDB (`docker compose up -d mongo` or local MongoDB), run `init_mongodb.mjs`, then run `migrate_from_backup.mjs` and verify exact counts (`1`, `143`, `4`).
2. Run `npm run build` and `npm run lint` across `System/` to verify zero TypeScript/Next.js/ESLint errors and zero remaining `@supabase` imports.
3. Run smoke tests against `adapt-ipaas`, `ihomis`, and `wah-hospital` API endpoints (auth login with migrated user, AI toggle, ingest, metrics, transactions, patient CRUD, search).
