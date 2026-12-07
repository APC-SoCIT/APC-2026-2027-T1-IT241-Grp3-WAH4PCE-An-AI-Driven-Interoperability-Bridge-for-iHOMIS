/**
 * Wahtermelon Partner API (/api/v1/partner) adapter for ADAPT iPaaS.
 * Supports direct AI-generated Partner Dictionary payloads ({ patient, consent, encounter, observations, condition }),
 * deterministic fallback generation from iHOMIS HL7 v2 payloads, and PH Core FHIR R4 Bundles.
 */

const DEFAULT_PARTNER_URL = 'https://edu-api.wah.ph/api/v1/partner';
const DEFAULT_FACILITY_CODE = 'DOH000000000004484';
const DEFAULT_BARANGAY_CODE = '1339010010';

const LOINC_TO_VITAL: Record<string, string> = {
  '8480-6': 'bpSystolic',
  '8462-4': 'bpDiastolic',
  '8867-4': 'heartRate',
  '8310-5': 'temperature',
  '9279-1': 'respiratoryRate',
  '2708-6': 'spo2',
  '29463-7': 'weight',
  '8302-2': 'height',
};

const CIVIL_STATUS_MAP: Record<string, string> = {
  S: 'SNGL',
  SINGLE: 'SNGL',
  SNGL: 'SNGL',
  M: 'MARD',
  MARRIED: 'MARD',
  MARD: 'MARD',
  W: 'WDOW',
  WIDOWED: 'WDOW',
  WDOW: 'WDOW',
};

export interface WahtermelonOptions {
  facilityCode?: string;
  barangayCode?: string;
  encounterClass?: string;
  consentFormReference?: string;
  partnerApiKey?: string;
}

export interface WahtermelonStepResult {
  step: string;
  ok: boolean;
  status: number;
  id?: string | number | null;
  error?: string;
  code?: string;
}

export interface WahtermelonForwardResult {
  success: boolean;
  target: 'WAHTERMELON';
  partnerUrl: string;
  steps: WahtermelonStepResult[];
  ids: {
    patientId?: string;
    encounterId?: number;
    observationId?: string;
    conditionId?: number;
  };
  error?: string;
  errorCode?: string;
}

export function getWahtermelonConfig() {
  const partnerUrl = (process.env.WAHTERMELON_PARTNER_URL || DEFAULT_PARTNER_URL).replace(/\/+$/, '');
  const apiKey = (process.env.WAHTERMELON_PARTNER_API_KEY || '').trim();
  const facilityCode = (process.env.WAHTERMELON_FACILITY_CODE || DEFAULT_FACILITY_CODE).trim();
  return { partnerUrl, apiKey, facilityCode };
}

async function partnerFetch(
  partnerUrl: string,
  path: string,
  apiKey: string,
  method: 'GET' | 'POST',
  body?: Record<string, unknown>
): Promise<{ ok: boolean; status: number; data: Record<string, unknown>; message?: string; code?: string }> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (apiKey) headers['X-Partner-Api-Key'] = apiKey;
  if (body) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${partnerUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });

  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    data = { message: `Non-JSON response (HTTP ${res.status})` };
  }

  return {
    ok: res.ok,
    status: res.status,
    data,
    message: typeof data.message === 'string' ? data.message : undefined,
    code: typeof data.code === 'string' ? data.code : undefined,
  };
}

function extractId<T extends string | number>(data: Record<string, unknown>, key: string): T | undefined {
  const inner = (data.data && typeof data.data === 'object' ? data.data : data) as Record<string, unknown>;
  const val = inner[key] ?? inner.id;
  return val as T | undefined;
}

