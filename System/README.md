<div align="center">
  <h1>🏥 ADAPT LHIE — Local Health Information Exchange</h1>
  <p>
    <strong>AI-Powered Bi-Directional Interoperability Platform for Philippine Hospitals</strong>
  </p>
  <p>
    <em>Bridging legacy iHOMIS (HL7 v2) and modern WAH (FHIR R4) systems through an intelligent integration middleware</em>
  </p>

  <p>
    <a href="#about">About</a> •
    <a href="#architecture">Architecture</a> •
    <a href="#features">Features</a> •
    <a href="#tech-stack">Tech Stack</a> •
    <a href="#getting-started">Getting Started</a> •
    <a href="#data-formats">Data Formats</a> •
    <a href="#references">References</a>
  </p>

  <p>
    <img src="https://img.shields.io/badge/-Next.js_16-000000?style=for-the-badge&logo=next.js&logoColor=white" alt="Next.js">
    <img src="https://img.shields.io/badge/-TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript">
    <img src="https://img.shields.io/badge/-MongoDB-47A248?style=for-the-badge&logo=mongodb&logoColor=white" alt="MongoDB">
    <img src="https://img.shields.io/badge/-Gemma 4 9B_AI-8E75B2?style=for-the-badge&logo=google&logoColor=white" alt="Gemma 4 9B">
    <img src="https://img.shields.io/badge/-HL7_FHIR_R4-DC382D?style=for-the-badge&logo=data:image/svg+xml;base64,&logoColor=white" alt="FHIR R4">
    <img src="https://img.shields.io/badge/-Turborepo-EF4444?style=for-the-badge&logo=turborepo&logoColor=white" alt="Turborepo">
  </p>
</div>

<br />

## 📖 About <a name="about"></a>

**ADAPT LHIE** (Advanced Data Architecture for Philippine Transformation — Local Health Information Exchange) is a prototype interoperability platform that solves a critical problem in Philippine public healthcare: **the inability of legacy hospital systems to communicate with modern clinical systems**.

The Philippines Department of Health (DOH) mandates the use of **iHOMIS** (Integrated Hospital Operations & Management Information System) — a system built on the legacy **HL7 v2** pipe-delimited format from the 1990s. Meanwhile, modern hospital systems like **WAH** (Wireless Access for Health) operate on the international **HL7 FHIR R4** standard.

This platform provides an **AI-powered integration middleware (iPaaS)** that:
- Transforms HL7 v2 messages into FHIR R4 Bundles (and vice versa) using **Gemma 4 9B**
- Validates transformed payloads against **PH Core FHIR profiles**
- Provides **real-time data comparison visualizers** for clinical auditability
- Supports full **CRUD lifecycle management** for patient records on both systems

> **Note:** This is a capstone/thesis prototype demonstrating interoperability concepts. It is not intended for production clinical use without proper security hardening and compliance certification.

---

## 🏗️ Architecture <a name="architecture"></a>

The system follows a **3-node hub-and-spoke architecture** with the iPaaS acting as the central transformation and routing engine.

```
┌─────────────────┐          ┌─────────────────────┐          ┌─────────────────┐
│                 │          │                     │          │                 │
│   iHOMIS (DOH)  │──HL7v2──▶│    ADAPT iPaaS      │──FHIR──▶│  WAH Hospital   │
│   Port :3001    │          │    Port :3000        │          │   Port :3002    │
│                 │◀─iHOMIS──│                     │◀─FHIR───│                 │
│  MongoDB: ihomis│  JSON    │  Gemma 4 9B Engine   │  R4     │ MongoDB:wah_hosp│
│                 │          │  + FHIR Validator    │          │                 │
└─────────────────┘          │  + Transaction Logs  │          └─────────────────┘
                             │                     │
                             │ MongoDB: adapt_ipaas│
                             └─────────────────────┘
```

### Data Flow

**iHOMIS → WAH (HL7 v2 → FHIR R4):**
1. Clinician saves patient record in iHOMIS (flat JSON with vitals, demographics, diagnosis)
2. iHOMIS converts the record to a pipe-delimited **HL7 v2 message** (MSH, PID, PV1, OBX, DG1, RF1 segments)
3. HL7 v2 message + original JSON are sent to **iPaaS `/api/ingest`**
4. iPaaS uses **Gemma 4 9B** to transform HL7 v2 → **FHIR R4 Transaction Bundle** (Patient, Encounter, Observation, Condition resources)
5. iPaaS validates the bundle, logs the transaction, and forwards to **WAH webhook**
6. WAH stores both the transformed FHIR bundle and the original source for comparison

**WAH → iHOMIS (FHIR R4 → iHOMIS JSON):**
1. Clinician saves a FHIR R4 Bundle in WAH
2. WAH sends the bundle + original JSON to **iPaaS `/api/ingest`**
3. iPaaS uses **Gemma 4 9B** to flatten the FHIR Bundle into **iHOMIS-compatible JSON** (demographics, vitals, diagnosis fields)
4. iPaaS validates, logs, and forwards to **iHOMIS webhook**
5. iHOMIS stores the transformed record with the original FHIR source for comparison

