'use client';
import { useState } from 'react';
import ConsentFormModal from '@/components/ConsentFormModal';
import Field, { SelectField, SectionStatus, countFilled } from '@/components/FormField';
import PageHeader from '@/components/PageHeader';
import SectionCard from '@/components/SectionCard';
import ConsentSection from '@/components/ConsentSection';
import FormActions from '@/components/FormActions';
import { generateWahSample } from '@/lib/sampleData';

async function safeFetch(url: string, opts?: RequestInit) {
  const res = await fetch(url, opts);
  const text = await res.text();
  try { return JSON.parse(text); } catch { return { success: false, message: 'Invalid response from server' }; }
}

const EMPTY_FORM = {
  family: '', given: '', middle: '', suffix: '', gender: 'male',
  birthDate: '', philhealthNo: '', phone: '',
  addressLine: '', city: '', province: '', postalCode: '', maritalStatus: 'S',
  encClass: 'AMB', encPriority: 'routine',
  reasonText: '', facilityName: 'WAH General Clinic', physicianName: '',
  bpSys: '', bpDia: '', hr: '', temp: '', rr: '', spo2: '', weight: '', height: '',
  diagCode: '', diagDisplay: '', diagClinical: 'active',
  chiefComplaint: '',
};
type FormState = typeof EMPTY_FORM;
type FormErrors = Partial<Record<keyof FormState, string>>;