/** Check Partner API connectivity (/connection) and API key acceptance (/health). */
export async function checkWahtermelonStatus(overrideKey?: string) {
  const { partnerUrl, apiKey: envKey } = getWahtermelonConfig();
  const apiKey = (overrideKey || envKey).trim();
  const configured = apiKey.length > 0;

  let connection: Record<string, unknown> = { ok: false };
  let health: Record<string, unknown> = { ok: false };
  let externalHealthOk = false;

  try {
    const conn = await partnerFetch(partnerUrl, '/connection', '', 'GET');
    connection = { ok: conn.ok, status: conn.status, ...conn.data };
  } catch (err) {
    connection = { ok: false, message: err instanceof Error ? err.message : 'Connection failed' };
  }

  if (configured) {
    try {
      const h = await partnerFetch(partnerUrl, '/health', apiKey, 'GET');
      health = { ok: h.ok, status: h.status, ...h.data };
      if (!h.ok && h.code === 'PARTNER_API_KEY_INVALID') {
        // Diagnose whether the configured key is actually an /external key instead of /partner.
        const extBase = partnerUrl.replace(/\/partner$/, '/external');
        const extRes = await fetch(`${extBase}/health`, {
          headers: { Accept: 'application/json', 'X-External-Api-Key': apiKey },
          cache: 'no-store',
        });
        externalHealthOk = extRes.ok;
      }
    } catch (err) {
      health = { ok: false, message: err instanceof Error ? err.message : 'Health check failed' };
    }
  } else {
    health = {
      ok: false,
      status: 0,
      code: 'WAHTERMELON_KEY_MISSING',
      message: 'WAHTERMELON_PARTNER_API_KEY is not configured on ADAPT iPaaS.',
    };
  }

  return {
    partnerUrl,
    configured,
    envKeyDetected: envKey.length > 0,
    usingOverride: Boolean(overrideKey && overrideKey.trim()),
    externalHealthOk,
    connection,
    health,
  };
}

function asObj(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
}

function firstObj(v: unknown): Record<string, unknown> {
  return Array.isArray(v) ? asObj(v[0]) : {};
}

function str(v: unknown, fallback = ''): string {
  return v == null ? fallback : String(v).trim();
}

function pickVital(val: unknown): number | undefined {
  const num = Number(val);
  return Number.isFinite(num) && num > 0 ? num : undefined;
}

/**
 * Deterministic iHOMIS -> Wahtermelon Partner Dictionary builder.
 * Also used to sanitize/fill defaults onto AI-generated Wahtermelon JSON or FHIR Bundles.
 */
