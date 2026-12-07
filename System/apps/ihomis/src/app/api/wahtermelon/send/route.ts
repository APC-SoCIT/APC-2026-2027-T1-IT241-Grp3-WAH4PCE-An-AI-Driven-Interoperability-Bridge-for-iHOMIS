import { NextRequest, NextResponse } from 'next/server';
import { getCollection, updateById } from '@/lib/mongodb';

export const dynamic = 'force-dynamic';

function resolveIpaasUrl(): string {
  const raw =
    process.env.IPAAS_API_URL ||
    process.env.NEXT_PUBLIC_IPAAS_API_URL ||
    (process.env.VERCEL
      ? 'https://wah4pce-merge-conflict.vercel.app/api'
      : 'http://127.0.0.1:3000/api');
  return raw.replace(/\/+$/, '');
}

/** GET /api/wahtermelon/send — Check ADAPT iPaaS + Wahtermelon Partner API readiness. */
export async function GET(request: NextRequest) {
  const ipaasUrl = resolveIpaasUrl();
  const overrideKey = request.headers.get('x-partner-api-key');
  try {
    const res = await fetch(`${ipaasUrl}/wahtermelon/status`, {
      cache: 'no-store',
      headers: overrideKey ? { 'X-Partner-Api-Key': overrideKey } : undefined,
    });
    const data = await res.json();
    return NextResponse.json({ success: true, ipaasConnected: res.ok, ipaasUrl, wahtermelon: data });
  } catch (err) {
    return NextResponse.json({
      success: false,
      ipaasConnected: false,
      ipaasUrl,
      message: err instanceof Error ? err.message : 'ADAPT iPaaS unreachable',
    });
  }
}

/** POST /api/wahtermelon/send — Send an iHOMIS patient record to ADAPT iPaaS, then redirect to Wahtermelon. */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const patientId = typeof body?.patient_id === 'string' ? body.patient_id.trim() : '';
    const wahtermelonOptions = body?.wahtermelon_options && typeof body.wahtermelon_options === 'object'
      ? body.wahtermelon_options
      : undefined;

    if (!patientId) {
      return NextResponse.json({ success: false, message: 'patient_id is required' }, { status: 400 });
    }

    const col = await getCollection<Record<string, unknown>>('ihomis_patients');
    const patient = await col.findOne({ id: patientId }, { projection: { _id: 0 } });
    if (!patient) {
      return NextResponse.json({ success: false, message: 'Patient record not found' }, { status: 404 });
    }

    if (patient.consent_signed !== true) {
      return NextResponse.json(
        { success: false, message: 'Patient consent (RA 10173) is required before sending to Wahtermelon.' },
        { status: 422 }
      );
    }

    const basePayload =
      patient.hl7v2_payload && typeof patient.hl7v2_payload === 'object'
        ? (patient.hl7v2_payload as Record<string, unknown>)
        : {
            patient_name: patient.patient_name,
            philhealth_no: patient.philhealth_no,
            sex: patient.sex,
            dob: patient.dob,
            diagnosis_code: patient.diagnosis_code,
            diagnosis_desc: patient.diagnosis_desc,
            priority: patient.priority,
          };
    const sourcePayload = { ...basePayload, consent: { signed: true, act: 'RA-10173' } };

    const ipaasUrl = resolveIpaasUrl();
    const ipaasHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
    if (process.env.IPAAS_API_KEY) ipaasHeaders['X-API-Key'] = process.env.IPAAS_API_KEY;

    const ipaasRes = await fetch(`${ipaasUrl}/ingest`, {
      method: 'POST',
      headers: ipaasHeaders,
      body: JSON.stringify({
        source_system: 'iHOMIS',
        destination_system: 'WAHTERMELON',
        source_format: 'HL7V2',
        destination_format: 'WAHTERMELON_PARTNER',
        payload: sourcePayload,
        original_json: sourcePayload,
        consent_signed: true,
        wahtermelon_options: wahtermelonOptions,
      }),
    });

    const ipaasData = (await ipaasRes.json()) as Record<string, unknown>;
    const delivered = Boolean(ipaasData.success && ipaasData.forwarded);

    await updateById('ihomis_patients', patientId, {
      ...(delivered ? { status: 'SENT' } : {}),
      last_wahtermelon_tx: ipaasData.transaction_id ?? null,
    });

    return NextResponse.json(
      {
        success: delivered,
        transformed: Boolean(ipaasData.success),
        forwarded: Boolean(ipaasData.forwarded),
        transaction_id: ipaasData.transaction_id ?? null,
        forwarding_detail: ipaasData.forwarding_detail ?? null,
        message: delivered
          ? 'Patient record transformed by ADAPT iPaaS and delivered to Wahtermelon.'
          : ((ipaasData.forwarding_detail as Record<string, unknown> | undefined)?.error as string) ||
            (ipaasData.message as string) ||
            'ADAPT iPaaS processed the record, but Wahtermelon delivery did not succeed.',
      },
      { status: ipaasRes.ok ? (delivered ? 200 : 502) : ipaasRes.status }
    );
  } catch (error) {
    console.error('[iHOMIS -> Wahtermelon] Error:', error);
    return NextResponse.json({ success: false, message: 'Failed to reach ADAPT iPaaS' }, { status: 503 });
  }
}
