'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';

interface PatientRecord {
  id: string;
  patient_name: string;
  philhealth_no: string;
  sex: string;
  dob: string;
  diagnosis_code: string;
  diagnosis_desc: string;
  priority: string;
  status: string;
  source: string;
  created_at: string;
  consent_signed: boolean;
}

interface PipelineStatus {
  ipaasConnected: boolean;
  ipaasUrl?: string;
  wahtermelon?: {
    partnerUrl?: string;
    configured?: boolean;
    envKeyDetected?: boolean;
    usingOverride?: boolean;
    externalHealthOk?: boolean;
    connection?: { ok?: boolean; message?: string };
    health?: { ok?: boolean; status?: number; code?: string; message?: string };
  };
  message?: string;
}

interface DispatchStep {
  step: string;
  ok: boolean;
  status: number;
  id?: string | number | null;
  error?: string;
  code?: string;
}

interface DispatchResult {
  success: boolean;
  transformed?: boolean;
  forwarded?: boolean;
  transaction_id?: string | null;
  message?: string;
  forwarding_detail?: {
    partnerUrl?: string;
    steps?: DispatchStep[];
    ids?: Record<string, string | number>;
    error?: string;
    errorCode?: string;
  } | null;
}

async function safeJson<T>(url: string, opts?: RequestInit): Promise<T> {
  const res = await fetch(url, opts);
  const text = await res.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    return { success: false, message: `Invalid server response (HTTP ${res.status})` } as T;
  }
}