---

## ✨ Features <a name="features"></a>

### 🔄 Bi-Directional Data Transformation
- **HL7 v2 → FHIR R4**: Converts pipe-delimited legacy messages into structured FHIR Transaction Bundles
- **FHIR R4 → iHOMIS JSON**: Flattens rich FHIR resources back into iHOMIS-compatible flat records
- **AI-Powered**: Uses Google Gemma 4 9B for intelligent semantic mapping (not rigid field-by-field rules)
- **Model Fallback Chain**: Automatically cycles through 5+ Gemma 4 9B models if one hits rate limits (429/503)

### 📊 Data Comparison Visualizer
Each inbox provides a **4-mode visualizer** for auditing transformation accuracy:

| Mode | Description |
|------|-------------|
| **Field Summary** | Table showing all fields with ● Present / ● Missing indicators + counts |
| **Transformed JSON** | The AI-transformed output (FHIR R4 or iHOMIS JSON) |
| **Original Source** | The clean source data as it was stored before transformation |
| **Compare** | Side-by-side: Original (left) vs Transformed (right) |

### 📋 Full CRUD Record Management
- **Create**: Auto-fill with realistic Filipino patient sample data for rapid testing
- **Read**: Records dashboard with search, status badges, and JSON viewers
- **Update**: Edit records inline before sending
- **Delete**: All delete actions require explicit confirmation via modal dialog

### 📥 Inbox Workflow
- **Receive**: Incoming records appear in the Inbox with source labels
- **Review**: Expand to view field summary, compare transformations
- **Accept**: Move to Records for further editing or forwarding
- **Delete**: Remove unwanted records with confirmation

### 🔒 iPaaS Transaction Management
- **Transaction Logging**: Every transformation is logged with UUID, timestamps, status
- **Validation Engine**: FHIR bundles are validated for required resource types and structure
- **Metrics Dashboard**: Track total transactions, success rates, and throughput
- **Quarantine**: Failed transformations are quarantined for manual review

---

## 🛠️ Tech Stack <a name="tech-stack"></a>

The system is built as a **Turborepo monorepo** with three independent Next.js applications sharing a common package.

