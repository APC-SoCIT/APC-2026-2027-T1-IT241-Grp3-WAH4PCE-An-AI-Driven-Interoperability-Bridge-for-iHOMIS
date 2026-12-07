'use client';

import { useEffect, useRef, useState } from 'react';
import { Switch } from '@/components/FormControls';
import Toast from '@/components/Toast';

type ToastState = { tone: 'success' | 'error'; title: string; message?: string } | null;

/** Shared Algorithm <-> AI transformation mode toggle backed by /api/ai-toggle. */
export default function AiModeSwitch() {
  const [aiEnabled, setAiEnabled] = useState<boolean | null>(null);
  const [toggleLoading, setToggleLoading] = useState(false);
  const [toast, setToast] = useState<ToastState>(null);
  const closeToast = () => setToast(null);
  const toggleInFlight = useRef(false);
  const aiEnabledRef = useRef<boolean | null>(null);

  useEffect(() => { aiEnabledRef.current = aiEnabled; }, [aiEnabled]);

  useEffect(() => {
    let active = true;
    const load = () =>
      fetch('/api/ai-toggle')
        .then(r => r.json())
        .then(data => { if (active && typeof data?.ai_enabled === 'boolean') setAiEnabled(data.ai_enabled); })
        .catch(() => { /* retry interval below handles transient startup failures */ });
    load();
    const retryMode = setInterval(() => { if (aiEnabledRef.current === null) load(); }, 3000);
    return () => { active = false; clearInterval(retryMode); };
  }, []);

  const handleToggle = async () => {
    if (toggleInFlight.current || aiEnabled === null) return;
    toggleInFlight.current = true;
    setToggleLoading(true);
    const previous = aiEnabled;
    const next = !previous;
    setAiEnabled(next);
    try {
      const res = await fetch('/api/ai-toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ai_enabled: next }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.success === false) throw new Error('request failed');
      setToast({
        tone: 'success',
        title: 'Saved',
        message: next ? 'AI will now transform new records.' : 'The algorithm will now transform new records.',
      });
    } catch {
      setAiEnabled(previous);
      setToast({ tone: 'error', title: 'Not saved', message: 'The setting did not change. Check your connection and try again.' });
    } finally {
      toggleInFlight.current = false;
      setToggleLoading(false);
    }
  };

  return (
    <>
      <Switch
        checked={aiEnabled === true}
        onChange={handleToggle}
        disabled={aiEnabled === null}
        busy={toggleLoading}
        label="Transformation mode"
        offLabel="Algorithm"
        onLabel="AI"
      />
      {toast && <Toast tone={toast.tone} title={toast.title} message={toast.message} onClose={closeToast} />}
    </>
  );
}