// Completeness hints per section (display only; nothing here blocks saving).
const PATIENT_KEYS = ['given', 'middle', 'family', 'birthDate', 'philhealthNo', 'phone', 'addressLine', 'city'] as const;
const ENCOUNTER_KEYS = ['facilityName', 'physicianName', 'reasonText'] as const;
const VITAL_KEYS = ['bpSys', 'bpDia', 'hr', 'temp', 'rr', 'spo2', 'weight', 'height'] as const;
const CONDITION_KEYS = ['diagCode', 'diagDisplay', 'chiefComplaint'] as const;
export default function SaveFHIRRecordPage() {
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{type:'success'|'error', msg:string}|null>(null);
  const [consentSigned, setConsentSigned] = useState(false);
  const [showConsent, setShowConsent] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<FormErrors>({});
  const [consentError, setConsentError] = useState('');

  const update = (f: keyof FormState, v: string) => {
    setForm(p => ({ ...p, [f]: v }));
    // Clear the inline error as soon as the user edits that field.
    setErrors(p => (p[f] ? { ...p, [f]: undefined } : p));
  };
  /** Props shared by every <Field>: value, change handler and inline error for one form key. */
  const fp = (f: keyof FormState) => ({ value: form[f], onChange: (v: string) => update(f, v), error: errors[f] });
  const showToast = (type: 'success'|'error', msg: string) => { setToast({ type, msg }); setTimeout(() => setToast(null), 4000); };
  const autoFill = () => {
    // A new synthetic patient (name, PhilHealth no., vitals, diagnosis...) on every click.
    setForm(p => ({ ...p, ...generateWahSample() }));
    setErrors({});
  };
  const changeConsent = (checked: boolean) => {
    setConsentSigned(checked);
    if (checked) setConsentError('');
  };
  const clearForm = () => {
    const dirty = consentSigned || JSON.stringify(form) !== JSON.stringify(EMPTY_FORM);
    if (dirty && !window.confirm('Clear everything you have entered?')) return;
    setForm(EMPTY_FORM);
    setErrors({});
    setConsentError('');
    setConsentSigned(false);
  };

  const buildFHIRBundle = () => {
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const patientId = `urn:uuid:patient-${now}`;
    const encounterId = `urn:uuid:encounter-${now}`;
    const conditionId = `urn:uuid:condition-${now}`;
    const hasAddress = [form.addressLine, form.city, form.province, form.postalCode].some(v => v.trim() !== '');
    const observations: Array<Record<string,unknown>> = [];

    if (form.bpSys && form.bpDia) {
      observations.push({
        fullUrl: `urn:uuid:obs-bp-${now}`, resource: {
          resourceType: 'Observation', status: 'final',
          category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'vital-signs' }] }],
          code: { coding: [{ system: 'http://loinc.org', code: '85354-9', display: 'Blood pressure panel' }], text: 'Blood Pressure' },
          subject: { reference: patientId }, encounter: { reference: encounterId }, effectiveDateTime: nowIso,
          component: [
            { code: { coding: [{ system: 'http://loinc.org', code: '8480-6', display: 'Systolic blood pressure' }] }, valueQuantity: { value: Number(form.bpSys), unit: 'mmHg', system: 'http://unitsofmeasure.org', code: 'mm[Hg]' } },
            { code: { coding: [{ system: 'http://loinc.org', code: '8462-4', display: 'Diastolic blood pressure' }] }, valueQuantity: { value: Number(form.bpDia), unit: 'mmHg', system: 'http://unitsofmeasure.org', code: 'mm[Hg]' } },
          ],
        }, request: { method: 'POST', url: 'Observation' },
      });
    }
    const simpleVitals = [
      { field: 'hr', code: '8867-4', display: 'Heart rate', unit: '/min', ucum: '/min' },
      { field: 'temp', code: '8310-5', display: 'Body temperature', unit: 'Cel', ucum: 'Cel' },
      { field: 'rr', code: '9279-1', display: 'Respiratory rate', unit: '/min', ucum: '/min' },
      { field: 'spo2', code: '2708-6', display: 'Oxygen saturation', unit: '%', ucum: '%' },
      { field: 'weight', code: '29463-7', display: 'Body weight', unit: 'kg', ucum: 'kg' },
      { field: 'height', code: '8302-2', display: 'Body height', unit: 'cm', ucum: 'cm' },
    ];
    for (const v of simpleVitals) {
      const val = (form as Record<string,string>)[v.field];
      if (val) {
        observations.push({
          fullUrl: `urn:uuid:obs-${v.field}-${now}`, resource: {
            resourceType: 'Observation', status: 'final',
            category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'vital-signs' }] }],
            code: { coding: [{ system: 'http://loinc.org', code: v.code, display: v.display }], text: v.display },
            subject: { reference: patientId }, encounter: { reference: encounterId }, effectiveDateTime: nowIso,
            valueQuantity: { value: Number(val), unit: v.unit, system: 'http://unitsofmeasure.org', code: v.ucum },
          }, request: { method: 'POST', url: 'Observation' },
        });
      }
    }

    return {
      resourceType: 'Bundle', type: 'transaction', timestamp: nowIso,
      entry: [
        {
          fullUrl: patientId, resource: {
            resourceType: 'Patient', meta: { profile: ['http://fhir.ph/StructureDefinition/ph-core-patient'] },
            identifier: [{ use: 'official', type: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/v2-0203', code: 'SB' }] }, system: 'https://www.philhealth.gov.ph/memberid', value: form.philhealthNo }],
            name: [{ use: 'official', family: form.family, given: [form.given, form.middle].filter(Boolean), ...(form.suffix ? { suffix: [form.suffix] } : {}) }],
            gender: form.gender, ...(form.birthDate ? { birthDate: form.birthDate } : {}),
            telecom: form.phone ? [{ system: 'phone', value: form.phone, use: 'mobile' }] : [],
            address: hasAddress ? [{ use: 'home', line: [form.addressLine].filter(Boolean), city: form.city, district: form.province, postalCode: form.postalCode, country: 'PH' }] : [],
          }, request: { method: 'POST', url: 'Patient' },
        },
        {
          fullUrl: encounterId, resource: {
            resourceType: 'Encounter', status: 'in-progress',
            class: { system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode', code: form.encClass },
            priority: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/v3-ActPriority', code: form.encPriority === 'emergency' ? 'EM' : form.encPriority === 'urgent' ? 'UR' : 'R' }] },
            subject: { reference: patientId }, period: { start: nowIso },
            reasonCode: form.reasonText ? [{ text: form.reasonText }] : [],
            ...(form.facilityName.trim() ? { serviceProvider: { display: form.facilityName } } : {}),
            participant: form.physicianName ? [{ individual: { display: form.physicianName } }] : [],
          }, request: { method: 'POST', url: 'Encounter' },
        },
        ...observations,
        {
          fullUrl: conditionId, resource: {
            resourceType: 'Condition',
            clinicalStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-clinical', code: form.diagClinical }] },
            verificationStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-ver-status', code: 'provisional' }] },
            category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-category', code: 'encounter-diagnosis' }] }],
            code: { coding: [{ system: 'http://hl7.org/fhir/sid/icd-10', code: form.diagCode, display: form.diagDisplay }], text: form.diagDisplay },
            subject: { reference: patientId }, encounter: { reference: encounterId },
            note: form.chiefComplaint ? [{ text: form.chiefComplaint }] : [],
          }, request: { method: 'POST', url: 'Condition' },
        },
        // Consent Resource — tracks patient data privacy consent
        ...(consentSigned ? [{
          fullUrl: `urn:uuid:consent-${now}`, resource: {
            resourceType: 'Consent',
            status: 'active',
            scope: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/consentscope', code: 'patient-privacy', display: 'Privacy Consent' }] },
            category: [{ coding: [{ system: 'http://loinc.org', code: '59284-0', display: 'Patient Consent' }] }],
            patient: { reference: patientId },
            dateTime: nowIso,
            policy: [{ authority: 'https://www.privacy.gov.ph', uri: 'https://www.privacy.gov.ph/data-privacy-act/' }],
            provision: { type: 'permit' },
          }, request: { method: 'POST', url: 'Consent' },
        }] : []),
      ],
    };
  };

  const handleSave = async () => {
    // Only these fields are required; every other section may be left blank.
    const nextErrors: FormErrors = {};
    if (!form.given.trim()) nextErrors.given = 'Given name is required.';
    if (!form.family.trim()) nextErrors.family = 'Family name is required.';
    if (!form.philhealthNo.trim()) nextErrors.philhealthNo = 'PhilHealth ID is required.';
    setErrors(nextErrors);
    setConsentError(consentSigned ? '' : 'Tick this box to confirm the patient has agreed.');
    if (Object.keys(nextErrors).length > 0 || !consentSigned) {
      // Wait for the error states to render, then go to the first one.
      setTimeout(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0);
      return;
    }
    setSaving(true);
    try {
      const fhirBundle = buildFHIRBundle();
      const data = await safeFetch('/api/patients', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patient_name: `${form.family}, ${form.given} ${form.middle}`.trim(),
          philhealth_no: form.philhealthNo, gender: form.gender,
          birth_date: form.birthDate || null,
          diagnosis_code: form.diagCode, diagnosis_display: form.diagDisplay,
          fhir_bundle: fhirBundle,
          consent_signed: consentSigned,
        }),
      });
      if (data.success) {
        showToast('success', 'Patient record saved. You can find it in Records.');
        setForm(EMPTY_FORM);
        setErrors({});
        setConsentSigned(false);
      } else showToast('error', data.message || 'Failed to save');
    } catch { showToast('error', 'Failed to save record'); }
    finally { setSaving(false); }
  };

  const problems = Object.values(errors).filter(Boolean).length + (consentError ? 1 : 0);

  return (
    <>
      <PageHeader title="New Patient Record" subtitle="Fill in the patient's details. Only names, PhilHealth ID and consent are required." />
      <div className="max-w-4xl space-y-4">
        <SectionCard title="Patient Information" actions={<SectionStatus filled={countFilled(form, PATIENT_KEYS)} total={PATIENT_KEYS.length} />}>
          <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Given Name" {...fp('given')} required placeholder="Maria" />
            <Field label="Middle Name" {...fp('middle')} placeholder="Santos" />
            <Field label="Family Name" {...fp('family')} required placeholder="Dela Cruz" />
            <Field label="Birth Date" {...fp('birthDate')} type="date" />
            <SelectField label="Gender" value={form.gender} onChange={v => update('gender', v)} options={[['male', 'Male'], ['female', 'Female']]} />
            <Field label="PhilHealth ID" {...fp('philhealthNo')} required placeholder="0102-0304-0506" />
            <Field label="Phone" {...fp('phone')} placeholder="09XX-XXX-XXXX" />
            <Field label="Address" {...fp('addressLine')} placeholder="123 Rizal St" />
            <Field label="City" {...fp('city')} placeholder="Makati City" />
          </div>
        </SectionCard>
        <SectionCard title="Visit / Encounter" actions={<SectionStatus optional filled={countFilled(form, ENCOUNTER_KEYS)} total={ENCOUNTER_KEYS.length} />}>
          <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <SelectField label="Visit Type" value={form.encClass} onChange={v => update('encClass', v)} options={[['AMB', 'Outpatient'], ['IMP', 'Inpatient'], ['EMER', 'Emergency']]} />
            <SelectField label="Priority" value={form.encPriority} onChange={v => update('encPriority', v)} options={[['routine', 'Routine'], ['urgent', 'Urgent'], ['emergency', 'Emergency']]} />
            <Field label="Facility" {...fp('facilityName')} placeholder="WAH General Clinic" />
            <Field label="Attending Physician" {...fp('physicianName')} placeholder="Dr. Ana Reyes" />
            <Field label="Reason for Visit" {...fp('reasonText')} placeholder="Specialist consult" />
          </div>
        </SectionCard>
        <SectionCard title="Vital Signs" actions={<SectionStatus optional filled={countFilled(form, VITAL_KEYS)} total={VITAL_KEYS.length} />}>
          <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Field label="Systolic BP (mmHg)" {...fp('bpSys')} type="number" placeholder="120" />
            <Field label="Diastolic BP (mmHg)" {...fp('bpDia')} type="number" placeholder="80" />
            <Field label="Heart Rate (bpm)" {...fp('hr')} type="number" placeholder="72" />
            <Field label="Temperature (°C)" {...fp('temp')} type="number" placeholder="36.5" />
            <Field label="Breaths per Minute" {...fp('rr')} type="number" placeholder="18" />
            <Field label="Oxygen Level (SpO2 %)" {...fp('spo2')} type="number" placeholder="98" />
            <Field label="Weight (kg)" {...fp('weight')} type="number" placeholder="65" />
            <Field label="Height (cm)" {...fp('height')} type="number" placeholder="165" />
          </div>
        </SectionCard>
        <SectionCard title="Diagnosis" actions={<SectionStatus optional filled={countFilled(form, CONDITION_KEYS)} total={CONDITION_KEYS.length} />}>
          <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
            <Field label="Chief Complaint" {...fp('chiefComplaint')} placeholder="Persistent cough" />
            <Field label="Diagnosis" {...fp('diagDisplay')} placeholder="Pneumonia, unspecified" />
            <Field label="Diagnosis Code (ICD-10)" {...fp('diagCode')} placeholder="J18.9" />
            <SelectField label="Condition Status" value={form.diagClinical} onChange={v => update('diagClinical', v)} options={[['active', 'Active'], ['resolved', 'Resolved']]} />
          </div>
        </SectionCard>
        <ConsentSection checked={consentSigned} onChange={changeConsent} onViewForm={() => setShowConsent(true)} recipient="DOH" error={consentError} />
        <FormActions saving={saving} onSave={handleSave} onSample={() => { autoFill(); setConsentError(''); }} onClear={clearForm} problems={problems} />
      </div>
      {toast && <div role="status" className={`toast toast-${toast.type}`}>{toast.msg}</div>}
      <ConsentFormModal open={showConsent} onClose={() => setShowConsent(false)} />
    </>
  );
}