function WahtermelonWorkspace() {
  const searchParams = useSearchParams();
  const initialId = searchParams.get('patientId') || '';

  const [records, setRecords] = useState<PatientRecord[]>([]);
  const [selectedId, setSelectedId] = useState(initialId);
  const [pipeline, setPipeline] = useState<PipelineStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<DispatchResult | null>(null);
  const [inlineMsg, setInlineMsg] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  const [facilityCode, setFacilityCode] = useState('DOH000000000004484');
  const [barangayCode, setBarangayCode] = useState('1339010010');
  const [encounterClass, setEncounterClass] = useState('cn');
  const [partnerKeyOverride, setPartnerKeyOverride] = useState('');

  const fetchAll = async (overrideKey?: string) => {
    const key = (overrideKey ?? partnerKeyOverride).trim();
    const [patRes, statusRes] = await Promise.all([
      safeJson<{ success: boolean; data?: PatientRecord[] }>('/api/patients'),
      safeJson<PipelineStatus>('/api/wahtermelon/send', key ? { headers: { 'x-partner-api-key': key } } : undefined),
    ]);
    const list = (patRes.data || []).filter((r) => r.source !== 'RECEIVED');
    return { list, statusRes };
  };

  const applyData = (list: PatientRecord[], statusRes: PipelineStatus) => {
    setRecords(list);
    setPipeline(statusRes);
    setSelectedId((prev) => {
      if (prev && list.some((r) => r.id === prev)) return prev;
      return (list.find((r) => r.consent_signed) || list[0])?.id || '';
    });
    setLoading(false);
  };

  const loadData = async () => {
    setLoading(true);
    const { list, statusRes } = await fetchAll();
    applyData(list, statusRes);
  };

  useEffect(() => {
    let active = true;
    fetchAll('').then(({ list, statusRes }) => {
      if (active) applyData(list, statusRes);
    });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selected = records.find((r) => r.id === selectedId) || null;
  const wah = pipeline?.wahtermelon;
  const connOk = Boolean(wah?.connection?.ok);
  const healthOk = Boolean(wah?.health?.ok);
  const envDetected = Boolean(wah?.envKeyDetected);
  const healthMsg = wah?.health?.message;
  const healthCode = wah?.health?.code;

  const badgeLabel = healthOk
    ? 'Key Accepted'
    : !wah?.configured
      ? 'No API Key'
      : wah?.externalHealthOk
        ? 'Env Key Loaded (Wrong Scope)'
        : connOk
          ? 'Env Key Loaded (Rejected)'
          : 'Offline';

  const handleSend = async () => {
    if (!selected) return;
    if (!selected.consent_signed) {
      setInlineMsg({ type: 'error', msg: 'Patient privacy consent must be signed before sending.' });
      return;
    }

    setSending(true);
    setResult(null);
    setInlineMsg(null);
    const res = await safeJson<DispatchResult>('/api/wahtermelon/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        patient_id: selected.id,
        wahtermelon_options: {
          facilityCode: facilityCode.trim() || undefined,
          barangayCode: barangayCode.trim() || undefined,
          encounterClass: encounterClass.trim() || 'cn',
          ...(partnerKeyOverride.trim() ? { partnerApiKey: partnerKeyOverride.trim() } : {}),
        },
      }),
    });

    setResult(res);
    if (res.success) {
      setInlineMsg({ type: 'success', msg: 'Sent via ADAPT iPaaS to Wahtermelon.' });
      loadData();
    } else {
      setInlineMsg({ type: 'error', msg: res.message || 'Delivery to Wahtermelon failed.' });
    }
    setSending(false);
  };

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold">Send to Wahtermelon</h1>
          <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>
            Dispatch a consented iHOMIS record through ADAPT iPaaS (HL7 v2 to Wahtermelon Partner API).
          </p>
        </div>
        <button onClick={loadData} className="portal-btn portal-btn-secondary text-xs">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 11-2.12-9.36L23 10"/></svg>
          Check Connection
        </button>
      </div>

      {/* Static 3-hop route strip */}
      <div className="portal-card p-4 mb-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-center text-xs">
          <div className="p-3 rounded-lg border" style={{ borderColor: 'var(--color-border)', background: 'var(--color-bg-primary)' }}>
            <div className="font-semibold text-sm">1. iHOMIS Portal</div>
            <div className="mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
              {records.filter((r) => r.consent_signed).length} consented records ready
            </div>
          </div>
          <div className="p-3 rounded-lg border" style={{ borderColor: 'var(--color-border)', background: 'var(--color-bg-primary)' }}>
            <div className="flex items-center justify-between">
              <span className="font-semibold text-sm">2. ADAPT iPaaS</span>
              <span className="status-badge" style={{
                background: pipeline?.ipaasConnected ? 'rgba(5,150,105,0.12)' : 'rgba(220,38,38,0.12)',
                color: pipeline?.ipaasConnected ? 'var(--color-success)' : 'var(--color-error)',
              }}>
                {pipeline?.ipaasConnected ? 'Reachable' : 'Unreachable'}
              </span>
            </div>
            <div className="mt-0.5 truncate" style={{ color: 'var(--color-text-muted)' }}>
              {pipeline?.ipaasUrl || 'http://127.0.0.1:3000/api'}
            </div>
          </div>
          <div className="p-3 rounded-lg border" style={{ borderColor: 'var(--color-border)', background: 'var(--color-bg-primary)' }}>
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-sm">3. Wahtermelon API</span>
              <span className="status-badge" style={{
                background: healthOk ? 'rgba(5,150,105,0.12)' : connOk ? 'rgba(217,119,6,0.14)' : 'rgba(220,38,38,0.12)',
                color: healthOk ? 'var(--color-success)' : connOk ? 'var(--color-warning)' : 'var(--color-error)',
              }}>
                {badgeLabel}
              </span>
            </div>
            <div className="mt-0.5 truncate" style={{ color: 'var(--color-text-muted)' }}>
              {wah?.partnerUrl || 'https://edu-api.wah.ph/api/v1/partner'}
            </div>
          </div>
        </div>
        {pipeline?.ipaasConnected && !healthOk && (
          <div className="mt-3 px-3 py-2 rounded-lg text-xs border" style={{ borderColor: 'rgba(217,119,6,0.35)', background: 'rgba(217,119,6,0.08)', color: '#92400e' }}>
            <strong>Env Key Status:</strong>{' '}
            {envDetected
              ? wah?.externalHealthOk
                ? `Proxmox server .env key IS detected and returns HTTP 200 on /external/health, but edu-api.wah.ph returned ${healthCode || '401'} on /partner/health (wrong key scope — needs EXTERNAL_PARTNER_API_KEYS).`
                : `Proxmox server .env key IS detected, but Partner API returned ${healthCode ? `(${healthCode})` : ''}: ${healthMsg || 'Invalid partner API key.'}`
              : healthMsg || 'WAHTERMELON_PARTNER_API_KEY is missing in ADAPT iPaaS .env.'}
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-48">
          <div className="w-6 h-6 border-2 border-t-transparent rounded-full animate-spin" style={{ borderColor: 'var(--color-accent)' }} />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Patient record picker */}
          <div className="lg:col-span-5 portal-card p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold">Select Patient Record</h2>
              <a href="/save" className="inline-flex min-h-[44px] items-center text-xs font-semibold underline underline-offset-4" style={{ color: 'var(--color-accent)' }}>+ New Record</a>
            </div>
            {records.length === 0 ? (
              <p className="text-xs py-6 text-center" style={{ color: 'var(--color-text-muted)' }}>
                No local patient records yet. Create one in New Patient Record first.
              </p>
            ) : (
              <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
                {records.map((rec) => {
                  const active = rec.id === selectedId;
                  return (
                    <button
                      type="button"
                      key={rec.id}
                      onClick={() => { setSelectedId(rec.id); setResult(null); setInlineMsg(null); }}
                      className="w-full text-left p-3 rounded-lg border"
                      style={{
                        borderColor: active ? 'var(--color-teal)' : 'var(--color-border)',
                        background: active ? 'var(--color-teal-glow)' : 'var(--color-bg-secondary)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm truncate">{rec.patient_name}</span>
                        <span className="status-badge" style={{
                          background: rec.consent_signed ? 'rgba(5,150,105,0.12)' : 'rgba(220,38,38,0.12)',
                          color: rec.consent_signed ? 'var(--color-success)' : 'var(--color-error)',
                        }}>
                          {rec.consent_signed ? rec.status : 'No Consent'}
                        </span>
                      </div>
                      <div className="text-xs mt-1" style={{ color: 'var(--color-text-muted)' }}>
                        PhilHealth: {rec.philhealth_no || 'N/A'} · Dx: {rec.diagnosis_code || 'N/A'}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Dispatch form & live step trace */}
          <div className="lg:col-span-7 space-y-4">
            <div className="portal-card p-5">
              <h2 className="text-sm font-bold mb-3">Partner Dictionary Parameters</h2>
              {selected ? (
                <>
                  <div className="p-3 rounded-lg mb-4 text-xs grid grid-cols-2 gap-2" style={{ background: 'var(--color-bg-primary)', border: '1px solid var(--color-border)' }}>
                    <div><span style={{ color: 'var(--color-text-muted)' }}>Patient:</span> <strong>{selected.patient_name}</strong></div>
                    <div><span style={{ color: 'var(--color-text-muted)' }}>PhilHealth:</span> <strong>{selected.philhealth_no || 'N/A'}</strong></div>
                    <div><span style={{ color: 'var(--color-text-muted)' }}>DOB / Sex:</span> <strong>{selected.dob || 'N/A'} ({selected.sex || 'N/A'})</strong></div>
                    <div><span style={{ color: 'var(--color-text-muted)' }}>ICD-10:</span> <strong>{selected.diagnosis_code || 'N/A'}</strong></div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3">
                    <div>
                      <label className="portal-label">Facility Code</label>
                      <input className="portal-input" value={facilityCode} onChange={(e) => setFacilityCode(e.target.value)} />
                    </div>
                    <div>
                      <label className="portal-label">Barangay Code</label>
                      <input className="portal-input" value={barangayCode} onChange={(e) => setBarangayCode(e.target.value)} />
                    </div>
                    <div>
                      <label className="portal-label">Encounter Class</label>
                      <select className="portal-input" value={encounterClass} onChange={(e) => setEncounterClass(e.target.value)}>
                        <option value="cn">cn (General Consult)</option>
                        <option value="mc">mc (Maternal Care)</option>
                        <option value="ncd">ncd (Non-Communicable)</option>
                      </select>
                    </div>
                  </div>

                  <div className="mb-4">
                    <label className="portal-label">Partner API Key Override (optional — defaults to server .env)</label>
                    <input
                      type="password"
                      className="portal-input"
                      value={partnerKeyOverride}
                      onChange={(e) => setPartnerKeyOverride(e.target.value)}
                      placeholder="Leave blank to use WAHTERMELON_PARTNER_API_KEY from server .env"
                    />
                  </div>

                  {inlineMsg && (
                    <div className="mb-3 px-3 py-2 rounded-lg text-xs border" style={{
                      borderColor: inlineMsg.type === 'success' ? 'rgba(5,150,105,0.35)' : 'rgba(220,38,38,0.35)',
                      background: inlineMsg.type === 'success' ? 'rgba(5,150,105,0.08)' : 'rgba(220,38,38,0.08)',
                      color: inlineMsg.type === 'success' ? 'var(--color-success)' : 'var(--color-error)',
                    }}>
                      {inlineMsg.msg}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-3 pt-3 border-t" style={{ borderColor: 'var(--color-border)' }}>
                    <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                      Route: /api/wahtermelon/send → /api/ingest → /api/v1/partner/*
                    </span>
                    <button
                      type="button"
                      onClick={handleSend}
                      disabled={sending || !selected.consent_signed}
                      className="portal-btn portal-btn-teal disabled:opacity-50"
                    >
                      {sending ? 'Sending via ADAPT...' : 'Send via ADAPT to Wahtermelon'}
                    </button>
                  </div>
                </>
              ) : (
                <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>Select a patient record on the left to continue.</p>
              )}
            </div>

            {result && (
              <div className="portal-card p-5">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-bold">Transfer Result</h2>
                  <span className="status-badge" style={{
                    background: result.success ? 'rgba(5,150,105,0.12)' : 'rgba(220,38,38,0.12)',
                    color: result.success ? 'var(--color-success)' : 'var(--color-error)',
                  }}>
                    {result.success ? 'Delivered' : 'Failed at Partner API'}
                  </span>
                </div>
                <div className="text-xs space-y-1 mb-3">
                  <div>
                    <span style={{ color: 'var(--color-text-muted)' }}>ADAPT Transaction ID:</span>{' '}
                    <strong>{result.transaction_id || 'N/A'}</strong>{' '}
                    ({result.transformed ? 'HL7 v2 to Wahtermelon Partner AI transform succeeded' : 'transform incomplete'})
                  </div>
                  {result.message && <div style={{ color: result.success ? 'var(--color-success)' : 'var(--color-error)' }}>{result.message}</div>}
                </div>
                {result.forwarding_detail?.steps && result.forwarding_detail.steps.length > 0 && (
                  <div className="space-y-1.5">
                    {result.forwarding_detail.steps.map((s) => (
                      <div key={s.step} className="flex items-center justify-between text-xs px-3 py-2 rounded-lg border" style={{ borderColor: 'var(--color-border)', background: 'var(--color-bg-primary)' }}>
                        <div>
                          <strong>{s.step}</strong>
                          {s.id !== undefined && s.id !== null && <span className="ml-2" style={{ color: 'var(--color-text-muted)' }}>ID: {String(s.id)}</span>}
                          {s.error && <span className="ml-2" style={{ color: 'var(--color-error)' }}>{s.code ? `[${s.code}] ` : ''}{s.error}</span>}
                        </div>
                        <span className="status-badge" style={{
                          background: s.ok ? 'rgba(5,150,105,0.12)' : 'rgba(220,38,38,0.12)',
                          color: s.ok ? 'var(--color-success)' : 'var(--color-error)',
                        }}>
                          HTTP {s.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

export default function WahtermelonPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm">Loading Wahtermelon bridge...</div>}>
      <WahtermelonWorkspace />
    </Suspense>
  );
}
