import { NextRequest, NextResponse } from 'next/server';
import { getCollection, insertDoc, updateById } from '@/lib/mongodb';
import { transformWithAI, getTransformDirection } from '@/lib/ai';
import type { DataFormat } from '@/lib/ai';
import { validateTransformation } from '@/lib/validator';
import { fallbackTransform } from '@/lib/mapping-calc';
import { normalizeSystem, directionOf, SYSTEM_WAH, SYSTEM_WAHTERMELON } from '@/lib/systems';
import { getGatewaySettings, recordGatewayLog } from '@/lib/batch1';
import { forwardToWahtermelon, buildWahtermelonPayload, normalizeWahtermelonPayload, type WahtermelonForwardResult, type WahtermelonOptions } from '@/lib/wahtermelon';
import {
  enforceRateLimit,
  getClientIp,
  hasPayloadConsent,
  requireAuth,
  sanitizeExternalError,
  validateOutboundUrl,
} from '@/lib/security';

const MAX_INGEST_BYTES = 100 * 1024; // 100 KB

/**
 * Check the AI toggle setting from MongoDB.
 * Returns true if AI is enabled, false if we should use the Go deterministic mapper.
 */
async function isAIEnabled(): Promise<boolean> {
  try {
    const col = await getCollection<{ key: string; value: string }>('adapt_settings');
    const data = await col.findOne({ key: 'ai_enabled' }, { projection: { _id: 0 } });
    if (!data) return true; // default: AI on
    return data.value === 'true';
  } catch {
    return true; // fail open — default to AI
  }
}

/**
 * Call the Go deterministic mapper microservice.
 */
async function callGoMapper(
  payload: unknown,
  direction: string
): Promise<{ success: boolean; data: Record<string, unknown> | null; error: string | null; usedModel: string }> {
  const goMapperUrl = process.env.GO_MAPPER_URL || 'http://localhost:4000/transform';
  try {
    const res = await fetch(goMapperUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ payload, direction }),
    });
    if (!res.ok) throw new Error(`Go mapper returned ${res.status}`);
    const json = await res.json();
    return { success: true, data: json.data, error: null, usedModel: 'Go Deterministic Mapper v1.0' };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Go mapper unreachable';
    console.warn('[Go Mapper] Unreachable, falling back to TS algorithm:', msg);
    return { success: false, data: null, error: msg, usedModel: '' };
  }
}

/**
 * POST /api/ingest
 * Main ingestion endpoint — receives data from any organization or WAH,
 * stores it in MongoDB, triggers AI transformation, validates,
 * and forwards to the destination system.
 *
 * Now supports dynamic organization names and 2 data formats:
 * HL7V2, FHIR_R4
 */
