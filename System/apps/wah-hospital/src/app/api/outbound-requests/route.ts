import { NextRequest, NextResponse } from 'next/server';
import { getCollection, insertDoc, updateById } from '@/lib/mongodb';

export const dynamic = 'force-dynamic';

const rawIpaasUrl =
  process.env.IPAAS_API_URL ||
  process.env.NEXT_PUBLIC_IPAAS_API_URL ||
  (process.env.VERCEL || process.env.NODE_ENV === 'production'
    ? 'https://wah4pce-merge-conflict.vercel.app/api'
    : 'http://localhost:3000/api');

const IPAAS_URL = rawIpaasUrl.replace(/\/+$/, '');

export async function GET() {
  try {
    const col = await getCollection('wah_outbound_requests');
    const data = await col.find({}, { projection: { _id: 0 } }).sort({ created_at: -1 }).toArray();
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('[WAH Outbound Requests] GET Error:', error);
    return NextResponse.json({ success: false, message: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { target_org, target_org_id, destination_format, philhealth_no, patient_name, request_reason } = body;

    if (!target_org || (!philhealth_no && !patient_name)) {
      return NextResponse.json({ success: false, message: 'Missing target_org or patient identifier' }, { status: 400 });
    }

    // 1. Create a PENDING request in WAH database
    let newRequest: { id: string };
    try {
      newRequest = await insertDoc<{ id: string }>('wah_outbound_requests', {
        target_org,
        target_org_id: target_org_id || null,
        destination_format: destination_format || 'FHIR_R4',
        philhealth_no: philhealth_no || null,
        patient_name: patient_name || null,
        request_reason: request_reason || null,
        status: 'PENDING',
        error_message: null,
        request_id: null,
      });
    } catch (dbError) {
      console.error('[WAH Outbound Requests] DB error:', dbError);
      return NextResponse.json({ success: false, message: 'Database error' }, { status: 500 });
    }

    // 2. Send the request to iPaaS
    try {
      const ipaasHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
      if (process.env.IPAAS_API_KEY) ipaasHeaders['X-API-Key'] = process.env.IPAAS_API_KEY;
      const ipaasRes = await fetch(`${IPAAS_URL}/request`, {
        method: 'POST',
        headers: ipaasHeaders,
        body: JSON.stringify({
          request_id: newRequest.id,
          requesting_org: 'WAH',
          requesting_org_id: 'wah-id-1',
          target_org,
          target_org_id,
          destination_format,
          philhealth_no,
          patient_name,
          request_reason,
        }),
      });

      const ipaasData = await ipaasRes.json();
      if (!ipaasData.success) {
        await updateById('wah_outbound_requests', newRequest.id, { status: 'FAILED', error_message: ipaasData.message || 'iPaaS rejected the request' });
        
        return NextResponse.json({ success: false, message: ipaasData.message || 'iPaaS rejected request' }, { status: 502 });
      }
    } catch (err) {
      console.error('[WAH Outbound Requests] Failed to contact iPaaS:', err);
      await updateById('wah_outbound_requests', newRequest.id, { status: 'FAILED', error_message: 'Failed to contact iPaaS' });
      
      return NextResponse.json({ success: false, message: 'Failed to route request via iPaaS' }, { status: 502 });
    }

    return NextResponse.json({ success: true, message: 'Request sent successfully', data: newRequest });
  } catch (error) {
    console.error('[WAH Outbound Requests] POST Error:', error);
    return NextResponse.json({ success: false, message: 'Internal server error' }, { status: 500 });
  }
}