export function normalizeWahtermelonPayload(
  candidate: Record<string, unknown> | null | undefined,
  rawSource?: unknown,
  options?: WahtermelonOptions
): Record<string, unknown> {
  const { facilityCode: envFacility } = getWahtermelonConfig();
  const raw = asObj(rawSource);
  const cand = asObj(candidate);
  const today = new Date().toISOString().slice(0, 10);

  // If candidate is a FHIR Bundle, extract resources; otherwise use Partner Dictionary shape or raw fallback.
  const entries = Array.isArray(cand.entry) ? cand.entry : [];
  const resources = entries.map((e) => asObj(asObj(e).resource));
  const fhirPatient = resources.find((r) => r.resourceType === 'Patient') || {};
  const fhirEncounter = resources.find((r) => r.resourceType === 'Encounter') || {};
  const fhirCondition = resources.find((r) => r.resourceType === 'Condition') || {};
  const fhirObservations = resources.filter((r) => r.resourceType === 'Observation');

  const cp = asObj(cand.patient);
  const ce = asObj(cand.encounter);
  const co = asObj(cand.observations);
  const cd = asObj(cand.condition);
  const cc = asObj(cand.consent);
  const rawVitals = asObj(raw.vitals);

  const name0 = firstObj(fhirPatient.name);
  const givenArr = Array.isArray(name0.given) ? name0.given : [];
  const suffixArr = Array.isArray(name0.suffix) ? name0.suffix : [];
  const identifiers = Array.isArray(fhirPatient.identifier) ? fhirPatient.identifier.map(asObj) : [];
  const philHealthIdent = identifiers.find((id) => str(id.system).toLowerCase().includes('philhealth')) || identifiers[0] || {};
  const telecom0 = firstObj(fhirPatient.telecom);
  const addr0 = firstObj(fhirPatient.address);
  const addrLines = Array.isArray(addr0.line) ? addr0.line : [];

  const rawGender = str(cp.gender || fhirPatient.gender || raw.sex, 'M').toUpperCase();
  const gender = rawGender.startsWith('F') ? 'F' : 'M';
  const rawCivil = str(cp.civilStatus || raw.civil_status, 'S').toUpperCase();
  const rawFacility = str(options?.facilityCode || cp.facilityCode || raw.referring_facility_code, envFacility);
  const facilityCode = rawFacility.toUpperCase().startsWith('DOH') ? rawFacility : envFacility;
  const rawBarangay = str(options?.barangayCode || asObj(cp.address).barangayCode || raw.barangay_code, DEFAULT_BARANGAY_CODE);
  const barangayCode = /^\d{6,10}$/.test(rawBarangay) ? rawBarangay : DEFAULT_BARANGAY_CODE;

  const patient = {
    givenName: str(cp.givenName || givenArr[0] || raw.patient_fname, 'Unknown'),
    middleName: str(cp.middleName ?? givenArr[1] ?? raw.patient_mname) || null,
    familyName: str(cp.familyName || name0.family || raw.patient_lname, 'Unknown'),
    suffix: str(cp.suffix || suffixArr[0] || raw.patient_suffix) || 'NA',
    birthDate: str(cp.birthDate || fhirPatient.birthDate || raw.dob, '1990-01-01'),
    gender,
    philHealthId: str(cp.philHealthId || philHealthIdent.value || raw.philhealth_no),
    phoneNumber: str(cp.phoneNumber || telecom0.value || raw.contact_no),
    civilStatus: CIVIL_STATUS_MAP[rawCivil] || 'SNGL',
    address: {
      street: str(asObj(cp.address).street || addrLines[0] || raw.address_street, 'N/A'),
      barangayCode,
    },
    facilityCode,
  };

  const consent = {
    consentSigned: cc.consentSigned !== false,
    consentFormReference: str(options?.consentFormReference || cc.consentFormReference, 'https://adapt-ipaas.local/consent/ra10173'),
  };

  const rawClass = str(options?.encounterClass || ce.class || asObj(fhirEncounter.class).code, 'cn').toLowerCase();
  const encounterClass = rawClass === 'amb' || !rawClass ? 'cn' : rawClass;
  const encounter = {
    class: encounterClass,
    ...(str(ce.priority || asObj(fhirEncounter.priority).text || raw.priority)
      ? { priority: str(ce.priority || asObj(fhirEncounter.priority).text || raw.priority) }
      : {}),
    facilityCode,
    reason: str(ce.reason || firstObj(fhirEncounter.reasonCode).text || raw.referral_reason || raw.chief_complaint, 'iHOMIS Referral'),
    consultDate: str(ce.consultDate, today),
  };

  const observations: Record<string, unknown> = { date: str(co.date, today) };
  const vitalPairs: [string, unknown][] = [
    ['bpSystolic', co.bpSystolic ?? rawVitals.bp_systolic ?? raw.bp_systolic],
    ['bpDiastolic', co.bpDiastolic ?? rawVitals.bp_diastolic ?? raw.bp_diastolic],
    ['heartRate', co.heartRate ?? rawVitals.heart_rate ?? raw.heart_rate],
    ['temperature', co.temperature ?? rawVitals.temperature ?? raw.temperature],
    ['respiratoryRate', co.respiratoryRate ?? rawVitals.respiratory_rate ?? raw.respiratory_rate],
    ['spo2', co.spo2 ?? rawVitals.oxygen_saturation ?? raw.oxygen_saturation],
    ['weight', co.weight ?? rawVitals.weight_kg ?? raw.weight_kg],
    ['height', co.height ?? rawVitals.height_cm ?? raw.height_cm],
  ];
  for (const [k, v] of vitalPairs) {
    const n = pickVital(v);
    if (n !== undefined) observations[k] = n;
  }
  for (const obs of fhirObservations) {
    const code = str(firstObj(asObj(obs.code).coding).code);
    const key = LOINC_TO_VITAL[code];
    const n = pickVital(asObj(obs.valueQuantity).value);
    if (key && n !== undefined && observations[key] === undefined) {
      observations[key] = n;
    }
  }

  const coding0 = firstObj(asObj(fhirCondition.code).coding);
  const icd10Code = str(cd.icd10Code || coding0.code || raw.diagnosis_code);
  const condition = {
    icd10Code,
    ...(str(cd.display || coding0.display || raw.diagnosis_desc) ? { display: str(cd.display || coding0.display || raw.diagnosis_desc) } : {}),
    ...(str(cd.chiefComplaint || firstObj(fhirCondition.note).text || raw.chief_complaint)
      ? { chiefComplaint: str(cd.chiefComplaint || firstObj(fhirCondition.note).text || raw.chief_complaint) }
      : {}),
    clinicalStatus: str(cd.clinicalStatus || firstObj(asObj(fhirCondition.clinicalStatus).coding).code, 'active') || 'active',
  };

  return { patient, consent, encounter, observations, condition };
}

export function buildWahtermelonPayload(rawSource: unknown, options?: WahtermelonOptions): Record<string, unknown> {
  return normalizeWahtermelonPayload(null, rawSource, options);
}

