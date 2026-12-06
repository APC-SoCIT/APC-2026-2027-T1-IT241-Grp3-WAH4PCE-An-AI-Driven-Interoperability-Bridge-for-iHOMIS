import { NextRequest, NextResponse } from 'next/server';
import { getCollection, insertDoc, updateById } from '@/lib/mongodb';

/**
 * GET /api/patients — Fetch patient records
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

    const col = await getCollection('wah_patients');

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
    console.error('[WAH API] Error:', error);
    return NextResponse.json({ success: false, message: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    if (!body || typeof body.fhir_bundle !== 'object' || body.fhir_bundle === null) {
      return NextResponse.json({ success: false, message: 'fhir_bundle is required' }, { status: 400 });
    }
    const data = await insertDoc<{ id: string }>('wah_patients', {
      patient_name: body.patient_name || 'Unknown',
      philhealth_no: body.philhealth_no || '',
      gender: body.gender || '',
      birth_date: body.birth_date || null,
      diagnosis_code: body.diagnosis_code || '',
      diagnosis_display: body.diagnosis_display || '',
      fhir_bundle: body.fhir_bundle,
      raw_source_payload: null,
      consent_signed: body.consent_signed ?? false,
      status: 'SAVED',
      source: 'LOCAL',
      rejection_reason: null,
    });
    console.log(`[WAH] FHIR record saved: ${data.id}`);
    return NextResponse.json({ success: true, data, message: 'FHIR record saved' });
  } catch (error) {
    console.error('[WAH Save] Error:', error);
    return NextResponse.json({ success: false, message: 'Internal server error' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, ...updates } = body;
    if (!id) return NextResponse.json({ success: false, message: 'id is required' }, { status: 400 });

    const updateData: Record<string, unknown> = {};
    if (updates.patient_name) updateData.patient_name = updates.patient_name;
    if (updates.philhealth_no) updateData.philhealth_no = updates.philhealth_no;
    if (updates.gender) updateData.gender = updates.gender;
    if (updates.birth_date) updateData.birth_date = updates.birth_date;
    if (updates.diagnosis_code) updateData.diagnosis_code = updates.diagnosis_code;
    if (updates.diagnosis_display) updateData.diagnosis_display = updates.diagnosis_display;
    if (updates.fhir_bundle) updateData.fhir_bundle = updates.fhir_bundle;
    if (updates.status) updateData.status = updates.status;
    if (updates.consent_signed !== undefined) updateData.consent_signed = updates.consent_signed;
    if (updates.rejection_reason !== undefined) updateData.rejection_reason = updates.rejection_reason;

    const data = await updateById('wah_patients', id, updateData);
    if (!data) return NextResponse.json({ success: false, message: 'Record not found' }, { status: 404 });
    return NextResponse.json({ success: true, data, message: 'Record updated' });
  } catch (error) {
    console.error('[WAH Update] Error:', error);
    return NextResponse.json({ success: false, message: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) return NextResponse.json({ success: false, message: 'id is required' }, { status: 400 });

    const col = await getCollection('wah_patients');
    await col.deleteOne({ id });
    console.log(`[WAH] Record deleted: ${id}`);
    return NextResponse.json({ success: true, message: 'Record deleted' });
  } catch (error) {
    console.error('[WAH Delete] Error:', error);
    return NextResponse.json({ success: false, message: 'Internal server error' }, { status: 500 });
  }
}
