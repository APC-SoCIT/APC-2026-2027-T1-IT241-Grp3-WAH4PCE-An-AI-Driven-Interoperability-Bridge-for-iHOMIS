/**
 * Wahtermelon Partner API (/api/v1/partner) adapter for ADAPT iPaaS.
 * Translates a validated PH Core FHIR R4 Bundle into sequential Partner API REST calls.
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
export async function checkWahtermelonStatus() {
  const { partnerUrl, apiKey } = getWahtermelonConfig();
  const configured = apiKey.length > 0;

  let connection: Record<string, unknown> = { ok: false };
  let health: Record<string, unknown> = { ok: false };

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

  return { partnerUrl, configured, connection, health };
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

/** Forward a FHIR R4 Bundle produced by ADAPT iPaaS to Wahtermelon's Partner API. */
export async function forwardToWahtermelon(
  fhirBundle: Record<string, unknown>,
  rawSource?: unknown,
  options?: WahtermelonOptions
): Promise<WahtermelonForwardResult> {
  const { partnerUrl, apiKey, facilityCode: envFacility } = getWahtermelonConfig();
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

  const raw = asObj(rawSource);
  const entries = Array.isArray(fhirBundle.entry) ? fhirBundle.entry : [];
  const resources = entries.map((e) => asObj(asObj(e).resource));
  const patientRes = resources.find((r) => r.resourceType === 'Patient') || {};
  const encounterRes = resources.find((r) => r.resourceType === 'Encounter') || {};
  const conditionRes = resources.find((r) => r.resourceType === 'Condition') || {};
  const observationResList = resources.filter((r) => r.resourceType === 'Observation');

  const name0 = asObj(Array.isArray(patientRes.name) ? patientRes.name[0] : undefined);
  const givenArr = Array.isArray(name0.given) ? name0.given : [];
  const suffixArr = Array.isArray(name0.suffix) ? name0.suffix : [];
  const identifiers = Array.isArray(patientRes.identifier) ? patientRes.identifier.map(asObj) : [];
  const philHealthIdent = identifiers.find((id) => str(id.system).toLowerCase().includes('philhealth')) || identifiers[0] || {};
  const telecom0 = asObj(Array.isArray(patientRes.telecom) ? patientRes.telecom[0] : undefined);
  const addr0 = asObj(Array.isArray(patientRes.address) ? patientRes.address[0] : undefined);
  const addrLines = Array.isArray(addr0.line) ? addr0.line : [];

  const rawGender = str(patientRes.gender || raw.sex, 'M').toUpperCase();
  const gender = rawGender.startsWith('F') ? 'F' : 'M';
  const rawCivil = str(raw.civil_status, 'S').toUpperCase();
  const facilityCode = str(options?.facilityCode || raw.referring_facility_code, envFacility) || envFacility;
  const barangayCode = str(options?.barangayCode || raw.barangay_code, DEFAULT_BARANGAY_CODE) || DEFAULT_BARANGAY_CODE;
  const today = new Date().toISOString().slice(0, 10);

  // 1. POST /patients
  const patientBody = {
    givenName: str(givenArr[0] || raw.patient_fname, 'Unknown'),
    middleName: str(givenArr[1] || raw.patient_mname) || null,
    familyName: str(name0.family || raw.patient_lname, 'Unknown'),
    suffix: str(suffixArr[0] || raw.patient_suffix) || 'NA',
    birthDate: str(patientRes.birthDate || raw.dob, '1990-01-01'),
    gender,
    philHealthId: str(philHealthIdent.value || raw.philhealth_no),
    phoneNumber: str(telecom0.value || raw.contact_no),
    civilStatus: CIVIL_STATUS_MAP[rawCivil] || 'SNGL',
    address: {
      street: str(addrLines[0] || raw.address_street, 'N/A'),
      barangayCode,
    },
    facilityCode,
  };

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
  const cRes = await partnerFetch(partnerUrl, `/patients/${encodeURIComponent(patientId)}/consent`, apiKey, 'POST', {
    consentSigned: true,
    consentFormReference: str(options?.consentFormReference, 'https://adapt-ipaas.local/consent/ra10173'),
  });
  steps.push({ step: 'POST /patients/{id}/consent', ok: cRes.ok, status: cRes.status, error: cRes.message, code: cRes.code });

  // 3. POST /encounters
  const encClassCode = str(options?.encounterClass || asObj(encounterRes.class).code, 'cn');
  const encounterBody = {
    patientId,
    class: encClassCode === 'AMB' ? 'cn' : encClassCode.toLowerCase(),
    priority: str(asObj(encounterRes.priority).text || raw.priority) || undefined,
    facilityCode,
    reason: str(asObj(Array.isArray(encounterRes.reasonCode) ? encounterRes.reasonCode[0] : undefined).text || raw.referral_reason || raw.chief_complaint, 'iHOMIS Referral'),
    consultDate: today,
  };

  const eRes = await partnerFetch(partnerUrl, '/encounters', apiKey, 'POST', encounterBody);
  const encounterId = eRes.ok ? extractId<number>(eRes.data, 'encounterId') : undefined;
  steps.push({ step: 'POST /encounters', ok: eRes.ok, status: eRes.status, id: encounterId, error: eRes.message, code: eRes.code });
  if (encounterId !== undefined) ids.encounterId = encounterId;

  // 4. POST /observations (vitals from FHIR Observations or raw vitals)
  const vitalsBody: Record<string, unknown> = { patientId, date: today };
  if (encounterId !== undefined) vitalsBody.encounterId = encounterId;

  let vitalCount = 0;
  for (const obs of observationResList) {
    const code = str(firstObj(asObj(obs.code).coding).code);
    const key = LOINC_TO_VITAL[code];
    const num = Number(asObj(obs.valueQuantity).value);
    if (key && Number.isFinite(num) && num > 0) {
      vitalsBody[key] = num;
      vitalCount++;
    }
  }

  if (vitalCount > 0) {
    const oRes = await partnerFetch(partnerUrl, '/observations', apiKey, 'POST', vitalsBody);
    const observationId = oRes.ok ? extractId<string>(oRes.data, 'observationId') : undefined;
    steps.push({ step: 'POST /observations', ok: oRes.ok, status: oRes.status, id: observationId, error: oRes.message, code: oRes.code });
    if (observationId) ids.observationId = observationId;
  }

  // 5. POST /conditions (final diagnosis)
  const coding0 = firstObj(asObj(conditionRes.code).coding);
  const icd10Code = str(coding0.code || raw.diagnosis_code);
  if (encounterId !== undefined && icd10Code) {
    const note0 = firstObj(conditionRes.note);
    const condStatus = str(firstObj(asObj(conditionRes.clinicalStatus).coding).code, 'active') || 'active';
    const dxRes = await partnerFetch(partnerUrl, '/conditions', apiKey, 'POST', {
      encounterId,
      icd10Code,
      chiefComplaint: str(note0.text || raw.chief_complaint) || undefined,
      clinicalStatus: condStatus,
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
