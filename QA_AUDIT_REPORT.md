# QA Audit Report: WAH4PCE / ADAPT LHIE Prototype

| | |
|---|---|
| **Date** | 2026-12-07 |
| **Scope** | `System/`: `apps/adapt-ipaas` (:3000), `apps/ihomis` / `org-portal` (:3001), `apps/wah-hospital` (:3002), `go-mapper` (:4000), `database/mongodb/`, the docs, Docker files |
| **Code audited** | branch `branch/maru` at `bd9d802`. It is **4 commits ahead of and 2 behind `main`**: `main`'s PR #107 (the save-form fix) is not on this branch. Findings already fixed on `main` are marked **[fixed on main]**. |
| **Method** | Code review of every API route, the transformation libraries and the auth code. The deterministic mappers (TypeScript and Go, the latter built from `main.go`) were **executed** on real payloads captured from both hospital apps. Live browser checks used Playwright with the API mocked. `npm run lint`, `npm run build`, `tsc --noEmit` and `npm audit` were run. |
| **Data safety** | No write was made to the shared MongoDB. Every browser test mocked `/api/**`. |

---

## 1. Summary

| Severity | Count | Meaning |
|---|---|---|
| 🔴 **Critical** | 3 | Exploitable now, or blocks any deployment beyond a local demo |
| 🟠 **High** | 8 | Wrong or lost patient data, or a security hole with a clear path to abuse |
| 🟡 **Medium** | 12 | Incorrect behaviour in edge cases, weak gates, or misleading docs |
| 🔵 **Low** | 12 | Hygiene, consistency and maintainability |

**The five things to fix before the defense or demo:**

1. **Delivery failures are logged as `SUCCESS`** (H1). Both hospitals then show "approved and sent" for a record that never arrived.
2. **The iHOMIS approve flow can send the wrong patient** (H2). Name substring matching runs in the same loop as the PhilHealth match.
3. **Authentication is switched off, and a hardcoded admin login exists** (C1, C2). Every API route, including one that returns all patient payloads, is open.
4. **The deterministic mappers emit FHIR that is not valid R4, and the validator passes it anyway** (H3, H4). Gender is sent as `"F"`, required elements are missing, and fields are dropped.
5. **The README says the middleware does not store patient records. It does** (H8). A panel can check this in a minute.

### Verification results (acceptance criteria)

| Check (run from `System/`) | Result |
|---|---|
| `npm run build` (turbo, all 3 workspaces) | ✅ **3 / 3 succeed**, but every app has `typescript.ignoreBuildErrors: true`, so the build prints "Skipping validation of types". Next 16 also warns that `middleware.ts` is deprecated in favour of `proxy.ts`. |
| `tsc --noEmit` per app | adapt-ipaas **2 errors** (hidden by the build: `next.config.ts:5`, `api/ingest/route.ts:249`). ihomis 0. wah-hospital 0. |
| `npm run lint` | ❌ **Fails.** Turbo stops at the first failing workspace. Linted one by one: **adapt-ipaas 33 errors / 16 warnings**, **org-portal 27 / 1**, **wah-hospital 28 / 4**. 46 of these 88 errors are `react-hooks/static-components` in the two save pages **[fixed on main]**. |
| `npm audit --omit=dev` | ❌ **1 critical, 4 high, 1 moderate** (see C3) |
| `go vet` (go-mapper) | ✅ clean |

---

## 2. Findings

Each finding lists **where** it is, **what happens** (with evidence), **how to reproduce** it, and **the fix**.
The curl examples use bash syntax. In PowerShell, call `curl.exe` and put the JSON body in a file (`-d "@body.json"`).

### 🔴 Critical

