import { generateSyntheticPatient, type Rand } from './syntheticPatient';

/**
 * One fresh, synthetic WAH Hospital (FHIR R4 side) form. Every value is a string, exactly like the form
 * state in save/page.tsx, and every select value (gender, maritalStatus, encClass, encPriority) is one
 * the UI offers.
 */
export function generateWahSample(rand?: Rand, now?: Date) {
  const s = generateSyntheticPatient(rand, now);
  // Emergencies are Emergency-class encounters; some urgent cases are admitted, the rest are walk-ins.
  const encClass = s.dx.severity === 'emergency' ? 'EMER' : s.dx.severity === 'urgent' && s.age % 3 === 0 ? 'IMP' : 'AMB';
  return {
    family: s.family, given: s.given, middle: s.middle, suffix: s.suffix,
    gender: s.sex === 'M' ? 'male' : 'female',
    birthDate: s.dob, philhealthNo: s.philhealth, phone: s.phone,
    addressLine: `${s.street}, ${s.barangay}`, city: s.city, province: s.province, postalCode: s.zip,
    maritalStatus: s.civil,
    encClass, encPriority: s.dx.severity,
    reasonText: `${s.dx.referral}. ${s.dx.note}`,
    facilityName: 'WAH General Clinic', physicianName: s.physician.name,
    bpSys: s.vitals.bpSys, bpDia: s.vitals.bpDia, hr: s.vitals.hr, temp: s.vitals.temp,
    rr: s.vitals.rr, spo2: s.vitals.spo2, weight: s.vitals.weight, height: s.vitals.height,
    diagCode: s.dx.code, diagDisplay: s.dx.desc, diagClinical: 'active',
    chiefComplaint: s.dx.complaint,
  };
}