| Component | Technology | Description |
|-----------|------------|-------------|
| **Monorepo** | ![Turborepo](https://img.shields.io/badge/-Turborepo-EF4444?logo=turborepo&logoColor=white) | Workspace orchestration for parallel development and builds |
| **Framework** | ![Next.js](https://img.shields.io/badge/-Next.js_16-000000?logo=next.js&logoColor=white) | React framework with App Router, API Routes, and Turbopack |
| **Language** | ![TypeScript](https://img.shields.io/badge/-TypeScript-3178C6?logo=typescript&logoColor=white) | Type-safe development across all services |
| **Database** | ![MongoDB](https://img.shields.io/badge/-MongoDB-47A248?logo=mongodb&logoColor=white) ![Docker](https://img.shields.io/badge/-Docker-2496ED?logo=docker&logoColor=white) | MongoDB Atlas (shared team cluster) or self-hosted `mongo:7` Docker container with 3 isolated databases (one per system); payloads stored as native documents |
| **AI Engine** | ![Google](https://img.shields.io/badge/-Gemma 4 9B_AI-8E75B2?logo=google&logoColor=white) | Data transformation via `@google/generative-ai` SDK with structured JSON output |
| **Styling** | ![CSS3](https://img.shields.io/badge/-CSS3-1572B6?logo=css3&logoColor=white) | Custom design system per app (light mode, hospital-standard typography) |
| **Shared** | ![npm](https://img.shields.io/badge/-Internal_Package-CB3837?logo=npm&logoColor=white) | `@adapt/shared` — TypeScript types, constants, and FHIR system URIs |

### Monorepo Structure

```
adapt-lhie-prototype/
├── apps/
│   ├── adapt-ipaas/          # iPaaS — Transformation & routing engine (:3000)
│   │   ├── src/app/api/
│   │   │   ├── ingest/       # POST — Receive, transform, forward
│   │   │   ├── transactions/ # GET  — Transaction log viewer
│   │   │   └── metrics/      # GET  — Dashboard metrics
│   │   └── src/lib/
│   │       ├── Gemma 4 9B.ts     # AI transformation with model fallback
│   │       ├── validator.ts  # FHIR R4 bundle validator
│   │       └── mongodb.ts    # MongoDB client + helpers (cached connection)
│   │
│   ├── ihomis/               # iHOMIS — DOH legacy system simulator (:3001)
│   │   ├── src/app/
│   │   │   ├── save/         # Create patient records (auto-fill)
│   │   │   ├── records/      # View, send, delete records
│   │   │   └── inbox/        # Receive FHIR→iHOMIS conversions
│   │   └── src/app/api/
│   │       ├── patients/     # CRUD API (GET/POST/PUT/DELETE)
│   │       ├── send/         # HL7 v2 builder + iPaaS dispatch
│   │       └── webhook/      # Receive transformed data from iPaaS
│   │
│   └── wah-hospital/         # WAH — Modern FHIR R4 system (:3002)
│       ├── src/app/
│       │   ├── save/         # Create FHIR bundles (auto-fill)
│       │   ├── records/      # View, send, delete records
│       │   └── inbox/        # Receive HL7v2→FHIR conversions
│       └── src/app/api/
│           ├── patients/     # CRUD API (GET/POST/PUT/DELETE)
│           ├── send/         # FHIR bundle dispatch to iPaaS
│           └── webhook/      # Receive transformed data from iPaaS
│
├── database/
│   ├── mongodb/              # MongoDB setup scripts (see Getting Started)
│   │   ├── schema.mjs                          # Collections, validators, indexes
│   │   ├── init_mongodb.mjs                    # Create DBs/collections/indexes
│   │   ├── migrate_from_backup.mjs             # Import the Supabase pg_dump backup
│   │   └── export_ihomis_wah_from_supabase.mjs # Optional: copy live Supabase rows
│   └── *.sql                 # Legacy PostgreSQL/Supabase schemas (reference only)
│
├── packages/
│   └── shared/               # @adapt/shared — Types, constants, FHIR URIs
│       └── src/
│           ├── types/        # TypeScript interfaces (FHIR, iHOMIS, iPaaS)
│           └── constants.ts  # System names, status codes, endpoints
│
├── turbo.json                # Turborepo pipeline config
├── package.json              # Root workspace config
└── .env.example              # Environment variable template
```

---

## 🚀 Getting Started <a name="getting-started"></a>

### Prerequisites

| Requirement | Version / notes | Needed for |
|---|---|---|
| **Node.js** | 20.9 or newer (LTS recommended) — Next.js 16 will not run on older versions | All apps |
| **npm** | 10+ (ships with Node 20+) | Installing dependencies |
| **Docker Desktop** | *Optional* — Only needed if you want a local/offline MongoDB container instead of the shared **MongoDB Atlas** cluster (or if school Wi-Fi blocks port `27017`). On Windows it needs **WSL 2** | Local/offline MongoDB |
| **Git** | Any recent version | Cloning |
| **Go** | 1.22+ — *optional* | The deterministic mapper used when AI is turned off. Without it, the iPaaS falls back to a built-in TypeScript mapper and `npm run dev` prints a harmless `go-mapper` error |
| **Gemini / Groq API keys** | Free keys from [aistudio.google.com](https://aistudio.google.com/apikey) and [console.groq.com](https://console.groq.com) — *optional* | AI transformation mode. Without keys, turn AI off in the dashboard (or the app falls back to the algorithm) |

**Windows + Docker Desktop setup (first time only)**
1. Install Docker Desktop and choose **All-users installation** with the **WSL 2** backend (this needs your Windows admin password).
2. If Docker says WSL is missing, open PowerShell **as administrator** and run `wsl --install --no-distribution`, then restart your PC.
3. Make sure virtualization is enabled (Task Manager → Performance → CPU → *Virtualization: Enabled*). If it is disabled, turn on Intel VT-x / AMD-V in the BIOS.
4. Start Docker Desktop and wait for **"Engine running"** before continuing. Check with `docker info`.

**Ports used:** `3000` (iPaaS), `3001` (iHOMIS), `3002` (WAH), `27017` (MongoDB, bound to localhost only). Make sure nothing else is using them.

### 1. Clone the Repository & Pull Latest Branch

```bash
git clone https://github.com/APC-SoCIT/APC-2026-2027-T1-IT241-Grp3-WAH4PCE-An-AI-Driven-Interoperability-Bridge-for-iHOMIS.git
cd APC-2026-2027-T1-IT241-Grp3-WAH4PCE-An-AI-Driven-Interoperability-Bridge-for-iHOMIS/System
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Choose Your MongoDB Backend

All three apps connect to MongoDB using three isolated databases:

| Database | App | Collections |
|----------|-----|-------------|
| `adapt_ipaas` | iPaaS | `adapt_settings`, `adapt_transaction_logs`, `app_users` |
| `ihomis` | iHOMIS | `ihomis_patients`, `ihomis_incoming_requests` |
| `wah_hospital` | WAH | `wah_patients`, `wah_incoming_requests`, `wah_outbound_requests` |

#### Option A — Shared MongoDB Atlas Cluster *(Recommended for Team Development — No Docker Needed)*
Our team's MongoDB Atlas cluster is **already initialized and migrated** (all 3 databases, 8 collections, `$jsonSchema` validators, 28 indexes, and the migrated iPaaS settings/transactions/users).
1. Ask a teammate in the group chat for the shared `MONGODB_URI` (`mongodb+srv://...`) and AI API keys.
2. Skip straight to **Step 4** and paste that `MONGODB_URI` into your three `.env.local` files.
3. *(Optional)* Install **MongoDB Compass** and paste the same `MONGODB_URI` to browse collections visually.

#### Option B — Local / Offline MongoDB via Docker *(Fallback if School Wi-Fi Blocks Port `27017`)*
If you want your own local database or are on a network that blocks Atlas:
```bash
# Start MongoDB (port 27017, data kept in the `mongo_data` Docker volume)
docker compose up -d mongo

# Create databases, collections, validators and indexes (safe to re-run)
node database/mongodb/init_mongodb.mjs

# Optional: import the iPaaS data (settings, transaction logs, users) from the team's Supabase pg_dump backup.
# Ask a teammate for the backup file; skip this step if you just want an empty database.
node database/mongodb/migrate_from_backup.mjs "<path-to-backup-file>"
```

> **Note:** Records keep their UUID `id` field (MongoDB's internal `_id` is never exposed). Collection rules (required fields, enums, max lengths) are enforced by `$jsonSchema` validators defined in `database/mongodb/schema.mjs`.

### 4. Configure Environment Variables

`.env.local` files are **not committed** (they contain secrets), so every team member creates their own. Create one file in each app directory (use the shared Atlas `mongodb+srv://...` URI for Option A, or `mongodb://127.0.0.1:27017` for Option B):

**`apps/adapt-ipaas/.env.local`**
```env
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
MONGODB_DB_NAME=adapt_ipaas
JWT_SECRET=replace-with-a-long-random-secret

# Optional — AI transformation (leave out to use the algorithmic fallback)
GEMINI_API_KEY=your-gemini-api-key
GEMINI_MODEL=gemini-3.1-flash-lite
GROQ_API_KEY=your-groq-api-key

# Optional — only needed if your apps are not on the default local ports
IHOMIS_WEBHOOK_URL=http://localhost:3001/api/webhook
WAH_WEBHOOK_URL=http://localhost:3002/api/webhook
```

**`apps/ihomis/.env.local`**
```env
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
MONGODB_DB_NAME=ihomis
NEXT_PUBLIC_IPAAS_API_URL=http://localhost:3000/api
```

**`apps/wah-hospital/.env.local`**
```env
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
MONGODB_DB_NAME=wah_hospital
NEXT_PUBLIC_IPAAS_API_URL=http://localhost:3000/api
```

> `.env.example` in this folder lists every variable. **Never commit `.env.local` or paste real passwords into tracked files.**

### 5. Run All Services

```bash
# All three at once via Turborepo
npm run dev

# Or individually
npm run dev:ipaas    # Port 3000
npm run dev:ihomis   # Port 3001
npm run dev:wah      # Port 3002
```

### 6. Test the Flow

1. Open **iHOMIS** at `http://localhost:3001/save`
2. Click **Auto-fill** → **Save Record**
3. Go to **Records** → Click **Send to WAH**
4. Open **WAH** at `http://localhost:3002/inbox`
5. View the received record → Click **View data comparison**
6. Use the **Field Summary** / **Compare** tabs to verify the transformation

### 7. Verify the MongoDB Backend

```bash
docker compose ps mongo                       # STATUS should say "healthy"
curl http://localhost:3000/api/metrics        # iPaaS reachable; shows 143 records if you imported the backup
curl http://localhost:3001/api/patients       # {"success":true,"data":[]} on a fresh database
curl http://localhost:3002/api/patients       # same for WAH
```

Any record you create in the UI is stored in MongoDB. You can inspect it with `docker compose exec mongo mongosh ihomis --eval "db.ihomis_patients.find().pretty()"`.

**Log in to the iPaaS dashboard** (`http://localhost:3000`): if you imported the backup, use an imported account; otherwise click **Register** and create one. The built-in demo admin `admin-test-001` / `admin` also works.

### Troubleshooting

| Symptom | Fix |
|---|---|
| `MONGODB_URI is not configured` | The app's `.env.local` is missing or in the wrong folder. Restart `npm run dev` after creating it |
| `MongoServerSelectionError` / `querySrv ETIMEOUT` | For **Atlas**: verify `0.0.0.0/0` is allowed in Atlas **Network Access**, check your password in `MONGODB_URI`, or switch to Option B if school Wi-Fi blocks port `27017`. For **Docker**: start Docker Desktop, then run `docker compose up -d mongo` |
| `Docker Desktop is unable to start` | WSL 2 or virtualization is off — see *Windows + Docker Desktop setup* above |
| `EADDRINUSE: address already in use :::3001` | Another copy of the app is running. Close the old terminal or stop the process using that port |
| `npm run dev` prints `'go' is not recognized` | Go is optional. The iPaaS still works using the TypeScript fallback mapper |
| `Document failed validation` (HTTP 500) | The data breaks a collection rule (for example `sex` is limited to 1 character, status values are enums). Rules live in `database/mongodb/schema.mjs` |
| Start from a clean database | `docker compose down -v` (deletes the `mongo_data` volume), then repeat step 3 |

### Production / Proxmox deployment

See [DEPLOY_PROXMOX.md](docs/guides/DEPLOY_PROXMOX.md). `docker compose up -d --build` also starts the `mongo` service for you; copy `apps/adapt-ipaas/.env.production.example` to `.env.production` first.

---

## 📋 Data Formats <a name="data-formats"></a>

### HL7 v2 (iHOMIS)

The legacy format used by DOH systems. Messages are pipe-delimited (`|`) with caret (`^`) sub-field separators:

```
MSH|^~\&|iHOMIS|DOH-001|ADAPT_IPAAS|ADAPT|20260515||ADT^A01|MSG123|P|2.5
PID|1||0102-0304-0506^^^PhilHealth^SB||Dela Cruz^Juan^Santos^^^||19900515|M|||123 Rizal St^^Makati^Metro Manila^^PH
PV1|1|O|DOH-001||||||Dr. Maria Santos^PRC-12345||||||||||||||||||||||ROUTINE
OBX|1|NM|8480-6^Systolic Blood Pressure^LN||120|mmHg|||||F
OBX|2|NM|8462-4^Diastolic Blood Pressure^LN||80|mmHg|||||F
DG1|1||J18.9^Pneumonia, unspecified organism^I10|||admitting
RF1|ROUTINE|Specialist consult||DOH General Hospital
```

**Segment Reference:**
| Segment | Purpose | Key Fields |
|---------|---------|------------|
| `MSH` | Message Header | Sending facility, timestamp, message type |
| `PID` | Patient Identification | Name, DOB, sex, address, PhilHealth ID |
| `PV1` | Patient Visit | Physician, facility, visit class, priority |
| `OBX` | Observation (Vitals) | LOINC code, value, unit of measure |
| `DG1` | Diagnosis | ICD-10 code, description, type |
| `RF1` | Referral | Priority, reason, destination facility |

### FHIR R4 (WAH)

The modern international standard. Data is structured as a **Transaction Bundle** containing typed resources:

```json
{
  "resourceType": "Bundle",
  "type": "transaction",
  "entry": [
    {
      "resource": {
        "resourceType": "Patient",
        "meta": { "profile": ["http://fhir.ph/StructureDefinition/ph-core-patient"] },
        "identifier": [{ "system": "https://www.philhealth.gov.ph/memberid", "value": "0102-0304-0506" }],
        "name": [{ "family": "Dela Cruz", "given": ["Juan", "Santos"] }],
        "gender": "male",
        "birthDate": "1990-05-15"
      }
    },
    {
      "resource": {
        "resourceType": "Observation",
        "code": { "coding": [{ "system": "http://loinc.org", "code": "8480-6", "display": "Systolic Blood Pressure" }] },
        "valueQuantity": { "value": 120, "unit": "mmHg" }
      }
    }
  ]
}
```

### AI Transformation (Gemma 4 9B)

The iPaaS uses **Google Gemma 4 9B** with structured JSON output (`responseMimeType: 'application/json'`) and low temperature (`0.1`) for deterministic results. The AI is prompted with:

- **Field mapping instructions** (e.g., `PID.5 → Patient.name.family`)
- **Code system URIs** (LOINC, ICD-10, PhilHealth)
- **PH Core profile requirements** (meta profiles, identifier systems)
- **Output schema constraints** (exact JSON structure expected)

**Model Fallback Chain:** If the primary model hits rate limits (429) or is unavailable (503), the system automatically cycles through:
1. `gemma-4-9b` (500 RPD — primary)
2. `gemma-4-9b` (20 RPD)
3. `gemma-4-9b` (20 RPD)
4. `gemma-4-9b` (20 RPD)
5. `gemma-4-9b` (fallback)

---

## 🗄️ Database Schema <a name="database-schema"></a>

Each system uses a **Metadata + JSONB Payload** pattern for flexible data storage:

### iHOMIS — `ihomis_patients`
| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `patient_name` | TEXT | Denormalized display name |
| `philhealth_no` | TEXT | PhilHealth member ID |
| `hl7v2_payload` | JSONB | Full patient data (demographics, vitals, diagnosis) |
| `raw_source_payload` | JSONB | Original source data from sender (for comparison) |
| `status` | TEXT | `SAVED` / `SENT` / `RECEIVED` |
| `source` | TEXT | `LOCAL` / `RECEIVED` |

### WAH — `wah_patients`
| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `patient_name` | TEXT | Denormalized display name |
| `fhir_bundle` | JSONB | Full FHIR R4 Transaction Bundle |
| `raw_source_payload` | JSONB | Original source data from sender (for comparison) |
| `status` | TEXT | `SAVED` / `SENT` / `RECEIVED` |
| `source` | TEXT | `LOCAL` / `RECEIVED` |

### iPaaS — `adapt_transaction_logs`
| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Transaction ID |
| `source_system` | TEXT | `iHOMIS` or `WAH` |
| `destination_system` | TEXT | `WAH` or `iHOMIS` |
| `raw_payload` | JSONB | Original incoming data |
| `transformed_payload` | JSONB | AI-transformed output |
| `status` | TEXT | `PENDING` / `TRANSFORMING` / `SUCCESS` / `QUARANTINED` |
| `validation_errors` | JSONB | Any FHIR validation issues |

---

## 📚 References & Standards <a name="references"></a>

### Healthcare Standards
| Standard | Version | Usage | Documentation |
|----------|---------|-------|---------------|
| **HL7 v2** | 2.5 | Legacy message format (iHOMIS) | [hl7.org/implement/standards/product_brief.cfm?product_id=185](https://www.hl7.org/implement/standards/product_brief.cfm?product_id=185) |
| **HL7 FHIR** | R4 (4.0.1) | Modern interop standard (WAH) | [hl7.org/fhir/R4](https://hl7.org/fhir/R4/) |
| **PH Core IG** | Draft | Philippine FHIR Implementation Guide | [fhir.ph](https://fhir.ph/) |
| **LOINC** | 2.77 | Observation/vital sign codes | [loinc.org](https://loinc.org/) |
| **ICD-10** | 2024 | Diagnosis classification codes | [icd.who.int/browse10](https://icd.who.int/browse10/2019/en) |
| **PhilHealth** | — | Philippine Health Insurance Corp IDs | [philhealth.gov.ph](https://www.philhealth.gov.ph/) |

### Technologies
| Technology | Documentation |
|------------|---------------|
| **Next.js 16** | [nextjs.org/docs](https://nextjs.org/docs) |
| **Turborepo** | [turbo.build/repo/docs](https://turbo.build/repo/docs) |
| **MongoDB** | [mongodb.com/docs](https://www.mongodb.com/docs/) |
| **Google Gemma 4 9B API** | [ai.google.dev/docs](https://ai.google.dev/docs) |
| **@google/generative-ai** | [npmjs.com/package/@google/generative-ai](https://www.npmjs.com/package/@google/generative-ai) |

### Philippine Health IT Context
| Resource | Description |
|----------|-------------|
| **iHOMIS** | DOH's Integrated Hospital Operations & Management Information System — mandated for government hospitals |
| **UHC Act (RA 11223)** | Universal Health Care Act requiring health information exchange infrastructure |
| **DICT eHealth Standards** | Philippine standards for electronic health records and interoperability |

### Key FHIR System URIs Used
```typescript
PHILHEALTH:             "https://www.philhealth.gov.ph/memberid"
ICD10:                  "http://hl7.org/fhir/sid/icd-10"
LOINC:                  "http://loinc.org"
ENCOUNTER_CLASS:        "http://terminology.hl7.org/CodeSystem/v3-ActCode"
CONDITION_CLINICAL:     "http://terminology.hl7.org/CodeSystem/condition-clinical"
OBSERVATION_CATEGORY:   "http://terminology.hl7.org/CodeSystem/observation-category"
PH_CORE_PATIENT:        "http://fhir.ph/StructureDefinition/ph-core-patient"
```

---

## ❓ Defense Q&A — System Flow Diagrams <a name="defense-qa"></a>

The following flowcharts answer the key questions about how ADAPT works. Each one uses standard notation: **rectangles** = steps, **diamonds** = yes/no decisions, **ovals** = start/end.

---

### Q1 — "Does automation mean humans are removed? How do you prevent bad data from spreading?"

> **Short answer:** No — the system automates the *format conversion*, not the clinical decisions. A doctor still enters the data and another doctor at the other end still reviews and approves it. Bad data gets caught by a validator and blocked before it can spread.

```mermaid
flowchart TD
    A([🟢 START]) --> B["👨‍⚕️ Doctor enters patient data\nin the DOH system"]
    B --> C["📋 System packages data\ninto a standard message format"]
    C --> D["📤 Message sent to\nthe middleware iPaaS"]
    D --> E[/"🤖 AI converts the message\nfrom DOH format → WAH format"/]
    E --> F{"🛡️ Is the converted\ndata valid?"}
    F -- "❌ No" --> G["🚫 BLOCKED\nBad data is quarantined\nAdmin is notified"]
    F -- "✅ Yes" --> H[("📝 Transaction logged\nwith full audit trail")]
    H --> I["📨 Converted data sent\nto WAH Hospital"]
    I --> J[("💾 WAH stores the\nreceived record")]
    J --> K["👩‍⚕️ WAH Doctor reviews\nthe record in their Inbox"]
    K --> L{"Does the WAH Doctor\naccept the record?"}
    L -- "❌ Reject" --> M["🗑️ Record discarded"]
    L -- "✅ Accept" --> N["✅ Record is now active\nin WAH — care continues"]
    N --> O([🔴 END])

    style G fill:#2d1010,stroke:#f85149,color:#f85149
    style M fill:#2d1010,stroke:#f85149,color:#f85149
    style N fill:#0d2818,stroke:#3fb950,color:#3fb950
    style H fill:#0c1a2e,stroke:#79c0ff,color:#79c0ff
    style J fill:#0c1a2e,stroke:#79c0ff,color:#79c0ff
    style E fill:#130d1f,stroke:#bc8cff,color:#e6edf3
```

**How we prevent bad data from spreading:**
| Safeguard | What it does |
|-----------|-------------|
| **AI is strictly controlled** | The AI only converts formats — it cannot make up data or change medical facts |
| **Validator blocks bad output** | If the converted data is incomplete or malformed, it gets quarantined — never sent |
| **Original data is always kept** | The raw original is saved alongside every conversion so it can always be checked |
| **Doctor enters the data (Gate #1)** | The system doesn't generate clinical info — a real doctor types it in |
| **Another doctor reviews it (Gate #2)** | The receiving doctor must manually Accept before it enters their system |
| **Full audit trail** | Every conversion is logged — who sent it, when, what went in, what came out |

---

### Q2 — "How do you manage patient consent? Does the patient sign a waiver every time?"

> **Short answer:** No per-transfer waivers — that would block emergency care. No assumed/implied consent — that's a legal risk. Instead, the patient **consents once when they agree to a referral**, and that referral event becomes the documented proof of consent.

```mermaid
flowchart TD
    A([🟢 START\nPatient visits DOH hospital]) --> B["📝 Patient registers\nwith PhilHealth ID"]
    B --> C{"Has the patient\nalready given consent?"}
    C -- "❌ No" --> D["📋 Patient signs a\none-time consent form\ncovering referrals within the network"]
    D --> E[("✅ Consent recorded\nin patient file")]
    C -- "✅ Yes" --> E
    E --> F["👨‍⚕️ Doctor creates a referral\nto send patient to WAH"]
    F --> G{"Is consent on file\nAND is WAH an\nauthorized facility?"}
    G -- "❌ No" --> H["🚫 Transfer BLOCKED\nDoctor is notified"]
    G -- "✅ Yes" --> I[/"🤖 System converts and\nsends the data to WAH"/]
    I --> J[("📝 Transfer logged\nwith referral ID as\nconsent evidence")]
    J --> K["👩‍⚕️ WAH Doctor reviews\nthe incoming record"]
    K --> L["✅ Transfer is complete\nand legally traceable"]
    L --> M([🔴 END])

    style H fill:#2d1010,stroke:#f85149,color:#f85149
    style L fill:#0d2818,stroke:#3fb950,color:#3fb950
    style J fill:#0c1a2e,stroke:#79c0ff,color:#79c0ff
    style E fill:#0c1a2e,stroke:#79c0ff,color:#79c0ff
    style I fill:#130d1f,stroke:#bc8cff,color:#e6edf3
```

**Consent models compared:**
| Model | Problem | Our approach |
|-------|---------|-------------|
| Sign a waiver every time | Too slow — blocks emergency referrals | ❌ Not used |
| Implied consent (assume yes) | Legal risk under Data Privacy Act | ❌ Not used |
| **Referral-based consent** | Patient agrees to the referral = agrees to data following them | ✅ What we use |
| One-time registration consent | Broad coverage for the network | ✅ Used as base layer |

---

### Q3 — "Where does the data live? Centralized = hackable. Decentralized = uneven security."

> **Short answer:** Neither fully centralized nor fully decentralized. Each hospital keeps its own database. The middleware in the middle (iPaaS) **only stores activity logs — not patient records**. It is a router, not a storage vault. So hacking the middle doesn't expose patient data.

```mermaid
flowchart TD
    A([🟢 WHERE DOES DATA LIVE?]) --> B["3 separate databases\neach independently secured"]
    B --> C[("🏛️ DOH Database\nOwned by DOH\nStores DOH patient records")]
    B --> D[("🔀 iPaaS Database\nMiddleware logs only\nNO patient records stored")]
    B --> E[("🏥 WAH Database\nOwned by WAH\nStores WAH patient records")]

    C & D & E --> F["Each database has its own\npasswords, keys, and access rules"]

    F --> G{"What if the middleware\nis hacked?"}
    G -- "Patient data?" --> H["✅ Safe — the middleware\ndoes not store patient records"]
    G -- "What's exposed?" --> I["⚠️ Only activity logs\nno medical information"]

    F --> J{"What if one hospital\nis hacked?"}
    J -- "Other hospital?" --> K["✅ Unaffected\ncompletely separate database"]

    F --> L["For real clinical use\nsecurity upgrades are needed"]
    L --> M{"Security upgrades\ndone?"}
    M -- "❌ Not yet" --> N["🚫 Prototype only\nDo not use real patient data"]
    M -- "✅ Yes" --> O["Access controls\nEncrypted connections\nAuthenticated transfers"]
    O --> P["✅ Ready for clinical use"]
    P --> Q([🔴 END])

    style N fill:#2d1010,stroke:#f85149,color:#f85149
    style P fill:#0d2818,stroke:#3fb950,color:#3fb950
    style C fill:#0c1a2e,stroke:#79c0ff,color:#79c0ff
    style D fill:#0c1a2e,stroke:#79c0ff,color:#79c0ff
    style E fill:#0c1a2e,stroke:#79c0ff,color:#79c0ff
```

**How does our approach compare?**
| Concern | If fully centralized | If fully decentralized | Our approach (federated) |
|---------|:---:|:---:|:---:|
| Single point of failure | 🔴 One breach = all data | 🟢 No central target | 🟡 Hub has no patient data |
| Equal security | 🟢 One system to secure | 🔴 Every node must be perfect | 🟡 3 isolated systems |
| Who owns the data? | 🔴 Unclear | 🟢 Each hospital owns theirs | 🟢 Each hospital owns theirs |
| What if hub goes down? | 🔴 Everything stops | 🟢 Nodes work alone | 🟡 Transfers pause, hospitals still work |

---

### Q4 — "What if a patient from DOH switches to WAH? How does the data flow?"

> **Short answer:** The DOH doctor clicks **"Send to WAH."** The system automatically converts the patient record from the old format to the new format, validates it, logs it, and delivers it to WAH's inbox. The WAH doctor reviews and accepts it. The patient's PhilHealth number links them across both systems — no re-typing needed.

```mermaid
flowchart TD
    A([🟢 START\nPatient transfers from DOH to WAH]) --> B[("📂 Patient record exists in DOH\nMaria Santos\nPhilHealth ID · Vitals · Diagnosis")]
    B --> C["👨‍⚕️ DOH Doctor clicks\n'Send to WAH'"]
    C --> D[/"📋 System packages the record\ninto the old HL7v2 format"/]
    D --> E["📤 Record sent to\nthe middleware iPaaS"]
    E --> F[/"🤖 AI converts it\nfrom old DOH format → modern WAH format\nAll fields are mapped automatically"/]
    F --> G{"Is the converted\nrecord valid?"}
    G -- "❌ Invalid" --> H["🚫 QUARANTINED\nAdmin notified\nNot sent to WAH"]
    G -- "✅ Valid" --> I[("📝 Transaction logged\nDOH → WAH")]
    I --> J["📨 Converted record\nsent to WAH"]
    J --> K[("💾 WAH stores the\nincoming record")]
    K --> L["👩‍⚕️ WAH Doctor reviews\nthe record in their Inbox\nCan compare original vs converted"]
    L --> M{"Accept the\nrecord?"}
    M -- "❌ Reject" --> N["🗑️ Record removed"]
    M -- "✅ Accept" --> O["✅ Maria is now a WAH patient\nFull history available\nNo need to re-enter anything"]
    O --> P["Later: WAH can send\nupdates back to DOH"]
    P --> Q[/"🤖 Reverse conversion\nWAH format → DOH format"/]
    Q --> R[("📥 DOH receives the update\nTwo-way sync complete")]
    R --> S([🔴 END])

    style H fill:#2d1010,stroke:#f85149,color:#f85149
    style N fill:#2d1010,stroke:#f85149,color:#f85149
    style O fill:#0d2818,stroke:#3fb950,color:#3fb950
    style B fill:#0c1a2e,stroke:#79c0ff,color:#79c0ff
    style I fill:#0c1a2e,stroke:#79c0ff,color:#79c0ff
    style K fill:#0c1a2e,stroke:#79c0ff,color:#79c0ff
    style R fill:#0c1a2e,stroke:#79c0ff,color:#79c0ff
    style F fill:#130d1f,stroke:#bc8cff,color:#e6edf3
    style Q fill:#130d1f,stroke:#bc8cff,color:#e6edf3
```

**What patient data gets transferred:**
| Data | What transfers | Status |
|------|---------------|--------|
| Name, birthday, PhilHealth ID | ✅ Fully transferred | ✅ |
| Blood pressure, heart rate, temperature | ✅ Fully transferred | ✅ |
| Diagnosis (disease/condition) | ✅ Fully transferred | ✅ |
| Doctor and visit information | ✅ Fully transferred | ✅ |
| Referral reason | ⚡ Partially transferred | ⚡ |
| Full medical history (allergies, medications) | 🔲 Not yet — future feature | 🔲 |

---

## ⚠️ Limitations & Disclaimers

- **Prototype Only**: This system is built for academic/capstone demonstration purposes
- **No Authentication**: RLS policies are set to `ALLOW ALL` — production use requires proper RBAC
- **AI Accuracy**: Gemma 4 9B transformations are non-deterministic — clinical validation is mandatory
- **Free Tier**: Gemma 4 9B API free tier has rate limits (RPM/RPD) — the fallback chain mitigates but doesn't eliminate this
- **No PHI**: Do not use real patient data — all sample data is synthetic

---

## 👥 Authors

- **Vince** — Developer & Systems Architect

---

<div align="center">
  <br />
  <p>
    <strong>ADAPT LHIE</strong> — Advancing Philippine Health Interoperability
  </p>
  <p>
    <sub>Built with Next.js, MongoDB, and Gemma 4 9B</sub>
  </p>
</div>
