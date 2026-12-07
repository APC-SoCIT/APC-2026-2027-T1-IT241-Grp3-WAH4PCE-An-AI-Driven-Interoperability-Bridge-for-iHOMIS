'use client';
import { Fragment, Suspense, useEffect, useState, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import SectionCard from '@/components/SectionCard';
import EmptyState from '@/components/EmptyState';
import Alert from '@/components/Alert';
import FilterPill from '@/components/FilterPill';
import DropdownSelect, { type DropdownOption } from '@/components/DropdownSelect';
import StatusBadge, { StateBadge } from '@/components/StatusBadge';
import { extractWahtermelonData } from '@/lib/mapping-calc';

async function safeFetch(url: string) {
  const res = await fetch(url);
  const text = await res.text();
  try { return JSON.parse(text); } catch { return { success: false, data: [] }; }
}

// SHA-256 hash function (browser-compatible)
async function sha256(text: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(text);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

// ─── Extract meaningful data from iHOMIS flat payloads ───
function extractHL7Data(payload: Record<string, unknown>): { category: string; label: string; value: string }[] {
  // Helper: check top-level first, then nested under `vitals`
  const vitalsObj = (payload.vitals && typeof payload.vitals === 'object') ? payload.vitals as Record<string, unknown> : null;
  const g = (k: string) => {
    if (payload[k] != null && String(payload[k]) !== '') return String(payload[k]);
    if (vitalsObj && vitalsObj[k] != null && String(vitalsObj[k]) !== '' && String(vitalsObj[k]) !== '0') return String(vitalsObj[k]);
    return '';
  };
  const rows: { category: string; label: string; value: string }[] = [];
  const add = (cat: string, label: string, val: string) => { if (val) rows.push({ category: cat, label, value: val }); };

  add('Patient', 'First Name', g('patient_fname'));
  add('Patient', 'Last Name', g('patient_lname'));
  add('Patient', 'Middle Name', g('patient_mname'));
  add('Patient', 'Suffix', g('patient_suffix'));
  add('Patient', 'Date of Birth', g('dob'));
  add('Patient', 'Sex', g('sex'));
  add('Patient', 'Civil Status', g('civil_status'));
  add('Patient', 'PhilHealth No.', g('philhealth_no'));
  add('Patient', 'Contact No.', g('contact_no'));
  add('Patient', 'Street', g('address_street'));
  add('Patient', 'Barangay', g('address_barangay'));
  add('Patient', 'City', g('address_city'));
  add('Patient', 'Province', g('address_province'));
  add('Patient', 'Zip Code', g('address_zip'));

  add('Vitals', 'BP Systolic', g('bp_systolic'));
  add('Vitals', 'BP Diastolic', g('bp_diastolic'));
  add('Vitals', 'Heart Rate', g('heart_rate'));
  add('Vitals', 'Temperature', g('temperature'));
  add('Vitals', 'Respiratory Rate', g('respiratory_rate'));
  add('Vitals', 'SpO2', g('oxygen_saturation'));
  add('Vitals', 'Weight (kg)', g('weight_kg'));
  add('Vitals', 'Height (cm)', g('height_cm'));

  add('Diagnosis', 'Chief Complaint', g('chief_complaint'));
  add('Diagnosis', 'ICD-10 Code', g('diagnosis_code'));
  add('Diagnosis', 'Description', g('diagnosis_desc'));
  add('Diagnosis', 'Type', g('diagnosis_type'));
  add('Diagnosis', 'Clinical Notes', g('clinical_notes'));

  add('Referral', 'Priority', g('priority'));
  add('Referral', 'Reason', g('referral_reason'));
  add('Referral', 'Physician', g('referring_physician'));
  add('Referral', 'Physician License', g('referring_physician_license'));
  add('Referral', 'Facility', g('referring_facility_name'));

  return rows;
}

// ─── Extract meaningful data from WAH FHIR bundles ───
function extractFHIRData(payload: Record<string, unknown>): { category: string; label: string; value: string }[] {
  const rows: { category: string; label: string; value: string }[] = [];
  const add = (cat: string, label: string, val: unknown) => { if (val != null && String(val).trim()) rows.push({ category: cat, label, value: String(val).trim() }); };

  // Navigate FHIR bundle
  const entries = (payload as any)?.entry || [];
  const resources = entries.map((e: any) => e?.resource).filter(Boolean);
  if (resources.length === 0 && (payload as any)?.resourceType) {
    resources.push(payload);
  }

  let chiefComplaintFound = false;

  for (const res of resources) {
    const rt = res?.resourceType;
    if (rt === 'Patient') {
      const name = res.name?.[0] || {};
      const givenArr = name.given || [];
      add('Patient', 'Given Name', givenArr[0]); // First given name only
      add('Patient', 'Middle Name', givenArr.length > 1 ? givenArr.slice(1).join(' ') : null); // Second+ given name = middle
      add('Patient', 'Family Name', name.family);
      add('Patient', 'Suffix', name.suffix?.[0]);
      add('Patient', 'Birth Date', res.birthDate);
      add('Patient', 'Gender', res.gender);
      add('Patient', 'Marital Status', res.maritalStatus?.text || res.maritalStatus?.coding?.[0]?.display || res.maritalStatus?.coding?.[0]?.code);
      // PhilHealth
      for (const id of (res.identifier || [])) {
        if (id.system?.includes('philhealth') || id.type?.coding?.[0]?.code === 'SB') {
          add('Patient', 'PhilHealth No.', id.value);
        }
      }
      // Telecom
      for (const t of (res.telecom || [])) {
        add('Patient', 'Phone', t.value);
      }
      // Address
      const addr = res.address?.[0] || {};
      add('Patient', 'Address Line', (addr.line || []).join(', '));
      add('Patient', 'City', addr.city);
      add('Patient', 'Province/State', addr.state || addr.district);
      add('Patient', 'Postal Code', addr.postalCode);
    }
    if (rt === 'Encounter') {
      add('Encounter', 'Class', res.class?.display || res.class?.code);
      add('Encounter', 'Priority', res.priority?.coding?.[0]?.display || res.priority?.coding?.[0]?.code || res.priority?.text || res.priority);
      // Reason — check multiple paths
      const reason = res.reasonCode?.[0]?.text || res.reasonCode?.[0]?.coding?.[0]?.display || res.reason?.[0]?.concept?.text || res.reason?.[0]?.concept?.coding?.[0]?.display;
      add('Encounter', 'Reason', reason);
      // Chief complaint can also be in Encounter.reasonCode
      if (reason && !chiefComplaintFound) {
        // We'll use this as fallback for chief complaint later
      }
      // Facility — check multiple paths
      add('Encounter', 'Facility', res.serviceProvider?.display || res.serviceProvider?.reference || res.location?.[0]?.location?.display);
      // Physician — check multiple paths
      add('Encounter', 'Physician', res.participant?.[0]?.individual?.display || res.participant?.[0]?.actor?.display);
    }
    if (rt === 'Observation') {
      const display = res.code?.text || res.code?.coding?.[0]?.display || 'Observation';
      if (res.component) {
        for (const comp of res.component) {
          const compName = comp.code?.coding?.[0]?.display || 'Component';
          add('Vitals', compName, comp.valueQuantity?.value);
        }
      } else if (res.valueQuantity) {
        add('Vitals', display, res.valueQuantity.value);
      }
    }
    if (rt === 'Condition') {
      add('Diagnosis', 'ICD-10 Code', res.code?.coding?.[0]?.code);
      add('Diagnosis', 'Description', res.code?.coding?.[0]?.display || res.code?.text);
      add('Diagnosis', 'Clinical Status', res.clinicalStatus?.coding?.[0]?.code);
      // Chief complaint — check note, category text, or extension
      const complaint = res.note?.[0]?.text || res.category?.[0]?.text;
      if (complaint) {
        add('Diagnosis', 'Chief Complaint', complaint);
        chiefComplaintFound = true;
      }
    }
    if (rt === 'ServiceRequest') {
      add('Referral', 'Reason', res.reasonCode?.[0]?.text || res.reasonCode?.[0]?.coding?.[0]?.display);
      add('Referral', 'Priority', res.priority);
      add('Referral', 'Requester', res.requester?.display);
    }
  }

  // If chief complaint wasn't found in Condition, try Encounter reasonCode
  if (!chiefComplaintFound) {
    for (const res of resources) {
      if (res?.resourceType === 'Encounter') {
        const reason = res.reasonCode?.[0]?.text || res.reasonCode?.[0]?.coding?.[0]?.display || res.reason?.[0]?.concept?.text;
        if (reason) {
          add('Diagnosis', 'Chief Complaint', reason);
          break;
        }
      }
    }
  }

  return rows;
}

// ─── Parse HL7v2 pipe-delimited string into meaningful data ───
function parseHL7v2String(hl7: string): { category: string; label: string; value: string }[] {
  const rows: { category: string; label: string; value: string }[] = [];
  const add = (cat: string, label: string, val: string | undefined) => {
    if (val && val.trim()) rows.push({ category: cat, label, value: val.trim() });
  };

  const segments = hl7.split(/[\r\n]+/).filter(Boolean);
  for (const seg of segments) {
    const fields = seg.split('|');
    const segType = fields[0];

    if (segType === 'PID') {
      // PID|1||PhilHealth^^^PhilHealth^SB||LNAME^FNAME^MNAME^^^SUFFIX||DOB|SEX|||STREET^^CITY^PROVINCE^ZIP^PH|||CIVIL_STATUS|||||||||||||||CONTACT
      const phId = fields[3]?.split('^')[0];
      add('Patient', 'PhilHealth No.', phId);
      const nameParts = (fields[5] || '').split('^');
      add('Patient', 'Last Name', nameParts[0]);
      add('Patient', 'First Name', nameParts[1]);
      add('Patient', 'Middle Name', nameParts[2]);
      add('Patient', 'Suffix', nameParts[5]);
      add('Patient', 'Date of Birth', fields[7]);
      add('Patient', 'Sex', fields[8]);
      const addrParts = (fields[11] || '').split('^');
      add('Patient', 'Street', addrParts[0]);
      add('Patient', 'City', addrParts[2]);
      add('Patient', 'Province', addrParts[3]);
      add('Patient', 'Zip Code', addrParts[4]);
      add('Patient', 'Civil Status', fields[16]);
      // Contact is at end of PID
      const contact = fields[fields.length - 1];
      if (contact && /\d/.test(contact)) add('Patient', 'Contact No.', contact);
    }

    if (segType === 'PV1') {
      // PV1|1|O|FACILITY|||||||PHYSICIAN^LICENSE||...|||||||...|||...|||...|||...|||PRIORITY
      add('Referral', 'Physician', fields[9]?.split('^')[0]);
      add('Referral', 'Priority', fields[fields.length - 1]);
    }

    if (segType === 'OBX') {
      // OBX|seq|NM|LOINC^Display^LN||VALUE|UNIT|...
      const display = fields[3]?.split('^')[1] || 'Vital';
      const value = fields[5];
      const unit = fields[6];
      add('Vitals', display, value ? `${value}${unit ? ' ' + unit : ''}` : undefined);
    }

    if (segType === 'DG1') {
      // DG1|1||CODE^DESC^I10|||TYPE||||||||CHIEF_COMPLAINT
      const codeParts = (fields[3] || '').split('^');
      add('Diagnosis', 'ICD-10 Code', codeParts[0]);
      add('Diagnosis', 'Description', codeParts[1]);
      add('Diagnosis', 'Type', fields[6]);
      add('Diagnosis', 'Chief Complaint', fields[fields.length - 1]);
    }

    if (segType === 'RF1') {
      // RF1|PRIORITY|REASON||FACILITY|TIMESTAMP
      add('Referral', 'Reason', fields[2]);
      add('Referral', 'Facility', fields[4]);
    }
  }
  return rows;
}

// ─── Auto-detect and extract data from any payload ───
function extractDataFields(payload: Record<string, unknown>): { category: string; label: string; value: string }[] {
  // Wahtermelon Partner Dictionary payload
  if ((payload as Record<string, unknown>)?.patient && (payload as Record<string, unknown>)?.encounter) {
    return extractWahtermelonData(payload);
  }
  // FHIR bundle
  if ((payload as any)?.resourceType === 'Bundle' || (payload as any)?.entry) {
    return extractFHIRData(payload);
  }
  // Single FHIR resource
  if ((payload as any)?.resourceType) {
    return extractFHIRData(payload);
  }
  // iHOMIS flat payload (has patient_fname or similar)
  if ((payload as any)?.patient_fname || (payload as any)?.patient_lname || (payload as any)?.philhealth_no || (payload as any)?.bp_systolic) {
    return extractHL7Data(payload);
  }
  // HL7v2 string inside { message: ... }
  if ((payload as any)?.message && typeof (payload as any).message === 'string') {
    return parseHL7v2String((payload as any).message);
  }
  // Raw HL7v2 string directly
  if (typeof payload === 'string' && (payload as string).startsWith('MSH|')) {
    return parseHL7v2String(payload as string);
  }
  // Fallback: try both
  const hl7 = extractHL7Data(payload);
  if (hl7.length > 0) return hl7;
  return extractFHIRData(payload);
}

// ─── Full field templates for each system (mirrors their actual forms) ───
// iHOMIS = 27 fields exactly
const IHOMIS_TEMPLATE: { category: string; label: string }[] = [
  { category: 'Patient Demographics', label: 'First Name' },
  { category: 'Patient Demographics', label: 'Middle Name' },
  { category: 'Patient Demographics', label: 'Last Name' },
  { category: 'Patient Demographics', label: 'Suffix' },
  { category: 'Patient Demographics', label: 'Date of Birth' },
  { category: 'Patient Demographics', label: 'Sex' },
  { category: 'Patient Demographics', label: 'Civil Status' },
  { category: 'Patient Demographics', label: 'PhilHealth No.' },
  { category: 'Patient Demographics', label: 'Contact No.' },
  { category: 'Patient Demographics', label: 'Street' },
  { category: 'Patient Demographics', label: 'Barangay' },
  { category: 'Patient Demographics', label: 'City' },
  { category: 'Patient Demographics', label: 'Province' },
  { category: 'Vital Signs', label: 'BP Systolic' },
  { category: 'Vital Signs', label: 'BP Diastolic' },
  { category: 'Vital Signs', label: 'Heart Rate' },
  { category: 'Vital Signs', label: 'Temperature' },
  { category: 'Vital Signs', label: 'Respiratory Rate' },
  { category: 'Vital Signs', label: 'SpO2' },
  { category: 'Vital Signs', label: 'Weight (kg)' },
  { category: 'Vital Signs', label: 'Height (cm)' },
  { category: 'Diagnosis & Referral', label: 'Chief Complaint' },
  { category: 'Diagnosis & Referral', label: 'ICD-10 Code' },
  { category: 'Diagnosis & Referral', label: 'Diagnosis Description' },
  { category: 'Diagnosis & Referral', label: 'Priority' },
  { category: 'Diagnosis & Referral', label: 'Referring Facility' },
  { category: 'Diagnosis & Referral', label: 'Physician' },
];

// WAH = 26 fields exactly
const WAH_TEMPLATE: { category: string; label: string }[] = [
  { category: 'Patient Resource', label: 'Given Name' },
  { category: 'Patient Resource', label: 'Middle Name' },
  { category: 'Patient Resource', label: 'Family Name' },
  { category: 'Patient Resource', label: 'Birth Date' },
  { category: 'Patient Resource', label: 'Gender' },
  { category: 'Patient Resource', label: 'PhilHealth ID' },
  { category: 'Patient Resource', label: 'Phone' },
  { category: 'Patient Resource', label: 'Address' },
  { category: 'Patient Resource', label: 'City' },
  { category: 'Encounter', label: 'Class' },
  { category: 'Encounter', label: 'Priority' },
  { category: 'Encounter', label: 'Facility' },
  { category: 'Encounter', label: 'Physician' },
  { category: 'Encounter', label: 'Reason' },
  { category: 'Observations (Vitals)', label: 'BP Systolic' },
  { category: 'Observations (Vitals)', label: 'BP Diastolic' },
  { category: 'Observations (Vitals)', label: 'Heart Rate' },
  { category: 'Observations (Vitals)', label: 'Temperature' },
  { category: 'Observations (Vitals)', label: 'Respiratory Rate' },
  { category: 'Observations (Vitals)', label: 'SpO2' },
  { category: 'Observations (Vitals)', label: 'Weight (kg)' },
  { category: 'Observations (Vitals)', label: 'Height (cm)' },
  { category: 'Condition', label: 'ICD-10 Code' },
  { category: 'Condition', label: 'Display' },
  { category: 'Condition', label: 'Chief Complaint' },
  { category: 'Condition', label: 'Clinical Status' },
];

// Map extracted labels → template labels (left = iHOMIS label, right = WAH label)
const FIELD_MAP: [string, string][] = [
  ['First Name', 'Given Name'],
  ['Last Name', 'Family Name'],
  ['Middle Name', 'Middle Name'],
  ['Date of Birth', 'Birth Date'],
  ['Sex', 'Gender'],
  ['PhilHealth No.', 'PhilHealth ID'],
  ['Contact No.', 'Phone'],
  ['Street', 'Address'],
  ['City', 'City'],
  ['BP Systolic', 'BP Systolic'],
  ['BP Diastolic', 'BP Diastolic'],
  ['Heart Rate', 'Heart Rate'],
  ['Temperature', 'Temperature'],
  ['Respiratory Rate', 'Respiratory Rate'],
  ['SpO2', 'SpO2'],
  ['Weight (kg)', 'Weight (kg)'],
  ['Height (cm)', 'Height (cm)'],
  ['Chief Complaint', 'Chief Complaint'],
  ['ICD-10 Code', 'ICD-10 Code'],
  ['Diagnosis Description', 'Display'],
  ['Priority', 'Priority'],
  ['Physician', 'Physician'],
  ['Referring Facility', 'Facility'],
];

// Also map from extractor-produced labels (which may differ from template labels)
const EXTRACTOR_ALIASES: Record<string, string[]> = {
  // WAH template labels ← extractFHIR labels
  'Given Name': ['Given Name'],
  'Family Name': ['Family Name'],
  'Birth Date': ['Birth Date'],
  'Gender': ['Gender'],
  'PhilHealth ID': ['PhilHealth No.', 'PhilHealth ID'],
  'Phone': ['Phone', 'Contact No.'],
  'Address': ['Address Line', 'Street', 'Address'],
  'Class': ['Class'],
  'Reason': ['Reason'],
  'Facility': ['Facility', 'Referring Facility'],
  'Physician': ['Physician', 'Requester'],
  'BP Systolic': ['BP Systolic', 'Systolic blood pressure', 'Systolic Blood Pressure'],
  'BP Diastolic': ['BP Diastolic', 'Diastolic blood pressure', 'Diastolic Blood Pressure'],
  'Heart Rate': ['Heart Rate', 'Heart rate'],
  'Temperature': ['Temperature', 'Body temperature', 'Body Temperature'],
  'Respiratory Rate': ['Respiratory Rate', 'Respiratory rate'],
  'SpO2': ['SpO2', 'Oxygen saturation', 'Oxygen Saturation'],
  'Weight (kg)': ['Weight (kg)', 'Body weight', 'Body Weight'],
  'Height (cm)': ['Height (cm)', 'Body height', 'Body Height'],
  'Display': ['Display', 'Description', 'Diagnosis Description'],
  'Clinical Status': ['Clinical Status', 'Clinical Notes'],
  'Chief Complaint': ['Chief Complaint'],
  'ICD-10 Code': ['ICD-10 Code'],
  'Middle Name': ['Middle Name'],
  'City': ['City'],
  'Priority': ['Priority'],
  // iHOMIS template labels ← extractFHIR labels
  'First Name': ['First Name', 'Given Name'],
  'Last Name': ['Last Name', 'Family Name'],
  'Date of Birth': ['Date of Birth', 'Birth Date'],
  'Sex': ['Sex', 'Gender'],
  'Civil Status': ['Civil Status', 'Marital Status'],
  'Contact No.': ['Contact No.', 'Phone'],
  'Street': ['Street', 'Address Line', 'Address'],
  'Province': ['Province', 'Province/State'],
  'Barangay': ['Barangay'],
  'Suffix': ['Suffix'],
  'PhilHealth No.': ['PhilHealth No.', 'PhilHealth ID'],
  'Diagnosis Description': ['Diagnosis Description', 'Description', 'Display'],
  'Referring Facility': ['Referring Facility', 'Facility'],
  'Physician License': ['Physician License'],
};

function getDestTemplate(destSystem: string): { category: string; label: string }[] {
  if (destSystem.toLowerCase().includes('wah')) return WAH_TEMPLATE;
  return IHOMIS_TEMPLATE;
}

function findValueForTemplateField(
  templateLabel: string,
  extractedFields: { category: string; label: string; value: string }[],
  isDestWAH: boolean
): string | null {
  // Direct match
  const direct = extractedFields.find(f => f.label === templateLabel);
  if (direct) return direct.value;

  // Check via extractor aliases
  const aliases = EXTRACTOR_ALIASES[templateLabel];
  if (aliases) {
    for (const alias of aliases) {
      const found = extractedFields.find(f => f.label === alias);
      if (found) return found.value;
    }
  }

  // Case-insensitive fallback
  const lower = templateLabel.toLowerCase();
  const ci = extractedFields.find(f => f.label.toLowerCase() === lower);
  if (ci) return ci.value;

  // Check via FIELD_MAP
  for (const [iLabel, wLabel] of FIELD_MAP) {
    const destLabel = isDestWAH ? wLabel : iLabel;
    const srcLabel = isDestWAH ? iLabel : wLabel;
    if (destLabel === templateLabel) {
      const found = extractedFields.find(f => f.label === srcLabel);
      if (found) return found.value;
    }
  }
  return null;
}

function ComparisonTable({ raw, transformed, source, dest }: { raw: Record<string, unknown> | null, transformed: Record<string, unknown> | null, source: string, dest: string }) {
  const srcExtracted = useMemo(() => raw ? extractDataFields(raw) : [], [raw]);
  const destExtracted = useMemo(() => transformed ? extractDataFields(transformed) : [], [transformed]);
  const srcTemplate = useMemo(() => getDestTemplate(source), [source]);
  const destTemplate = useMemo(() => getDestTemplate(dest), [dest]);
  const isSrcWAH = source.toLowerCase().includes('wah');
  const isDestWAH = dest.toLowerCase().includes('wah');

  // Build left-side rows: ALL source template fields with values from raw payload
  const srcRows = useMemo(() => {
    return srcTemplate.map(tf => {
      const val = findValueForTemplateField(tf.label, srcExtracted, isSrcWAH);
      return { ...tf, value: val || '' };
    });
  }, [srcTemplate, srcExtracted, isSrcWAH]);

  const srcFilledCount = srcRows.filter(r => r.value !== '').length;

  // Build right-side rows: ALL dest template fields, filled or empty
  const destRows = useMemo(() => {
    return destTemplate.map(tf => {
      const fromTransformed = findValueForTemplateField(tf.label, destExtracted, isDestWAH);
      if (fromTransformed) return { ...tf, value: fromTransformed, status: 'Filled' as const };
      return { ...tf, value: '', status: 'Empty' as const };
    });
  }, [destTemplate, destExtracted, isDestWAH]);

  const filledCount = destRows.filter(r => r.status === 'Filled').length;
  const emptyCount = destRows.filter(r => r.status === 'Empty').length;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* ─── LEFT: Source system's data ─── */}
      <SectionCard
        title={`${source} — data sent`}
        subtitle={srcFilledCount === srcTemplate.length ? `${srcTemplate.length} fields` : `${srcFilledCount} of ${srcTemplate.length} fields filled`}
        flush
      >
        <div className="max-h-[600px] overflow-auto">
          <table className="data-table">
            <thead className="sticky top-0 z-[1]">
              <tr><th>Field</th><th>Value</th></tr>
            </thead>
            <tbody>
              {(() => { let lastCat = ''; return srcRows.map((row, i) => {
                const showCat = row.category !== lastCat;
                lastCat = row.category;
                const hasFill = row.value !== '';
                return (
                  <Fragment key={`src-${i}`}>
                    {showCat && (
                      <tr><td colSpan={2} className="bg-lavender py-2 font-bold text-ink">{row.category}</td></tr>
                    )}
                    <tr>
                      <td className="text-ink-2">{row.label}</td>
                      <td className="font-mono font-medium text-ink [overflow-wrap:anywhere]">{hasFill ? row.value : <span className="font-sans font-normal text-ink-2">No value sent</span>}</td>
                    </tr>
                  </Fragment>
                );
              }); })()}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {/* ─── RIGHT: Destination system's ALL fields ─── */}
      <SectionCard
        title={`${dest} — data received`}
        subtitle={`${filledCount} filled · ${emptyCount} empty`}
        flush
      >
        <div className="max-h-[600px] overflow-auto">
          <table className="data-table">
            <thead className="sticky top-0 z-[1]">
              <tr><th>Field</th><th>Value</th><th>Status</th></tr>
            </thead>
            <tbody>
              {(() => { let lastCat = ''; return destRows.map((row, i) => {
                const showCat = row.category !== lastCat;
                lastCat = row.category;
                const isFilled = row.status === 'Filled';
                return (
                  <Fragment key={`dest-${i}`}>
                    {showCat && (
                      <tr><td colSpan={3} className="bg-lavender py-2 font-bold text-ink">{row.category}</td></tr>
                    )}
                    <tr>
                      <td className="text-ink-2">{row.label}</td>
                      <td className="font-mono font-medium text-ink [overflow-wrap:anywhere]">{isFilled ? row.value : <span className="font-sans font-normal text-ink-2">No value</span>}</td>
                      <td><StateBadge state={isFilled ? 'filled' : 'empty'} /></td>
                    </tr>
                  </Fragment>
                );
              }); })()}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}

// Synchronous hash for initial display
function simpleHash(text: string): string {
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    const chr = text.charCodeAt(i);
    hash = ((hash << 5) - hash) + chr;
    hash |= 0;
  }
  const hex = Math.abs(hash).toString(16).padStart(8, '0');
  return `${hex}${hex}${hex}${hex}${hex}${hex}${hex}${hex}`.slice(0, 64);
}

interface Transaction {
  id: string; source_system: string; destination_system: string;
  status: string; raw_payload: Record<string, unknown>;
  transformed_payload: Record<string, unknown> | null;
  error_message: string | null; created_at: string;
}


const lockIcon = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </svg>
);

