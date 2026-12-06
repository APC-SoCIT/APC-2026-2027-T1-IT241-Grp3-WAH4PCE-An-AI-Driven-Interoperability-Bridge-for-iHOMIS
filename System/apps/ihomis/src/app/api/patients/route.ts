import { NextRequest, NextResponse } from 'next/server';
import { getCollection, insertDoc, updateById } from '@/lib/mongodb';

/**
 * GET /api/patients — Fetch iHOMIS patient records
 * POST /api/patients — Save a new patient record
 * PUT /api/patients — Update an existing record
 * DELETE /api/patients — Delete a record
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const source = searchParams.get('source');
    const status = searchParams.get('status');
    const id = searchParams.get('id');

    const col = await getCollection('ihomis_patients');

    if (id) {
      const data = await col.findOne({ id }, { projection: { _id: 0 } });
      if (!data) return NextResponse.json({ success: false, message: 'Record not found' }, { status: 404 });
      return NextResponse.json({ success: true, data });
    }

    const filter: Record<string, string> = {};
    if (source) filter.source = source;
    if (status) filter.status = status;
    const data = await col.find(filter, { projection: { _id: 0 } }).sort({ created_at: -1 }).toArray();
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('[iHOMIS API] Error:', error);
    return NextResponse.json({ success: false, message: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { patient_data, consent_signed } = body ?? {};

    if (!patient_data || typeof patient_data !== 'object') {
      return NextResponse.json({ success: false, message: 'patient_data is required' }, { status: 400 });
    }

    // Extract metadata from patient data for search/display (tolerates missing name parts)
    const patientName = patient_data.patient_lname
      ? `${patient_data.patient_lname}, ${patient_data.patient_fname || ''} ${patient_data.patient_mname || ''}`.trim()
      : patient_data.patient_name || 'Unknown';

    const data = await insertDoc<{ id: string }>('ihomis_patients', {
      patient_name: patientName,
      philhealth_no: patient_data.philhealth_no || '',
      sex: patient_data.sex || '',
      dob: patient_data.dob || null,
      diagnosis_code: patient_data.diagnosis_code || '',
      diagnosis_desc: patient_data.diagnosis_desc || '',
      priority: patient_data.priority || 'ROUTINE',
      hl7v2_payload: patient_data,
      raw_source_payload: null,
      consent_signed: consent_signed ?? false,
      status: 'SAVED',
      source: 'LOCAL',
      rejection_reason: null,
    });

    console.log(`[iHOMIS] Patient saved: ${data.id}`);
    return NextResponse.json({ success: true, data, message: 'Patient record saved' });
  } catch (error) {
    console.error('[iHOMIS Save] Error:', error);
    return NextResponse.json({ success: false, message: 'Internal server error' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, ...updates } = body;
    if (!id) return NextResponse.json({ success: false, message: 'id is required' }, { status: 400 });

    const updateData: Record<string, unknown> = {};
    if (updates.status) updateData.status = updates.status;
    if (updates.consent_signed !== undefined) updateData.consent_signed = updates.consent_signed;
    if (updates.rejection_reason !== undefined) updateData.rejection_reason = updates.rejection_reason;

    if (updates.patient_data) {
      const payload = updates.patient_data;
      updateData.hl7v2_payload = payload;
      if (payload.patient_lname) {
        updateData.patient_name = `${payload.patient_lname}, ${payload.patient_fname} ${payload.patient_mname || ''}`.trim();
      }
      updateData.philhealth_no = payload.philhealth_no;
      updateData.sex = payload.sex;
      updateData.dob = payload.dob || null;
      updateData.diagnosis_code = payload.diagnosis_code;
      updateData.diagnosis_desc = payload.diagnosis_desc;
      updateData.priority = payload.priority;
    }

    Object.keys(updateData).forEach(k => updateData[k] === undefined && delete updateData[k]);

    const data = await updateById('ihomis_patients', id, updateData);
    if (!data) return NextResponse.json({ success: false, message: 'Record not found' }, { status: 404 });
    return NextResponse.json({ success: true, data, message: 'Record updated' });
  } catch (error) {
    console.error('[iHOMIS Update] Error:', error);
    return NextResponse.json({ success: false, message: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) return NextResponse.json({ success: false, message: 'id is required' }, { status: 400 });

    const col = await getCollection('ihomis_patients');
    await col.deleteOne({ id });
    console.log(`[iHOMIS] Patient deleted: ${id}`);
    return NextResponse.json({ success: true, message: 'Record deleted' });
  } catch (error) {
    console.error('[iHOMIS Delete] Error:', error);
    return NextResponse.json({ success: false, message: 'Internal server error' }, { status: 500 });
  }
}
