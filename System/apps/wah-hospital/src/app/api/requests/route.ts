import { NextRequest, NextResponse } from 'next/server';
import { getCollection, insertDoc, updateById } from '@/lib/mongodb';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const col = await getCollection('wah_incoming_requests');
    const data = await col.find({}, { projection: { _id: 0 } }).sort({ created_at: -1 }).toArray();
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('[WAH Requests] GET Error:', error);
    return NextResponse.json({ success: false, message: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { request_id, requesting_org, requesting_org_id, destination_format, philhealth_no, patient_name, ipaas_transaction_id } = body;

    const data = await insertDoc('wah_incoming_requests', {
      request_id: request_id || null,
      requesting_org,
      requesting_org_id: requesting_org_id || null,
      destination_format: destination_format || 'HL7V2',
      philhealth_no: philhealth_no || null,
      patient_name: patient_name || null,
      ipaas_transaction_id: ipaas_transaction_id || null,
      status: 'PENDING',
    });

    return NextResponse.json({ success: true, message: 'Request logged successfully', data });
  } catch (error) {
    console.error('[WAH Requests] POST Error:', error);
    return NextResponse.json({ success: false, message: 'Internal server error' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const { id, status } = await request.json();
    
    if (!id || !status) {
      return NextResponse.json({ success: false, message: 'Missing id or status' }, { status: 400 });
    }

    const data = await updateById('wah_incoming_requests', id, { status });

    if (!data) {
      return NextResponse.json({ success: false, message: 'Request not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, message: 'Request updated', data });
  } catch (error) {
    console.error('[WAH Requests] PUT Error:', error);
    return NextResponse.json({ success: false, message: 'Internal server error' }, { status: 500 });
  }
}