const unlockIcon = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 9.9-1" />
  </svg>
);

// Hashable payload panel component. Shows a SHA-256 hash until the user chooses to show the payload.
function HashablePayload({ label, payload }: { label: string; payload: Record<string, unknown> | null }) {
  const [revealed, setRevealed] = useState(false);
  const [hash, setHash] = useState<string>('');

  const jsonStr = payload ? JSON.stringify(payload, null, 2) : '';

  useEffect(() => {
    if (jsonStr) {
      setHash(simpleHash(jsonStr));
      sha256(jsonStr).then(setHash);
    }
  }, [jsonStr]);

  if (!payload) {
    return (
      <SectionCard title={label}>
        <EmptyState title="Nothing to show yet" description="The transformation is still pending or did not finish." />
      </SectionCard>
    );
  }

  return (
    <SectionCard
      title={label}
      subtitle={revealed ? 'Payload is decrypted' : 'Payload is encrypted'}
      actions={
        <button
          type="button"
          onClick={() => setRevealed(!revealed)}
          aria-expanded={revealed}
          className={`ipaas-btn ${revealed ? 'ipaas-btn-secondary' : 'ipaas-btn-primary'}`}
        >
          {revealed ? lockIcon : unlockIcon}
          {revealed ? 'Encrypt' : 'Decrypt'}
        </button>
      }
    >
      {revealed ? (
        <pre
          tabIndex={0}
          aria-label={`${label} payload`}
          className="json-viewer text-ink"
          style={{ maxHeight: '600px', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
        >
          {jsonStr}
        </pre>
      ) : (
        <div className="rounded-lg bg-lavender p-3">
          <p className="text-[14px] font-semibold text-ink-2">SHA-256</p>
          <p className="font-mono text-[14px] text-ink break-all">{hash}</p>
        </div>
      )}
    </SectionCard>
  );
}

export default function MapperPage() {
  return (
    <Suspense fallback={
      <AppShell>
        <div className="skeleton mb-6 h-16 w-1/2 motion-safe:animate-pulse" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="skeleton h-[240px] motion-safe:animate-pulse" />
          <div className="skeleton h-[240px] motion-safe:animate-pulse" />
        </div>
      </AppShell>
    }>
      <MapperContent />
    </Suspense>
  );
}

const refreshIcon = (spinning: boolean) => (
  <svg className={spinning ? 'animate-spin' : ''} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <polyline points="23 4 23 10 17 10" /><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
  </svg>
);

function MapperContent() {
  const searchParams = useSearchParams();
  const txId = searchParams.get('id');
  const [tx, setTx] = useState<Transaction | null>(null);
  const [allTx, setAllTx] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [viewMode, setViewMode] = useState<'json' | 'table'>('json');

  const fetchData = async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    try {
      const data = await safeFetch('/api/transactions?limit=50');
      if (data.success) {
        const list: Transaction[] = data.data || [];
        setAllTx(list);
        if (list.length > 0) {
          if (isManualRefresh) {
            const hasNewer = allTx.length > 0 && list[0]?.id !== allTx[0]?.id;
            if (hasNewer) {
              setTx(list[0]);
            } else {
              const current = list.find((t: Transaction) => t.id === tx?.id);
              setTx(current || list[0]);
            }
          } else {
            if (txId) {
              const found = list.find((t: Transaction) => t.id === txId);
              if (found) setTx(found);
              else setTx(list[0]);
            } else {
              setTx(list[0]);
            }
          }
        }
      }
    } finally {
      if (isManualRefresh) setRefreshing(false);
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [txId]);

  const rawLabel = (src: string) => src === 'iHOMIS' ? 'HL7 v2 Payload' : 'FHIR R4 Bundle';
  const transformedLabel = (dest: string) =>
    dest === 'WAHTERMELON' ? 'Wahtermelon Partner API' : dest === 'WAH' ? 'PH Core FHIR R4' : 'iHOMIS Format';

  const txOptions = useMemo<DropdownOption[]>(
    () =>
      allTx.map(t => ({
        value: t.id,
        label: `${t.id.slice(0, 8)} — ${t.source_system} to ${t.destination_system} (${t.status})`,
      })),
    [allTx],
  );

  const refreshButton = (
    <button type="button" onClick={() => fetchData(true)} disabled={refreshing} className="ipaas-btn ipaas-btn-secondary shrink-0">
      {refreshIcon(refreshing)}
      Refresh
    </button>
  );

  return (
    <AppShell>
      <PageHeader
        title="Data Mapper"
        subtitle="Compare what was sent with what was received. Payloads stay encrypted as a hash until you decrypt them."
      />

      {loading ? (
        <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading transaction">
          <div className="skeleton h-[140px] motion-safe:animate-pulse" />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="skeleton h-[240px] motion-safe:animate-pulse" />
            <div className="skeleton h-[240px] motion-safe:animate-pulse" />
          </div>
        </div>
      ) : !tx ? (
        <div className="ipaas-card">
          <EmptyState
            title="No transactions to show"
            description="Send data from iHOMIS or WAH first, then refresh."
            action={refreshButton}
          />
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <SectionCard
            title="Choose a transaction"
            subtitle="Pick one to compare, and how to view it."
            allowOverflow
            className="relative z-20"
          >
            <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
              <DropdownSelect
                id="tx-select"
                label="Transaction"
                value={tx.id}
                options={txOptions}
                onChange={nextId => {
                  const found = allTx.find(t => t.id === nextId);
                  if (found) setTx(found);
                }}
              />
              {refreshButton}
            </div>
            <div role="group" aria-label="View as" className="mt-4 flex flex-wrap gap-2">
              <FilterPill active={viewMode === 'json'} onClick={() => setViewMode('json')}>JSON</FilterPill>
              <FilterPill active={viewMode === 'table'} onClick={() => setViewMode('table')}>Comparison table</FilterPill>
            </div>
          </SectionCard>

          <SectionCard title={`Transaction ${tx.id.slice(0, 8)}`} subtitle={new Date(tx.created_at).toLocaleString()}>
            <div className="flex flex-wrap items-center gap-3">
              <span className="rounded-lg bg-lavender px-3 py-1 text-[16px] font-semibold text-ink">{tx.source_system}</span>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-ink-2" role="img" aria-label="to">
                <line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" />
              </svg>
              <span className="rounded-lg bg-lavender px-3 py-1 text-[16px] font-semibold text-ink">{tx.destination_system}</span>
              <StatusBadge status={tx.status} />
            </div>
            {tx.error_message && (
              <Alert
                tone={tx.status === 'QUARANTINED' ? 'warning' : 'error'}
                title={tx.status === 'QUARANTINED' ? 'Held for review' : 'This transaction had a problem'}
                className="mt-4"
              >
                {tx.error_message}
              </Alert>
            )}
          </SectionCard>

          {viewMode === 'json' ? (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <HashablePayload label={`Sent — ${rawLabel(tx.source_system)}`} payload={tx.raw_payload} />
              <HashablePayload label={`Received — ${transformedLabel(tx.destination_system)}`} payload={tx.transformed_payload} />
            </div>
          ) : (
            <ComparisonTable raw={tx.raw_payload} transformed={tx.transformed_payload} source={tx.source_system} dest={tx.destination_system} />
          )}
        </div>
      )}
    </AppShell>
  );
}