export async function POST(request: NextRequest) {
  const { auth, error } = await requireAuth(request);
  if (error) return error;

  const ip = getClientIp(request);
  const rateLimitCap = auth.kind === 'apikey' ? auth.rateLimit : 30;
  const limited = enforceRateLimit(`ingest:${auth.kind === 'apikey' ? auth.keyId : ip}`, rateLimitCap, 60_000);
  if (limited) return limited;

  const contentLength = Number(request.headers.get('content-length') || 0);
  if (contentLength > MAX_INGEST_BYTES) {
    return NextResponse.json({ success: false, message: 'Payload exceeds 100KB limit' }, { status: 413 });
  }

  try {
    const rawText = await request.text();
    if (Buffer.byteLength(rawText, 'utf8') > MAX_INGEST_BYTES) {
      return NextResponse.json({ success: false, message: 'Payload exceeds 100KB limit' }, { status: 413 });
    }

    let body: Record<string, unknown>;
    try {
      body = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 });
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ success: false, message: 'Request body must be a JSON object' }, { status: 400 });
    }

    const {
      source_system: rawSourceSystem,
      destination_system: rawDestinationSystem,
      source_format: rawSourceFormat,
      destination_format: rawDestFormat,
      payload,
      original_json,
      request_id,
      ipaas_transaction_id
    } = body as {
      source_system?: string;
      destination_system?: string;
      source_format?: DataFormat;
      destination_format?: DataFormat;
      payload?: unknown;
      original_json?: unknown;
      request_id?: string;
      ipaas_transaction_id?: string;
      webhook_url?: string;
      wahtermelon_options?: WahtermelonOptions;
      version_etag?: unknown;
    };

    if (
      typeof rawSourceSystem !== 'string' ||
      typeof rawDestinationSystem !== 'string' ||
      rawSourceSystem.length > 64 ||
      rawDestinationSystem.length > 64
    ) {
      return NextResponse.json(
        { success: false, message: 'source_system and destination_system must be strings <= 64 chars' },
        { status: 400 }
      );
    }

    // SSRF guard: custom webhook_url is admin-only and must pass outbound URL validation.
    let validatedWebhookUrl: string | null = null;
    if (body.webhook_url !== undefined && body.webhook_url !== null && body.webhook_url !== '') {
      if (auth.role !== 'admin') {
        return NextResponse.json({ success: false, message: 'Forbidden: custom webhook_url requires admin role' }, { status: 403 });
      }
      const urlCheck = validateOutboundUrl(String(body.webhook_url));
      if (!urlCheck.ok) {
        return NextResponse.json({ success: false, message: `Invalid webhook_url: ${urlCheck.error}` }, { status: 400 });
      }
      validatedWebhookUrl = urlCheck.url;
    }

    // Normalize system names so "wah-hospital" / "WAH_HOSPITAL" / "ihomis" / "iHOMIS" all resolve
    // to the same canonical system before any routing or comparison.
    const source_system = normalizeSystem(rawSourceSystem);
    const destination_system = normalizeSystem(rawDestinationSystem);
    const direction_label = directionOf(source_system, destination_system);

    // --- 1. Validate request ---
    if (!source_system || !destination_system || !payload) {
      return NextResponse.json(
        { success: false, message: 'Missing required fields: source_system, destination_system, payload' },
        { status: 400 }
      );
    }

    // Determine formats (default to legacy behavior if not specified)
    const sourceFormat: DataFormat = rawSourceFormat || (source_system === SYSTEM_WAH ? 'FHIR_R4' : 'HL7V2');
    const destFormat: DataFormat =
      rawDestFormat ||
      (destination_system === SYSTEM_WAHTERMELON
        ? 'WAHTERMELON_PARTNER'
        : destination_system === SYSTEM_WAH
          ? 'FHIR_R4'
          : 'HL7V2');

    if (source_system === destination_system) {
      return NextResponse.json(
        { success: false, message: 'source_system and destination_system cannot be the same' },
        { status: 400 }
      );
    }

    console.log(`[External Microservice (ADAPT)] Received from ${source_system} (${sourceFormat}) → ${destination_system} (${destFormat})`);

    // --- 1b. Check patient data privacy consent inside the payload (RA 10173) ---
    if (!hasPayloadConsent(payload)) {
      const consentError = 'Patient data privacy consent form not signed or agreed inside payload. Record cannot be processed without patient consent per Republic Act 10173 (Data Privacy Act of 2012).';
      console.warn(`[System (Internal)] QUARANTINED — No consent: ${consentError}`);

      const rawPayloadForDb = typeof payload === 'string'
        ? { message: payload, format: sourceFormat }
        : payload;

      const quarantinedRecord = await insertDoc<{ id: string }>('adapt_transaction_logs', {
        source_system,
        destination_system,
        source_format: sourceFormat,
        destination_format: destFormat,
        raw_payload: rawPayloadForDb,
        status: 'QUARANTINED',
        error_message: consentError,
        consent_signed: false,
        transfer_direction: direction_label,
        version_etag: 1,
      });

      return NextResponse.json({
        success: false,
        transaction_id: quarantinedRecord?.id,
        status: 'QUARANTINED',
        message: consentError,
      }, { status: 422 });
    }

    // --- 2. Use existing transaction or insert new one as PENDING ---
    const rawPayloadForDb = typeof payload === 'string'
      ? { message: payload, format: sourceFormat }
      : payload;

    let transactionId: string;

    if (ipaas_transaction_id) {
      // Update the existing PENDING transaction (created during the request phase).
      // When a version_etag is supplied, apply it as an optimistic lock (compare-and-set).
      const col = await getCollection('adapt_transaction_logs');
      const hasEtag = body.version_etag !== undefined && body.version_etag !== null && body.version_etag !== '';
      const lockFilter = hasEtag
        ? { id: ipaas_transaction_id, version_etag: body.version_etag }
        : { id: ipaas_transaction_id };

      const updatedData = await col.findOneAndUpdate(
        lockFilter,
        {
          $set: {
            raw_payload: rawPayloadForDb,
            status: 'PENDING',
            consent_signed: true,
            transfer_direction: direction_label,
            error_message: null,
            ...(hasEtag ? { version_etag: Number(body.version_etag) + 1 } : {}),
            updated_at: new Date(),
          },
        },
        { returnDocument: 'after', projection: { _id: 0 } }
      );

      if (!updatedData) {
        if (hasEtag && (await col.countDocuments({ id: ipaas_transaction_id }, { limit: 1 })) > 0) {
          return NextResponse.json({ success: false, message: 'Record version conflict (eTag mismatch)' }, { status: 409 });
        }
        return NextResponse.json({ success: false, message: 'Transaction record not found' }, { status: 404 });
      }

      transactionId = ipaas_transaction_id;
      console.log(`[System (Internal)] Reusing existing transaction ${transactionId}`);
    } else {
      let insertedRecord: { id: string };
      try {
        insertedRecord = await insertDoc<{ id: string }>('adapt_transaction_logs', {
          source_system,
          destination_system,
          source_format: sourceFormat,
          destination_format: destFormat,
          raw_payload: rawPayloadForDb,
          status: 'PENDING',
          consent_signed: true,
          transfer_direction: direction_label,
          version_etag: 1,
        });
      } catch (insertError) {
        console.error('[System (Internal)] MongoDB insert error:', insertError);
        return NextResponse.json(
          {
            success: false,
            message: 'Failed to store transaction',
            error: insertError instanceof Error ? insertError.message : String(insertError),
          },
          { status: 500 }
        );
      }
      transactionId = insertedRecord.id;
    }

    console.log(`[System (Internal)] Transaction ${transactionId} stored as PENDING`);

    // --- 3. Update to TRANSFORMING ---
    await updateById('adapt_transaction_logs', transactionId, { status: 'TRANSFORMING' });

    console.log(`[System (Internal)] Transaction ${transactionId} → TRANSFORMING`);

    // --- 4. Transform: AI or Go Deterministic Mapper ---
    const direction = getTransformDirection(sourceFormat, destFormat);
    const aiEnabled = await isAIEnabled();
    let transformResult: { success: boolean; data: Record<string, unknown> | null; error: string | null; usedModel?: string };
    let transformEngine: string;

    if (direction === 'HL7V2_TO_WAHTERMELON') {
      // Wahtermelon Partner Dictionary mode: use dedicated AI prompt when enabled, or deterministic Partner builder.
      if (aiEnabled) {
        transformResult = await transformWithAI(payload, direction);
        transformEngine = 'AI';
        if (!transformResult.success || !transformResult.data) {
          console.warn(`[System (Internal)] AI failed for Wahtermelon: ${transformResult.error}. Using deterministic Wahtermelon builder.`);
          transformResult = {
            success: true,
            data: buildWahtermelonPayload(payload, body.wahtermelon_options as WahtermelonOptions | undefined),
            error: null,
            usedModel: 'Wahtermelon Partner Fallback Mapper',
          };
          transformEngine = 'Algorithm';
        } else {
          // Enforce Partner Dictionary codes & UI overrides on AI output
          transformResult.data = normalizeWahtermelonPayload(transformResult.data, payload, body.wahtermelon_options as WahtermelonOptions | undefined);
        }
      } else {
        transformResult = {
          success: true,
          data: buildWahtermelonPayload(payload, body.wahtermelon_options as WahtermelonOptions | undefined),
          error: null,
          usedModel: 'Wahtermelon Partner Deterministic Mapper',
        };
        transformEngine = 'Algorithm';
      }
    } else if (!aiEnabled) {
      // ── Algorithm Mode: call Go mapper (perfect deterministic accuracy) ──
      console.log(`[System (Internal)] AI DISABLED — using Go Deterministic Mapper for Transaction ${transactionId}`);
      transformResult = await callGoMapper(payload, direction);
      transformEngine = 'Algorithm';

      if (!transformResult.success || !transformResult.data) {
        // Go mapper unreachable — fall back to TS algorithm
        console.warn('[System (Internal)] Go mapper unreachable, using TS fallback algorithm');
        try {
          const fallbackData = fallbackTransform(payload as Record<string, unknown>, direction);
          transformResult = { success: true, data: fallbackData, error: null, usedModel: 'TS Algorithmic Mapper (Go offline)' };
          transformEngine = 'Algorithm';
        } catch (fallbackErr) {
          await updateById('adapt_transaction_logs', transactionId, { status: 'QUARANTINED', transform_engine: 'Algorithm', error_message: `Algorithm crashed: ${fallbackErr}` });
          return NextResponse.json({ success: false, transaction_id: transactionId, status: 'QUARANTINED', message: 'Transformation failed' }, { status: 422 });
        }
      }
    } else {
      // ── AI Mode: try AI with deterministic fallback ──
      transformResult = await transformWithAI(payload, direction);
      transformEngine = 'AI';

      if (!transformResult.success || !transformResult.data) {
        console.warn(`[System (Internal)] AI failed: ${transformResult.error}. Engaging Deterministic Fallback for Transaction ${transactionId}.`);
        try {
          const fallbackData = fallbackTransform(payload as Record<string, unknown>, direction);
          transformResult = { success: true, data: fallbackData, error: null, usedModel: 'Algorithmic Fallback Mapper' };
          transformEngine = 'Algorithm';
        } catch (fallbackErr) {
          await updateById('adapt_transaction_logs', transactionId, { status: 'QUARANTINED', transform_engine: 'AI', error_message: `AI failed and fallback crashed: ${fallbackErr}` });
          console.error(`[System (Internal)] Transaction ${transactionId} QUARANTINED (Fallback failed)`);
          return NextResponse.json({ success: false, transaction_id: transactionId, status: 'QUARANTINED', message: 'Transformation failed entirely' }, { status: 422 });
        }
      }
    }

    // --- 5. Validate the transformed output (unless disabled in Batch 1 Settings) ---
    const gwSettings = await getGatewaySettings();
    const validation = gwSettings.validatorDisabled
      ? { valid: true, errors: [] }
      : validateTransformation(transformResult.data ?? {}, direction);

    if (!validation.valid) {
      const errorMsg = `Validation errors: ${validation.errors.join('; ')}`;
      await updateById('adapt_transaction_logs', transactionId, {
          status: 'QUARANTINED',
          transformed_payload: transformResult.data,
          transform_engine: transformEngine,
          error_message: errorMsg,
        });

      console.error(`[System (Internal)] Transaction ${transactionId} QUARANTINED: ${errorMsg}`);
      await recordGatewayLog({
        method: 'POST',
        url: '/api/ingest',
        statusCode: 400,
        requestBody: { source_system, destination_system, sourceFormat, destFormat },
        responseBody: { transaction_id: transactionId, status: 'QUARANTINED', message: errorMsg },
      });

      return NextResponse.json({
        success: false,
        transaction_id: transactionId,
        status: 'QUARANTINED',
        message: errorMsg,
      }, { status: 400 });
    }

    // --- 6. Forward to destination system ---
    // External systems can pass `webhook_url` to receive the transformed payload.
    // Falls back to env vars, then localhost defaults for local dev.
    const resolveWebhookUrl = (): string => {
      // 1. Explicit validated webhook_url in the request body (admin only)
      if (validatedWebhookUrl) return validatedWebhookUrl;
      // 2. Environment variable per system with smart production fallback
      if (destination_system === SYSTEM_WAH) {
        const url =
          process.env.WAH_WEBHOOK_URL ||
          (process.env.VERCEL || process.env.NODE_ENV === 'production'
            ? 'https://wah4pce-wah4h-merge-conflictvercela.vercel.app/api/webhook'
            : 'http://localhost:3002/api/webhook');
        return url.replace(/\/+$/, '');
      }
      // 3. Default to iHOMIS with smart production fallback
      const url =
        process.env.IHOMIS_WEBHOOK_URL ||
        (process.env.VERCEL || process.env.NODE_ENV === 'production'
          ? 'https://wah4pce-ihomis-merge-conflict.vercel.app/api/webhook'
          : 'http://localhost:3001/api/webhook');
      return url.replace(/\/+$/, '');
    };
    let forwardSuccess = false;
    let forwardError = '';
    let forwardingDetail: WahtermelonForwardResult | undefined;

    if (destination_system === SYSTEM_WAHTERMELON && !validatedWebhookUrl) {
      forwardingDetail = await forwardToWahtermelon(
        transformResult.data ?? {},
        original_json || rawPayloadForDb,
        body.wahtermelon_options as WahtermelonOptions | undefined
      );
      forwardSuccess = forwardingDetail.success;
      forwardError = forwardingDetail.error ? sanitizeExternalError(forwardingDetail.error) : '';
      if (forwardingDetail.error) {
        forwardingDetail = { ...forwardingDetail, error: forwardError };
      }
    } else {
      const webhookUrl = resolveWebhookUrl();

      try {
        const forwardResponse = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            transaction_id: transactionId,
            source_system,
            payload: transformResult.data,
            raw_source_payload: original_json || rawPayloadForDb,
            request_id,
            consent_signed: true,
            direction: direction_label,
          }),
        });

        forwardSuccess = forwardResponse.ok;
        if (!forwardSuccess) {
          forwardError = `Webhook returned ${forwardResponse.status}`;
        }
      } catch (err) {
        forwardError = sanitizeExternalError(err instanceof Error ? err.message : 'Webhook request failed');
        console.warn(`[External Microservice (ADAPT)] Forward to ${destination_system} failed: ${forwardError}`);
      }
    }

    // --- 7. Update MongoDB with final status ---
    const finalStatus = 'SUCCESS';
    const safeForwardNote = forwardError ? sanitizeExternalError(forwardError) : '';
    await updateById('adapt_transaction_logs', transactionId, {
        status: finalStatus,
        transformed_payload: transformResult.data,
        transform_engine: transformEngine,
        error_message: forwardSuccess ? null : `Forwarding note: ${safeForwardNote}`,
      });

    console.log(`[System (Internal)] Transaction ${transactionId} → ${finalStatus} (model: ${transformResult.usedModel})`);
    await recordGatewayLog({
      method: 'POST',
      url: '/api/ingest',
      statusCode: 200,
      requestBody: { source_system, destination_system, sourceFormat, destFormat },
      responseBody: { transaction_id: transactionId, status: finalStatus, forwarded: forwardSuccess },
    });

    return NextResponse.json({
      success: true,
      transaction_id: transactionId,
      status: finalStatus,
      message: `Data transformed (${sourceFormat}→${destFormat}) and ${forwardSuccess ? 'forwarded' : 'stored'} successfully`,
      forwarded: forwardSuccess,
      ...(forwardingDetail ? { forwarding_detail: forwardingDetail } : {}),
    });

  } catch (error) {
    console.error('[System (Internal)] Unexpected error:', error);
    return NextResponse.json(
      { success: false, message: 'Internal server error' },
      { status: 500 }
    );
  }
}
