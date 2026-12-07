/**
 * FHIR & HL7v2 Payload Validator
 * Checks for mandatory fields before forwarding
 */

import type { TransformDirection } from './ai';

interface ValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * Validate a FHIR Bundle output (→ FHIR R4 transformation)
 */
export function validateFHIRBundle(data: Record<string, unknown>): ValidationResult {
  const errors: string[] = [];

  // Check it's a Bundle
  if (data.resourceType !== 'Bundle') {
    errors.push('Root resourceType must be "Bundle"');
  }

  // Check it has entries
  const entries = data.entry as Array<Record<string, unknown>> | undefined;
  if (!entries || !Array.isArray(entries) || entries.length === 0) {
    errors.push('Bundle must contain at least one entry');
  } else {
    // Check for required resource types
    const resourceTypes = entries.map(
      (e) => (e.resource as Record<string, unknown>)?.resourceType
    );

    if (!resourceTypes.includes('Patient')) {
      errors.push('Bundle must contain a Patient resource');
    }
    if (!resourceTypes.includes('Encounter')) {
      errors.push('Bundle must contain an Encounter resource');
    }
    if (!resourceTypes.includes('Condition')) {
      errors.push('Bundle must contain a Condition resource');
    }

    // Check Patient has PhilHealth ID
    const patientEntry = entries.find(
      (e) => (e.resource as Record<string, unknown>)?.resourceType === 'Patient'
    );
    if (patientEntry) {
      const patient = patientEntry.resource as Record<string, unknown>;
      const identifiers = patient.identifier as Array<Record<string, unknown>> | undefined;
      const hasPhilHealth = identifiers?.some(
        (id) => id.system === 'https://www.philhealth.gov.ph/memberid' && id.value
      );
      if (!hasPhilHealth) {
        errors.push('Patient must have a PhilHealth identifier');
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Validate an HL7v2 flat JSON output (FHIR → HL7v2 transformation)
 */
export function validateHL7V2Payload(data: Record<string, unknown>): ValidationResult {
  const errors: string[] = [];

  const requiredFields = [
    'patient_fname',
    'patient_lname',
    'dob',
    'sex',
    'philhealth_no',
    'diagnosis_code',
    'referring_facility_name',
  ];

  for (const field of requiredFields) {
    if (!data[field]) {
      errors.push(`Missing required field: ${field}`);
    }
  }

  // Check vitals object exists
  if (!data.vitals || typeof data.vitals !== 'object') {
    errors.push('Missing or invalid vitals object');
  } else {
    const vitals = data.vitals as Record<string, unknown>;
    const requiredVitals = ['bp_systolic', 'bp_diastolic', 'heart_rate', 'temperature'];
    for (const vital of requiredVitals) {
      if (vitals[vital] === undefined || vitals[vital] === null) {
        errors.push(`Missing vital sign: ${vital}`);
      }
    }
  }

  // Validate PhilHealth number format (basic check)
  if (data.philhealth_no && typeof data.philhealth_no === 'string') {
    if (data.philhealth_no.length < 6) {
      errors.push('PhilHealth number appears invalid (too short)');
    }
  }

  return { valid: errors.length === 0, errors };
}

// Legacy alias for backward compatibility
export function validateIHOMISPayload(data: Record<string, unknown>): ValidationResult {
  return validateHL7V2Payload(data);
}

/**
 * Validate a Wahtermelon Partner API (/api/v1/partner) dictionary payload
 */
export function validateWahtermelonPayload(data: Record<string, unknown>): ValidationResult {
  const errors: string[] = [];
  const patient = data.patient as Record<string, unknown> | undefined;
  const encounter = data.encounter as Record<string, unknown> | undefined;

  if (!patient || typeof patient !== 'object') {
    errors.push('Payload must contain a patient object');
  } else {
    if (!patient.givenName) errors.push('Missing patient.givenName');
    if (!patient.familyName) errors.push('Missing patient.familyName');
    if (patient.gender !== 'M' && patient.gender !== 'F') {
      errors.push('patient.gender must be "M" or "F"');
    }
    if (!patient.philHealthId) errors.push('Missing patient.philHealthId');
  }

  if (!encounter || typeof encounter !== 'object' || !encounter.class) {
    errors.push('Payload must contain encounter.class');
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Validate based on transformation direction
 */
export function validateTransformation(
  data: Record<string, unknown>,
  direction: TransformDirection | 'IHOMIS_TO_FHIR' | 'FHIR_TO_IHOMIS'
): ValidationResult {
  switch (direction) {
    case 'HL7V2_TO_FHIR_R4':
    case 'IHOMIS_TO_FHIR':
      return validateFHIRBundle(data);
    case 'HL7V2_TO_WAHTERMELON':
      return validateWahtermelonPayload(data);
    case 'FHIR_R4_TO_HL7V2':
    case 'FHIR_TO_IHOMIS':
      return validateHL7V2Payload(data);
    default:
      return validateFHIRBundle(data);
  }
}
