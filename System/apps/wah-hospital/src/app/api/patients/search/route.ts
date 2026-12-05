import { NextRequest, NextResponse } from 'next/server';
import { getCollection, escapeRegex } from '@/lib/mongodb';

/**
 * GET /api/patients/search
 * Allows the iPaaS to fetch patient records by PhilHealth No. or Name.
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const philhealth_no = searchParams.get('philhealth_no');
    const name = searchParams.get('name');

    if (!philhealth_no && !name) {
      return NextResponse.json({ success: false, message: 'PhilHealth number or Name is required' }, { status: 400 });
    }

    const filter = philhealth_no
      ? { philhealth_no }
      : { patient_name: { $regex: escapeRegex(name as string), $options: 'i' } };

    const col = await getCollection('wah_patients');
    const record = await col.findOne(filter, { projection: { _id: 0 } });

    if (!record) {
      return NextResponse.json({ success: false, message: 'Patient not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, data: record });
  } catch (error) {
    console.error('[WAH Search API] Error:', error);
    return NextResponse.json({ success: false, message: 'Internal server error' }, { status: 500 });
  }
}