#### C1. Authentication is disabled for every page and every API route
- **Where:** `apps/adapt-ipaas/src/middleware.ts:6-9`. The function returns `NextResponse.next()` without checking anything ("Authentication completely bypassed"). The matcher also excludes `/api`. None of the hospital apps have any auth.
- **What happens:** anyone who can reach the iPaaS can read every transaction, including the full `raw_payload` and `transformed_payload` patient records. They can also flip the AI toggle, ingest data and decline requests. On the hospital apps they can list, edit and **delete** patient records.
- **Reproduce:** `curl "http://localhost:3000/api/transactions?limit=0"` returns the whole collection, because `limit=0` means "no limit" in MongoDB. `curl http://localhost:3001/api/patients` returns every iHOMIS patient.
- **Fix:**
  - Restore `jwtVerify` on the `auth_token` cookie. Rename the file to `proxy.ts` (the Next 16 convention).
  - Protect `/api/*` too. Machine-to-machine routes (`/api/ingest`, `/api/request`, `/api/decline`, and the hospitals' `/api/webhook`, `/api/requests`, `/api/incoming-requests`) should require a shared service token or an HMAC signature header instead of a user session.

#### C2. A hardcoded administrator login works in every environment
- **Where:** `apps/adapt-ipaas/src/app/api/auth/login/route.ts:19-50`.
- **What happens:** `admin-test-001` with password `admin`, or any email starting `admin-test-001@`, receives a valid 7-day JWT. Nothing limits it to development. The repo also ships Docker, Cloudflare-tunnel and Vercel deployment paths, so this credential is live wherever the app is deployed.
- **Reproduce:** `curl -i -X POST http://localhost:3000/api/auth/login -H "Content-Type: application/json" -d '{"email":"admin-test-001","password":"admin"}'` returns 200 and a `Set-Cookie: auth_token=…` header.
- **Fix:** delete the block and seed a real account into `app_users`. If the demo account must stay, gate it on `process.env.ENABLE_DEMO_LOGIN === 'true' && process.env.NODE_ENV !== 'production'`.

#### C3. Next.js 16.2.6 has critical published advisories
- **Where:** `next@16.2.6` in all 3 apps. `npm audit` lists more than 20 advisories. They include *unauthenticated remote code execution on Windows-hosted servers*, SSRF, cache poisoning and middleware bypass. The team develops and demos on Windows. `postcss` and `sharp` are high-severity issues that arrive through `next`. `nanoid`, `source-map-js` and `baseline-browser-mapping` also need updates.
- **Fix:** `npm audit` recommends **`next@16.5.0`**, a non-major upgrade. Bump `next` and `eslint-config-next` together in all three `package.json` files, then run `npm audit fix` and rebuild.

---

### 🟠 High

#### H1. A record that never reached the destination is logged as `SUCCESS`
- **Where:** `apps/adapt-ipaas/src/app/api/ingest/route.ts:324-341`. `finalStatus` is always `'SUCCESS'`, and a webhook failure only becomes an `error_message` "Forwarding note". The callers check `success` only: `ihomis/(portal)/incoming-requests/page.tsx:100-106` and `wah-hospital/requests/page.tsx:95-99`.
- **What happens:**
  - The iPaaS dashboard counts the transfer as successful.
  - The sending hospital marks the request `COMPLETED` / `APPROVED` and shows *"Request approved and data sent to WAH."*
  - The receiving hospital never gets the record.
  - The same thing happens when the receiving webhook rejects the record (see M4).
- **Reproduce:**
  1. From WAH → Request Data, request an iHOMIS patient that has consent.
  2. Stop the WAH app (port 3002).
  3. Approve the request in iHOMIS → Incoming Requests.
  4. The toast says it was sent, and `/api/transactions` shows `status: "SUCCESS"` with `error_message: "Forwarding note: fetch failed"`.
- **Fix:**
  - When `!forwardSuccess`, set a delivery-failure status (add `FAILED` to the schema enum; the UI already supports it), return `success: false` with HTTP 502, and let the user retry.
  - Report `success_rate` over delivered transfers only.

#### H2. The iHOMIS approve flow can send the wrong patient's record
- **Where:** `apps/ihomis/src/app/(portal)/incoming-requests/page.tsx:59-67`.
- **What happens:**
  - The browser downloads **all** iHOMIS patients and walks them newest first.
  - In the same loop it accepts either an exact PhilHealth match **or** any record whose name merely *contains* the requested name.
  - So a newer record whose name contains the requested name wins over the older record that actually has the requested PhilHealth number.
  - That is a privacy breach (the wrong patient's data goes to another facility) and a patient-safety risk (the receiving clinicians see the wrong history).
- **Reproduce:**
  1. Save patient B, "Cruz, Juan Santos", PhilHealth `X`.
  2. Then save patient A, "Santos, Maria", with a different PhilHealth number.
  3. From WAH, request PhilHealth `X` with the name `Santos`.
  4. Approve the request in iHOMIS. Patient **A** is sent.
- **Fix:**
  - Do the lookup on the server, the way WAH's `/api/patients/search` already does.
  - Match an exact PhilHealth number first. Use the name only when no PhilHealth number was given, and match it exactly (case-insensitive) rather than as a substring.
  - If more than one record matches, make the user choose. Never pick automatically.
  - Stop sending the full patient list to the browser.

#### H3. The deterministic mappers produce FHIR that is not valid R4 (Go and TypeScript alike)
- **Where:** `apps/adapt-ipaas/go-mapper/main.go:440-590` and `apps/adapt-ipaas/src/lib/mapping-calc.ts:398-519`.
- **Evidence:** both engines were run on a real record captured from the iHOMIS Auto-fill and save flow. They produced **the same output except for one field** (an empty suffix becomes `[""]` in TypeScript and `null` in Go). Every check below failed for both:

  | Problem | Why it matters |
  |---|---|
  | `Patient.gender` is `"F"` / `"M"` | FHIR only allows `male`, `female`, `other`, `unknown`. WAH stores it unchanged in `wah_patients.gender`. |
  | No `entry.fullUrl` and no `entry.request` | A `transaction` Bundle requires `request` on every entry. Without `fullUrl`, resources cannot reference each other. |
  | `Encounter.status` missing; no `subject` on Encounter, Condition or Observation | Required (1..1) elements are missing, and the resources are not linked to the Patient. |
  | `Observation.status` missing; `code.coding.system` missing; `valueQuantity` has no unit | The codes are not identified as LOINC, and the vitals carry no unit. |
  | `Condition.code.coding.system` missing; `clinicalStatus.coding.code` is `""` | ICD-10 is not identified, and FHIR forbids empty strings. |
  | `telecom.value` has no `system` | Breaks the cpt-2 invariant. |

  The AI prompt (`lib/ai.ts:21-55`) asks for the right structure, so the output shape depends on which engine ran. The native WAH bundle (`wah-hospital/src/app/save/page.tsx`) gets most of this right and is a good template.
- **Fix:** make the Go mapper and the TypeScript fallback build the same structure as the native WAH bundle:
  - `urn:uuid` `fullUrl` values plus `request: {method:'POST', url:<type>}` on every entry
  - `subject` references to the Patient
  - `status` on Encounter and Observation
  - the LOINC and ICD-10 `system` URIs and UCUM units
  - `M→male`, `F→female`
  - omit empty values instead of writing `""`

#### H4. The validator accepts structurally invalid or hallucinated output
- **Where:** `apps/adapt-ipaas/src/lib/validator.ts`.
- **What happens:**
  - For FHIR it only checks that Patient, Encounter and Condition exist and that the Patient has a PhilHealth identifier.
  - For HL7 it only checks that seven fields and four vitals are present (truthy).
  - All the H3 output passed with `valid: true`.
  - Nothing compares the output against the input. An AI response with a made-up PhilHealth number, name or birth date is forwarded as `SUCCESS`.
  - `QUARANTINED` is therefore rarely reached by bad data, only by missing data.
- **Fix:**
  1. Check the required R4 elements and code sets: gender codes, `status`, `subject`, transaction `request`.
  2. **Cross-check identifiers against the source.** PhilHealth number, family and given names, birth date, sex and ICD-10 code must match exactly, or the record is quarantined.
  3. Optionally run a real FHIR validator (for example the HAPI validator CLI against the PH Core IG) in CI.

#### H5. Transformations silently drop clinical and demographic fields
- **Evidence:** from the harness run on captured payloads (identical for Go and TypeScript).

  | Direction | Lost or wrong |
  |---|---|
  | iHOMIS → WAH (HL7 → FHIR) | `address_barangay`, `address_zip`, `clinical_notes`, `referring_physician_license`, `referral_reason` |
  | WAH → iHOMIS (FHIR → HL7) | Not produced: `patient_suffix`, `address_barangay`, `address_province`, `address_zip`, `referral_reason`. Encounter class and reason are lost. **Priority stays the FHIR code** (`"EM"`, `"UR"`, `"R"`) instead of `EMERGENCY`, `URGENT`, `ROUTINE`. **All 8 vitals become strings.** |
  | Round trip HL7 → FHIR → HL7 | `civil_status` (`"M"` → `""`), barangay, province, zip, clinical notes, physician license, referral reason |
  | At the source | The WAH form collects **marital status**, but `buildFHIRBundle` (`wah-hospital/src/app/save/page.tsx`) never writes `Patient.maritalStatus` |

- **Fix:**
  - Map the missing fields: `address.line[1]`, `postalCode`, `district`, `maritalStatus`, `Encounter.reasonCode`, practitioner identifier, `Condition.note`.
  - Translate the priority codes both ways (`R`/`UR`/`EM` ↔ `ROUTINE`/`URGENT`/`EMERGENCY`).
  - Emit vitals as numbers.
  - Make the harness from §3 a CI test that fails on any lost field.

#### H6. The hospital apps' APIs let anyone inject, read or delete patient records
- **Where:**
  - `apps/ihomis/src/app/api/webhook/route.ts`, `apps/wah-hospital/src/app/api/webhook/route.ts`
  - `*/api/patients` (GET all, PUT, DELETE)
  - `wah-hospital/api/patients/search`
  - `*/api/incoming-requests`, `*/api/requests`
- **What happens:**
  - The webhooks trust `consent_signed: true` from any caller. The consent hardening only keeps out callers who *forget* the flag, not callers who lie.
  - `GET /api/patients/search?name=a` returns a full FHIR bundle for the first name containing "a".
- **Reproduce:** `curl -X POST http://localhost:3002/api/webhook -H "Content-Type: application/json" -d '{"payload":{"resourceType":"Bundle","entry":[{"resource":{"resourceType":"Patient","name":[{"family":"Fake"}]}}]},"consent_signed":true}'` stores a "RECEIVED" record marked as consented.
- **Fix:**
  - Sign iPaaS → webhook calls (an HMAC of the body with a shared secret, checked before any insert).
  - Require the same kind of service token on the request-intake routes.
  - Put the human-facing routes behind a session.

#### H7. The `webhook_url` request field lets any caller send transformed records to any server
- **Where:** `apps/adapt-ipaas/src/app/api/ingest/route.ts:275`, where `if (body.webhook_url) return body.webhook_url…`.
- **What happens:** with C1, any caller can POST a consented record with `"webhook_url":"https://attacker.example/x"`. The iPaaS transforms the record and POSTs the result to that URL (server-side request forgery and data exfiltration). It can also be aimed at internal addresses.
- **Fix:** remove the field. Destinations come only from configuration (`WAH_WEBHOOK_URL`, `IHOMIS_WEBHOOK_URL`). If partner endpoints are needed, keep an allowlist in the database.

#### H8. The documentation says the middleware stores no patient records. It stores full records.
- **Where:** `System/README.md:586` ("*only stores activity logs — not patient records*") and `:597-598` ("*✅ Safe — the middleware does not store patient records*").
- **What happens:** `adapt_transaction_logs` keeps the complete `raw_payload` (source record) and `transformed_payload` for every transfer, including quarantined ones, and C1 exposes them. That claim is the README's answer to the expected panel question about what happens if the middleware is breached.
- **Fix:** choose one.
  - **(a)** Make the claim true. Store only metadata plus a hash of the payload, or encrypt the payloads and add a TTL index so they expire.
  - **(b)** Correct the README and diagrams to say that payloads are retained, for how long, and who can read them.

---

### 🟡 Medium

#### M1. Real pipe-delimited HL7 v2 is not supported, although the docs say it is
- **Where:**
  - `README.md:36-88, 351-371` (MSH, PID, PV1, OBX, DG1, RF1 segments)
  - `SYSTEM_FLOWCHARTS.md:155, 192, 313` (`buildHL7v2Message()`, `POST /api/send`)
- **Evidence:**
  - `buildHL7v2Message` and `/api/send` exist nowhere in the code. iHOMIS sends **flat JSON**.
  - A real pipe-delimited message gets a **400 from the Go mapper** (`cannot unmarshal string into … map`).
  - The TypeScript fallback produces an empty bundle, which is quarantined ("Patient must have a PhilHealth identifier").
  - Only the AI path could handle real HL7 v2. The mapper page and the WAH inbox only *display* `MSH|` strings.
  - There is also no "push" flow (sending your own record without a request). Records pages have Edit and Delete but no Send. Data only moves by request → approve.
- **Fix:** either add an ER7 parser in front of both mappers (split on `\r`, `|`, `^`), or update the README and flowcharts to say "HL7 v2-style flat JSON" and remove `/api/send` and `buildHL7v2Message`.

#### M2. Unsupported format pairs are converted the wrong way, or fail with a 500
- **Where:** `lib/ai.ts:131-138`. `getTransformDirection` falls back to `HL7V2_TO_FHIR_R4` for any pair it does not recognise. `ingest/route.ts:87-88` accepts any `source_format` / `destination_format`.
- **What happens:**
  - `HL7V2→HL7V2` (for example iHOMIS to a partner that uses HL7) is converted *to FHIR* anyway. `CDA_R2` (in the schema enum) is treated the same way.
  - An unknown format such as `"XML"` violates the `$jsonSchema` enum: 500 with the raw MongoDB error message on the normal path; 500 on the no-consent path, where the insert has no try/catch.
- **Fix:** validate both formats against `['HL7V2','FHIR_R4']` and require them to differ. Otherwise return 400 with a clear message.

#### M3. The AI fallback chain has no timeouts and lists retired or unverified models
- **Where:** `lib/ai.ts:8-15, 159-201`.
- **What happens:**
  - Up to 6 models are tried one after another, **with no request timeout**, so one stalled call can hold a transaction in `TRANSFORMING` indefinitely.
  - Groq's deprecation list includes `mixtral-8x7b-32768` and `llama3-70b-8192`. Confirm at console.groq.com/docs/deprecations. Retired models add a failed call to every fallback.
  - `@google/generative-ai` is marked deprecated in favour of `@google/genai`; check npm.
  - The default model `gemini-3.1-flash-lite` does not match `.env.example` (`gemini-2.0-flash`) or the README (`gemma-4-9b`).
- **Fix:**
  - Wrap each call in `AbortSignal.timeout(15000)` and give the whole chain a total budget.
  - Remove models that are retired.
  - Migrate the SDK.
  - Document one model list.
  - Mark transactions stuck in `TRANSFORMING` for more than N minutes as failed.

#### M4. The iHOMIS webhook can reject FHIR-style sex values
- **Where:** `apps/ihomis/src/app/api/webhook/route.ts:29`, `sex: payload?.sex || payload?.gender`, against the schema `sex: SN(1)` (`database/mongodb/schema.mjs:69`).
- **What happens:** if an engine (the AI especially) returns `"Male"`, or only `gender: "female"`, the insert breaks the 1-character limit and fails with a 500. Because of H1, the iPaaS still logs `SUCCESS`.
- **Fix:** normalise to `M`/`F` before inserting (reject anything else), and validate `sex` in `validateHL7V2Payload`.

#### M5. The status model mixes up "declined", "failed" and "quarantined"
- **Where:**
  - `api/decline/route.ts:38-41` stores declines as `QUARANTINED`.
  - `schema.mjs:33` has no `DECLINED` or `FAILED`.
  - `transactions/page.tsx:21` offers a "Failed" filter.
  - `StatusBadge.tsx:30` falls back to "Pending".
  - `api/metrics/route.ts`.
- **What happens:**
  - A person declining a request counts as a data-quality failure.
  - The "Failed" filter can never match anything, because the schema rejects `FAILED`.
  - Request-phase `PENDING` rows that are never approved lower `success_rate` forever.
  - An unknown status renders as "Pending".
- **Fix:** add `DECLINED` and `FAILED` to the enum and the UI, compute the success rate over finished transfers only, and render unknown statuses as unknown.

#### M6. Type checking and lint are not gating anything
- **Where:** `typescript.ignoreBuildErrors: true` in all three `next.config.ts` files. Lint fails (see §1). The adapt-ipaas `next.config.ts` uses `devIndicators.buildActivity` / `appIsrStatus`, which no longer exist and cause one of the two hidden `tsc` errors.
- **Fix:**
  1. Merge `main` into the working branches (this clears 46 lint errors).
  2. Fix the rest: `no-var` in `ai.ts`; `set-state-in-effect` in the dashboard, Transactions, Mapper and DropdownSelect; the `any` types in the mapper page; the unused middleware imports.
  3. Remove `ignoreBuildErrors`.
  4. Add CI that runs `npm run lint`, `tsc --noEmit` and `npm run build` on every PR.

#### M7. Patient data is sent to third-party AI providers without disclosure
- **Where:** `lib/ai.ts:150-184` sends the full record to Gemini or Groq. `components/ConsentFormModal.tsx` (both hospitals) does not mention third-party processing.
- **What happens:** under RA 10173, the consent the forms collect does not cover this processing. It doesn't matter in the demo, because the data is synthetic, but the panel is likely to ask.
- **Fix:** state it in the consent text and the README. Minimise the prompt payload: the identifiers are not needed for structural mapping and can be put back afterwards.

#### M8. Production fallbacks send data to hardcoded Vercel deployments
- **Where:**
  - `ingest/route.ts:280-290`
  - `request/route.ts:5-18`, `decline/route.ts:5-18`
  - `ihomis/api/request/route.ts:5-10`, `wah-hospital/api/outbound-requests/route.ts:6-11`
- **What happens:** whenever `NODE_ENV === 'production'` and an env var is missing, records go to `https://wah4pce-…vercel.app`. `docker-compose.yml` sets `NODE_ENV=production`, and `DEPLOY_PROXMOX.md:18` says the deploy script removes the localhost webhook overrides. So a Proxmox deployment forwards to the Vercel apps unless someone sets these variables.
- **Fix:** in production, fail at startup when `WAH_WEBHOOK_URL` / `IHOMIS_WEBHOOK_URL` / `*_API_URL` are missing, instead of guessing.

#### M9. Account registration and login are weak
- **Where:**
  - `api/auth/register/route.ts:10-21` lets anyone self-register and immediately get a session. `email` and `username` go into a Mongo `$or` without type checks, so `{"email":{"$ne":null}}` acts as an operator, giving a 409 user-enumeration oracle.
  - The 3-attempt lockout exists only in the browser (`(auth)/login/page.tsx`).
  - `JWT_SECRET` falls back to a fixed string in 3 files (`middleware.ts:4`, `login/route.ts:6`, `register/route.ts:6`).
- **Fix:**
  - Require strings and validate emails.
  - Make registration admin-only, or behind an invite.
  - Add server-side rate limiting.
  - Refuse to start when `JWT_SECRET` is unset in production.

#### M10. The 44 px tap-target, 14 px text and label rules are not met in the hospital apps
- **Evidence** (live measurement):

  | Page | Text < 14 px | Targets < 44 px | Inputs without label |
  |---|---|---|---|
  | iHOMIS `/save` | 49 (10–13 px) | 35 (nav links 38 px; consent checkbox 20×20) | 27 **[fixed on main]** |
  | WAH `/save` | 47 | 34 | 26 **[fixed on main]** |
  | iHOMIS / WAH dashboards and request pages | 10–25 | 7–9 | 0 |

  The PR #100 rules formally cover only adapt-ipaas, but the same staff use all three apps.
- **Fix:** raise `text-xs` / `text-[11px]` to 14 px or more, make nav links `min-h-[44px]`, and give the consent checkbox a 44 px label target.

#### M11. Accessibility defect in DropdownSelect (adapt-ipaas)
- **Where:** `apps/adapt-ipaas/src/components/DropdownSelect.tsx:162`, flagged by ESLint `jsx-a11y/role-supports-aria-props`.
- **What happens:** `aria-activedescendant` and `aria-invalid` sit on a plain `<button>`, which ignores them. Screen readers do not announce the highlighted option.
- **Fix:** give the trigger `role="combobox"`, with `aria-expanded` and `aria-controls` pointing at the `role="listbox"`, or use a native `<select>`.

#### M12. Optimistic locking does not work
- **Where:** `version_etag` is only increased in one branch of `ingest/route.ts:154`. `updateById` (`lib/mongodb.ts:116`) never increases it, and the comparison is strict, so the string `"1"` never matches the number `1` (`ingest/route.ts:142`).
- **Fix:** add `$inc: { version_etag: 1 }` to every update helper, and coerce the incoming eTag with `Number()`.

---

### 🔵 Low

| ID | Where | Issue | Fix |
|---|---|---|---|
| L1 | `apps/adapt-ipaas/go-mapper/go-mapper.exe`, `go-mapper.exe~` | Two 9.9 MB Windows binaries are committed; the `~` file is an editor backup | Delete both and add `*.exe`, `*~` to `.gitignore`. Build with `go build` or Docker. |
| L2 | `System/*.zip`, `*.docx`, `*.xlsx`, `paper.txt`; `apps/adapt-ipaas/update_lines.js` (linted, 6 problems); `apps/ihomis/move_pages.ps1`; `go-mapper/supabase_migration.sql` | Papers, another group's repo zip and one-off scripts sit in the source tree | Move papers to `/docs`, delete the scripts and the Supabase leftover |
| L3 | `apps/wah-hospital/data/requests.json`, `outbound_requests.json` | Left over from before MongoDB: no code reads them. One holds a sample patient record. `decline/route.ts:24` still mentions "local JSON". | Delete them and fix the comment |
| L4 | `packages/shared/package.json` | `@adapt/shared` is an empty placeholder, but the README (`:135, :181`) says it holds types, constants and FHIR URIs. The Dockerfile copies only its `package.json`. | Remove it from dependencies and `transpilePackages`, or implement it and copy it in the Dockerfile |
| L5 | `src/app/mapper/page.tsx` (templates and aliases at ~280-410), `lib/mapping-calc.ts`, `go-mapper/main.go` | The same field-mapping tables live in three places | Have the mapper page import from `mapping-calc.ts`; generate the Go tables from the same JSON |
| L6 | `api/transactions/route.ts:16-29` | `?limit=abc` makes `limit(NaN)` and returns a 500; `limit=0` means unbounded | Clamp `limit` to 1–200 and `offset` to 0 or more |
| L7 | `api/decline/route.ts:60, 81` | `PORTAL_API_URL.replace('/api','')` replaces the *first* `/api`, so a host like `https://api.example.com/api` breaks. A thrown forward returns `success:true`, but a non-OK response returns 502. | Use `new URL('/api/webhook', base)`; treat both failures the same way |
| L8 | `schema.mjs:12` vs. all apps | Patient statuses `QUEUED`, `SENT` and `REJECTED` are never set, so a local record stays `SAVED` after it has been sent | Update the patient's status when its transfer succeeds, or remove the unused values |
| L9 | `schema.mjs` vs. the routes | Fields written but not declared: `consent_signed` and `transfer_direction` on transaction logs, `transaction_id` on both patient collections. `user_id` is declared but never written. `wah_patients` has no `philhealth_no` index, although it is searched by it. | Declare the fields and add the index |
| L10 | `FilterPill.tsx:17`, `Sidebar.tsx:76` | Raw hex `hover:bg-[#f3f4f6]` in TSX breaks the UI-kit rule | Add a `--color-hover` token |
| L11 | `System/.env.example` | Missing `GROQ_API_KEY`, `JWT_SECRET`, `GO_MAPPER_URL`, `IPAAS_API_URL`, `WAH_API_URL`, `PORTAL_API_URL`, `COOKIE_SECURE`. The model shown doesn't match the code. | List every variable the code reads |
| L12 | `go-mapper/main.go:687`; `ingest/route.ts:267` | The Go server has no read/write timeouts and no body-size limit (`http.ListenAndServe`). The validation quarantine returns **400** while every other quarantine returns **422**. | Use `http.Server{ReadTimeout…}` with `http.MaxBytesReader`; return 422 for every quarantine |

---

## 3. Transformation test evidence

**Harness:** the scratch script `transform-check.cjs`, kept outside the repo. Inputs were one real iHOMIS record and one real WAH FHIR bundle, captured from each app's Auto-fill and Save with the API mocked. The TypeScript fallback was compiled from `src/lib/mapping-calc.ts`, and the Go mapper was built from `go-mapper/main.go`, not the committed `.exe`.

| Run | iPaaS validator | FHIR R4 / format problems | Source fields lost |
|---|---|---|---|
| TS fallback, HL7 → FHIR | ✅ valid | 15 | 5 |
| Go mapper, HL7 → FHIR | ✅ valid | 15 (same, except suffix) | 5 |
| TS fallback, FHIR → HL7 | ✅ valid | priority `EM` untranslated; 8 vitals as strings; 5 fields not produced | encounter class, reason, postal code |
| Go mapper, FHIR → HL7 | ✅ valid | same as TS | same |
| Round trip HL7 → FHIR → HL7 | — | — | 7 fields changed or lost |
| Pipe-delimited HL7 v2 input | ❌ TS quarantined (empty PhilHealth); Go HTTP 400 | — | everything |

**Go vs. TS parity:** the outputs are identical except for `Patient.name[0].suffix` (`[""]` vs `null`).

**Recommended:** commit this harness as `apps/adapt-ipaas/test/transform.test.ts` (with Vitest or `node:test`) and fail CI on any validator pass that has conformance problems or lost fields. It is the quickest way to give the project the regression baseline it lacks.

## 4. What passed

- **Build:** all 3 workspaces compile; `go vet` is clean.
- **iPaaS UI kit (live measurement on `/login`, `/register`, `/forgot-password`, `/`, `/transactions`, `/mapper`):**
  - no rendered text under 14 px
  - no real tap target under 44 px; the only hits were the visually hidden skip link and an artifact of short mock IDs
  - every form control labelled
  - no horizontal overflow at 375 px
  - no console errors
- **IDs:** every read projects `_id: 0`. IDs are UUID v4 (`crypto.randomUUID`), and updates go by `id`. No route returns Mongo's `_id`.
- **Consent gate:** `/api/ingest` quarantines unconsented input with a 422 *before* transforming it. Webhooks store `consent_signed` only when it is exactly `true`. Approve flows refuse records without recorded consent.
- **Hardening that holds:** system-name normalisation (`lib/systems.ts`); regex escaping in WAH search; the `$jsonSchema` validators run in `strict` / `error` mode; the AI-toggle POST validates its body.
- **Auto-fill:** 5,000 synthetic samples per app passed the schema limits and the validator rules.

## 5. Not covered by this audit

- **AI transformation path:** not executed. It needs API keys and would send data to Gemini or Groq. The accuracy of AI output is therefore untested; H4 explains why that matters.
- **Real `$jsonSchema` enforcement:** not exercised, to avoid writing to the shared Atlas cluster. Schema findings come from reading `schema.mjs` and `init_mongodb.mjs`.
- **Docker images, the Proxmox and Cloudflare deployment, and the Vercel deployments:** not built or exercised.
- **Behaviour under concurrency** (two approvals of the same request): only reviewed in code (M12).
- **`code_diagrams/` drift:** 334 mentions of Gemma or Supabase across 25 diagram files (`apps/adapt-ipaas/code_diagrams/`), including a "Local_LLM_Engine" component. The system uses cloud Gemini and Groq with MongoDB. The diagrams need the same correction as the README (see M1, M3, H8).

## 6. Suggested order of work

| Step | Items | Why first |
|---|---|---|
| 1 (before any demo) | H1, H2, C2, H7 | Small code changes; they stop wrong or lost data and the easiest abuses |
| 2 (before defense) | H8, M1, M3 docs, `code_diagrams/` | Make the documents match the system the panel will see |
| 3 | `main` merge + M6 + C3 | Get lint, types and dependencies green; add CI |
| 4 | H3, H4, H5 with the test harness | Transformation correctness, measured on every PR |
| 5 | C1, H6, M9, M8 | Real authentication for a deployable system |
| 6 | Remaining Medium and Low | Clean-up |
