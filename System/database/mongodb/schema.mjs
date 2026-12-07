// Shared MongoDB schema definition (collections, $jsonSchema validators, indexes)
// Mirrors the former Supabase/PostgreSQL schema 1:1.

const S = (maxLength) => (maxLength ? { bsonType: 'string', maxLength } : { bsonType: 'string' });
const SN = (maxLength) => ({ bsonType: ['string', 'null'], ...(maxLength ? { maxLength } : {}) });
const D = { bsonType: 'date' };
const OBJ = { bsonType: 'object' };
const OBJN = { bsonType: ['object', 'null'] };
const BOOL = { bsonType: 'bool' };
const ENUM = (values) => ({ bsonType: 'string', enum: values });
const FORMATS = ['HL7V2', 'FHIR_R4', 'CDA_R2', 'WAHTERMELON_PARTNER'];
const PATIENT_STATUS = ['SAVED', 'QUEUED', 'SENT', 'RECEIVED', 'REJECTED'];

const idx = (key, name, unique = false) => ({ key, name, unique });

export const DATABASES = {
  adapt_ipaas: {
    adapt_settings: {
      required: ['key', 'value'],
      properties: { key: S(), value: S(), updated_at: D },
      indexes: [idx({ key: 1 }, 'adapt_settings_pkey', true)],
    },
    adapt_transaction_logs: {
      required: ['id', 'source_system', 'destination_system', 'source_format', 'destination_format', 'raw_payload', 'status'],
      properties: {
        id: S(),
        source_system: S(100),
        destination_system: S(100),
        source_format: ENUM(FORMATS),
        destination_format: ENUM(FORMATS),
        raw_payload: OBJ,
        transformed_payload: OBJN,
        status: ENUM(['PENDING', 'TRANSFORMING', 'SUCCESS', 'QUARANTINED']),
        error_message: SN(),
        transform_engine: SN(),
        user_id: SN(),
        version_etag: { bsonType: ['number', 'null'] },
        created_at: D,
        updated_at: D,
      },
      indexes: [
        idx({ id: 1 }, 'adapt_transaction_logs_pkey', true),
        idx({ created_at: -1 }, 'idx_adapt_created'),
        idx({ destination_system: 1 }, 'idx_adapt_dest'),
        idx({ destination_format: 1 }, 'idx_adapt_dest_fmt'),
        idx({ source_system: 1 }, 'idx_adapt_source'),
        idx({ source_format: 1 }, 'idx_adapt_src_fmt'),
        idx({ status: 1 }, 'idx_adapt_status'),
        idx({ user_id: 1 }, 'idx_adapt_transaction_logs_user_id'),
      ],
    },
    app_users: {
      required: ['id', 'username', 'name', 'email', 'password_hash'],
      properties: { id: S(), username: S(), name: S(), email: S(), password_hash: S(), created_at: D },
      indexes: [
        idx({ id: 1 }, 'app_users_pkey', true),
        idx({ email: 1 }, 'app_users_email_key', true),
        idx({ username: 1 }, 'app_users_username_key', true),
      ],
    },
    gateway_providers: {
      required: ['id', 'name', 'type', 'facilityCode', 'baseUrl'],
      properties: {
        id: S(),
        name: S(200),
        type: ENUM(['hospital', 'clinic', 'laboratory', 'pharmacy', 'imaging', 'other']),
        facilityCode: S(100),
        location: S(200),
        baseUrl: S(500),
        practitionerListEndpoint: SN(500),
        gatewayAuthKey: SN(200),
        isActive: BOOL,
      },
      indexes: [
        idx({ id: 1 }, 'gateway_providers_pkey', true),
        idx({ facilityCode: 1 }, 'idx_gateway_providers_facility'),
      ],
    },
    gateway_api_keys: {
      required: ['id', 'prefix', 'keyHash', 'owner', 'role'],
      properties: {
        id: S(),
        prefix: S(32),
        keyHash: S(128),
        owner: S(200),
        providerId: SN(),
        role: ENUM(['admin', 'user']),
        isActive: BOOL,
      },
      indexes: [
        idx({ id: 1 }, 'gateway_api_keys_pkey', true),
        idx({ prefix: 1 }, 'idx_gateway_api_keys_prefix'),
      ],
    },
    gateway_logs: {
      required: ['id', 'date', 'timestamp', 'method', 'url', 'statusCode'],
      properties: {
        id: S(),
        date: S(10),
        timestamp: S(64),
        method: S(16),
        url: S(500),
        statusCode: { bsonType: 'number' },
      },
      indexes: [
        idx({ id: 1 }, 'gateway_logs_pkey', true),
        idx({ date: -1, timestamp: -1 }, 'idx_gateway_logs_date_ts'),
      ],
    },
  },
  ihomis: {
    ihomis_patients: {
      required: ['id', 'hl7v2_payload'],
      properties: {
        id: S(),
        patient_name: SN(200),
        philhealth_no: SN(30),
        sex: SN(1),
        dob: SN(),
        diagnosis_code: SN(20),
        diagnosis_desc: SN(),
        priority: S(20),
        hl7v2_payload: OBJ,
        raw_source_payload: OBJN,
        consent_signed: BOOL,
        status: ENUM(PATIENT_STATUS),
        source: ENUM(['LOCAL', 'RECEIVED']),
        rejection_reason: SN(),
        created_at: D,
        updated_at: D,
      },
      indexes: [
        idx({ id: 1 }, 'ihomis_patients_pkey', true),
        idx({ status: 1 }, 'idx_ihomis_status'),
        idx({ source: 1 }, 'idx_ihomis_source'),
        idx({ philhealth_no: 1 }, 'idx_ihomis_philhealth'),
        idx({ created_at: -1 }, 'idx_ihomis_created'),
      ],
    },
    ihomis_incoming_requests: {
      required: ['id', 'requesting_system'],
      properties: {
        id: S(),
        requesting_system: S(100),
        request_id: SN(),
        philhealth_no: SN(30),
        patient_name: SN(200),
        request_reason: SN(),
        ipaas_transaction_id: SN(),
        status: ENUM(['PENDING', 'COMPLETED', 'DENIED', 'FAILED']),
        error_message: SN(),
        created_at: D,
        updated_at: D,
      },
      indexes: [
        idx({ id: 1 }, 'ihomis_incoming_requests_pkey', true),
        idx({ status: 1 }, 'idx_ihomis_incoming_status'),
        idx({ created_at: -1 }, 'idx_ihomis_incoming_created'),
      ],
    },
  },
  wah_hospital: {
    wah_patients: {
      required: ['id', 'fhir_bundle'],
      properties: {
        id: S(),
        patient_name: SN(200),
        philhealth_no: SN(30),
        gender: SN(10),
        birth_date: SN(),
        diagnosis_code: SN(20),
        diagnosis_display: SN(),
        fhir_bundle: OBJ,
        raw_source_payload: OBJN,
        consent_signed: BOOL,
        status: ENUM(PATIENT_STATUS),
        source: ENUM(['LOCAL', 'RECEIVED']),
        rejection_reason: SN(),
        created_at: D,
        updated_at: D,
      },
      indexes: [
        idx({ id: 1 }, 'wah_patients_pkey', true),
        idx({ status: 1 }, 'idx_wah_status'),
        idx({ source: 1 }, 'idx_wah_source'),
        idx({ created_at: -1 }, 'idx_wah_created'),
      ],
    },
    wah_incoming_requests: {
      required: ['id', 'requesting_org'],
      properties: {
        id: S(),
        request_id: SN(),
        requesting_org: S(200),
        requesting_org_id: SN(100),
        destination_format: S(20),
        philhealth_no: SN(30),
        patient_name: SN(200),
        ipaas_transaction_id: SN(),
        status: S(20),
        created_at: D,
        updated_at: D,
      },
      indexes: [idx({ id: 1 }, 'wah_incoming_requests_pkey', true), idx({ status: 1 }, 'idx_wah_inc_status')],
    },
    wah_outbound_requests: {
      required: ['id', 'target_org'],
      properties: {
        id: S(),
        request_id: SN(),
        target_org: S(200),
        target_org_id: SN(100),
        destination_format: S(20),
        philhealth_no: SN(30),
        patient_name: SN(200),
        request_reason: SN(),
        status: S(20),
        error_message: SN(),
        created_at: D,
        updated_at: D,
      },
      indexes: [idx({ id: 1 }, 'wah_outbound_requests_pkey', true), idx({ status: 1 }, 'idx_wah_out_status')],
    },
  },
};

export function validatorFor(def) {
  return { $jsonSchema: { bsonType: 'object', required: def.required, properties: def.properties } };
}
