'use client';
import { useState } from 'react';
import ConsentFormModal from '@/components/ConsentFormModal';
import Field, { SelectField, SectionStatus, countFilled } from '@/components/FormField';
import PageHeader from '@/components/PageHeader';
import SectionCard from '@/components/SectionCard';
import ConsentSection from '@/components/ConsentSection';
import FormActions from '@/components/FormActions';
import { generateIhomisSample } from '@/lib/sampleData';

async function safeFetch(url: string, opts?: RequestInit) {
  const res = await fetch(url, opts);
  const text = await res.text();
  try { return JSON.parse(text); } catch { return { success: false, message: 'Invalid response' }; }
}

const EMPTY_FORM = {
  patient_fname: '', patient_lname: '', patient_mname: '', patient_suffix: '',
  dob: '', sex: 'M', civil_status: 'S',
  philhealth_no: '', contact_no: '',
  address_street: '', address_barangay: '', address_city: '', address_province: '', address_zip: '',
  bp_systolic: '', bp_diastolic: '', heart_rate: '', temperature: '',
  respiratory_rate: '', oxygen_saturation: '', weight_kg: '', height_cm: '',
  chief_complaint: '', diagnosis_code: '', diagnosis_desc: '', diagnosis_type: 'admitting',
  clinical_notes: '', referring_facility_code: 'IHOMIS-001', referring_facility_name: 'iHOMIS',
  referring_physician: '', referring_physician_license: '', referral_reason: '', priority: 'ROUTINE',
};
type FormState = typeof EMPTY_FORM;
const DEMOGRAPHIC_KEYS = ['patient_fname','patient_mname','patient_lname','patient_suffix','dob','philhealth_no','contact_no','address_street','address_barangay','address_city','address_province'] as const;
const VITAL_KEYS = ['bp_systolic','bp_diastolic','heart_rate','temperature','respiratory_rate','oxygen_saturation','weight_kg','height_cm'] as const;
const VISIT_KEYS = ['referring_facility_name','referring_physician'] as const;
const DIAGNOSIS_KEYS = ['chief_complaint','diagnosis_code','diagnosis_desc'] as const;
type FormErrors = Partial<Record<keyof FormState, string>>;
export default function SavePatientPage() {
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{type:'success'|'error', msg:string}|null>(null);
  const [consentSigned, setConsentSigned] = useState(false);
  const [showConsent, setShowConsent] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<FormErrors>({});
  const [consentError, setConsentError] = useState('');

  const update = (field: keyof FormState, value: string) => {
    setForm(prev => ({ ...prev, [field]: value }));
    // Clear the inline error as soon as the user edits that field.
    setErrors(prev => (prev[field] ? { ...prev, [field]: undefined } : prev));
  };
  /** Props shared by every <Field>: value, change handler and inline error for one form key. */
  const fp = (field: keyof FormState) => ({ value: form[field], onChange: (v: string) => update(field, v), error: errors[field] });
  const showToast = (type: 'success'|'error', msg: string) => { setToast({ type, msg }); setTimeout(() => setToast(null), 4000); };
  const autoFill = () => {
    // A new synthetic patient (name, PhilHealth no., vitals, diagnosis...) on every click.
    setForm(prev => ({ ...prev, ...generateIhomisSample() }));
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

  const handleSave = async () => {
    // Only these fields are required; every other section may be left blank.
    const nextErrors: FormErrors = {};
    if (!form.patient_fname.trim()) nextErrors.patient_fname = 'First name is required.';
    if (!form.patient_lname.trim()) nextErrors.patient_lname = 'Last name is required.';
    if (!form.philhealth_no.trim()) nextErrors.philhealth_no = 'PhilHealth No. is required.';
    setErrors(nextErrors);
    setConsentError(consentSigned ? '' : 'Tick this box to confirm the patient has agreed.');
    if (Object.keys(nextErrors).length > 0 || !consentSigned) {
      // Wait for the error states to render, then go to the first one.
      setTimeout(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0);
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        vitals: {
          bp_systolic: Number(form.bp_systolic) || 0, bp_diastolic: Number(form.bp_diastolic) || 0,
          heart_rate: Number(form.heart_rate) || 0, temperature: Number(form.temperature) || 0,
          respiratory_rate: Number(form.respiratory_rate) || 0,
          oxygen_saturation: form.oxygen_saturation ? Number(form.oxygen_saturation) : null,
          weight_kg: Number(form.weight_kg) || 0, height_cm: Number(form.height_cm) || 0,
        },
      };
      const data = await safeFetch('/api/patients', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ patient_data: payload, consent_signed: consentSigned }),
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
      <PageHeader title="New Patient Record" subtitle="Fill in the patient's details. Only names, PhilHealth No. and consent are required." />
      <div className="max-w-4xl space-y-4">
        <SectionCard title="Patient Information" actions={<SectionStatus filled={countFilled(form, DEMOGRAPHIC_KEYS)} total={DEMOGRAPHIC_KEYS.length} />}>
          <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="First Name" {...fp('patient_fname')} required placeholder="Juan" />
            <Field label="Middle Name" {...fp('patient_mname')} placeholder="Santos" />
            <Field label="Last Name" {...fp('patient_lname')} required placeholder="Dela Cruz" />
            <Field label="Suffix" {...fp('patient_suffix')} placeholder="Jr, Sr" />
            <Field label="Date of Birth" {...fp('dob')} type="date" />
            <SelectField label="Sex" required value={form.sex} onChange={v => update('sex', v)} options={[['M', 'Male'], ['F', 'Female']]} />
            <Field label="PhilHealth No." {...fp('philhealth_no')} required placeholder="0102-0304-0506" />
            <Field label="Contact No." {...fp('contact_no')} placeholder="09XX-XXX-XXXX" />
            <SelectField label="Civil Status" value={form.civil_status} onChange={v => update('civil_status', v)} options={[['S', 'Single'], ['M', 'Married'], ['W', 'Widowed']]} />
            <Field label="Street" {...fp('address_street')} placeholder="123 Rizal Street" />
            <Field label="Barangay" {...fp('address_barangay')} placeholder="Brgy. San Antonio" />
            <Field label="City" {...fp('address_city')} placeholder="Makati City" />
            <Field label="Province" {...fp('address_province')} placeholder="Metro Manila" />
          </div>
        </SectionCard>
        <SectionCard title="Visit / Encounter" actions={<SectionStatus optional filled={countFilled(form, VISIT_KEYS)} total={VISIT_KEYS.length} />}>
          <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <SelectField label="Priority" value={form.priority} onChange={v => update('priority', v)} options={[['ROUTINE', 'Routine'], ['URGENT', 'Urgent'], ['EMERGENCY', 'Emergency']]} />
            <Field label="Referring Facility" {...fp('referring_facility_name')} placeholder="iHOMIS" />
            <Field label="Referring Physician" {...fp('referring_physician')} placeholder="Dr. Maria Santos" />
          </div>
        </SectionCard>
        <SectionCard title="Vital Signs" actions={<SectionStatus optional filled={countFilled(form, VITAL_KEYS)} total={VITAL_KEYS.length} />}>
          <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Field label="Systolic BP (mmHg)" {...fp('bp_systolic')} type="number" placeholder="120" />
            <Field label="Diastolic BP (mmHg)" {...fp('bp_diastolic')} type="number" placeholder="80" />
            <Field label="Heart Rate (bpm)" {...fp('heart_rate')} type="number" placeholder="72" />
            <Field label="Temperature (°C)" {...fp('temperature')} type="number" placeholder="36.5" />
            <Field label="Breaths per Minute" {...fp('respiratory_rate')} type="number" placeholder="18" />
            <Field label="Oxygen Level (SpO2 %)" {...fp('oxygen_saturation')} type="number" placeholder="98" />
            <Field label="Weight (kg)" {...fp('weight_kg')} type="number" placeholder="65" />
            <Field label="Height (cm)" {...fp('height_cm')} type="number" placeholder="170" />
          </div>
        </SectionCard>
        <SectionCard title="Diagnosis" actions={<SectionStatus optional filled={countFilled(form, DIAGNOSIS_KEYS)} total={DIAGNOSIS_KEYS.length} />}>
          <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Chief Complaint" {...fp('chief_complaint')} placeholder="Persistent cough and fever" />
            <Field label="Diagnosis" {...fp('diagnosis_desc')} placeholder="Pneumonia, unspecified" />
            <Field label="Diagnosis Code (ICD-10)" {...fp('diagnosis_code')} placeholder="J18.9" />
          </div>
        </SectionCard>
        <ConsentSection checked={consentSigned} onChange={changeConsent} onViewForm={() => setShowConsent(true)} recipient="WAH" error={consentError} />
        <FormActions saving={saving} onSave={handleSave} onSample={() => { autoFill(); setConsentError(''); }} onClear={clearForm} problems={problems} />
      </div>
      {toast && <div role="status" className={`toast toast-${toast.type}`}>{toast.msg}</div>}
      <ConsentFormModal open={showConsent} onClose={() => setShowConsent(false)} />
    </>
  );
}