/** Forward normalized Partner Dictionary payload to Wahtermelon's /api/v1/partner endpoints. */
export async function forwardToWahtermelon(
  transformedPayload: Record<string, unknown>,
  rawSource?: unknown,
  options?: WahtermelonOptions
): Promise<WahtermelonForwardResult> {
  const { partnerUrl, apiKey: envKey } = getWahtermelonConfig();
  const apiKey = (options?.partnerApiKey || envKey).trim();
  const steps: WahtermelonStepResult[] = [];
  const ids: WahtermelonForwardResult['ids'] = {};

  if (!apiKey) {
    return {
      success: false,
      target: 'WAHTERMELON',
      partnerUrl,
      steps,
      ids,
      error: 'WAHTERMELON_PARTNER_API_KEY is not set in ADAPT iPaaS environment.',
      errorCode: 'WAHTERMELON_KEY_MISSING',
    };
  }

  const normalized = normalizeWahtermelonPayload(transformedPayload, rawSource, options);
  const patientBody = normalized.patient as Record<string, unknown>;
  const consentBody = normalized.consent as Record<string, unknown>;
  const encounterRaw = normalized.encounter as Record<string, unknown>;
  const observationsBody = normalized.observations as Record<string, unknown>;
  const conditionBody = normalized.condition as Record<string, unknown>;

  // 1. POST /patients
  const pRes = await partnerFetch(partnerUrl, '/patients', apiKey, 'POST', patientBody);
  const patientId = pRes.ok ? extractId<string>(pRes.data, 'patientId') : undefined;
  steps.push({ step: 'POST /patients', ok: pRes.ok && Boolean(patientId), status: pRes.status, id: patientId, error: pRes.message, code: pRes.code });

  if (!pRes.ok || !patientId) {
    return {
      success: false,
      target: 'WAHTERMELON',
      partnerUrl,
      steps,
      ids,
      error: pRes.message || `Failed creating patient (HTTP ${pRes.status})`,
      errorCode: pRes.code,
    };
  }
  ids.patientId = patientId;

  // 2. POST /patients/{patientId}/consent
  const cRes = await partnerFetch(partnerUrl, `/patients/${encodeURIComponent(patientId)}/consent`, apiKey, 'POST', consentBody);
  steps.push({ step: 'POST /patients/{id}/consent', ok: cRes.ok, status: cRes.status, error: cRes.message, code: cRes.code });

  // 3. POST /encounters
  const eRes = await partnerFetch(partnerUrl, '/encounters', apiKey, 'POST', { patientId, ...encounterRaw });
  const encounterId = eRes.ok ? extractId<number>(eRes.data, 'encounterId') : undefined;
  steps.push({ step: 'POST /encounters', ok: eRes.ok, status: eRes.status, id: encounterId, error: eRes.message, code: eRes.code });
  if (encounterId !== undefined) ids.encounterId = encounterId;

  // 4. POST /observations (only if vitals exist besides `date`)
  if (Object.keys(observationsBody).length > 1) {
    const oRes = await partnerFetch(partnerUrl, '/observations', apiKey, 'POST', {
      patientId,
      ...(encounterId !== undefined ? { encounterId } : {}),
      ...observationsBody,
    });
    const observationId = oRes.ok ? extractId<string>(oRes.data, 'observationId') : undefined;
    steps.push({ step: 'POST /observations', ok: oRes.ok, status: oRes.status, id: observationId, error: oRes.message, code: oRes.code });
    if (observationId) ids.observationId = observationId;
  }

  // 5. POST /conditions (final diagnosis)
  const icd10Code = str(conditionBody.icd10Code);
  if (encounterId !== undefined && icd10Code) {
    const dxRes = await partnerFetch(partnerUrl, '/conditions', apiKey, 'POST', {
      encounterId,
      icd10Code,
      ...(conditionBody.chiefComplaint ? { chiefComplaint: conditionBody.chiefComplaint } : {}),
      clinicalStatus: conditionBody.clinicalStatus || 'active',
    });
    const conditionId = dxRes.ok ? extractId<number>(dxRes.data, 'conditionId') : undefined;
    steps.push({ step: 'POST /conditions', ok: dxRes.ok, status: dxRes.status, id: conditionId, error: dxRes.message, code: dxRes.code });
    if (conditionId !== undefined) ids.conditionId = conditionId;
  }

  const failedStep = steps.find((s) => !s.ok);
  return {
    success: !failedStep,
    target: 'WAHTERMELON',
    partnerUrl,
    steps,
    ids,
    error: failedStep?.error,
    errorCode: failedStep?.code,
  };
}
