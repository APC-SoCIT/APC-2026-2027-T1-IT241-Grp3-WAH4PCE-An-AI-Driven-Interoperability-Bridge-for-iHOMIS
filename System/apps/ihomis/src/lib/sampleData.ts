import { generateSyntheticPatient, type Rand, type Severity } from './syntheticPatient';

/** Matches the <option> values on the iHOMIS "New Patient Record" priority select. */
const PRIORITY: Record<Severity, string> = { routine: 'ROUTINE', urgent: 'URGENT', emergency: 'EMERGENCY' };

/**
 * One fresh, synthetic iHOMIS (HL7 v2 side) form. Every value is a string, exactly like the form state
 * in (portal)/save/page.tsx, and every select value (sex, civil_status, priority) is one the UI offers.
 */
export function generateIhomisSample(rand?: Rand, now?: Date) {
  const s = generateSyntheticPatient(rand, now);
  return {
    patient_fname: s.given, patient_lname: s.family, patient_mname: s.middle, patient_suffix: s.suffix,
    dob: s.dob, sex: s.sex, civil_status: s.civil,
    philhealth_no: s.philhealth, contact_no: s.phone,
    address_street: s.street, address_barangay: s.barangay,
    address_city: s.city, address_province: s.province, address_zip: s.zip,
    bp_systolic: s.vitals.bpSys, bp_diastolic: s.vitals.bpDia, heart_rate: s.vitals.hr,
    temperature: s.vitals.temp, respiratory_rate: s.vitals.rr, oxygen_saturation: s.vitals.spo2,
    weight_kg: s.vitals.weight, height_cm: s.vitals.height,
    chief_complaint: s.dx.complaint,
    diagnosis_code: s.dx.code, diagnosis_desc: s.dx.desc, diagnosis_type: 'admitting',
    clinical_notes: s.dx.note,
    referring_facility_code: 'IHOMIS-001', referring_facility_name: 'iHOMIS',
    referring_physician: s.physician.name, referring_physician_license: s.physician.license,
    referral_reason: s.dx.referral, priority: PRIORITY[s.dx.severity],
  };
}
