'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useBatch1Visibility } from '@/components/Batch1VisibilityContext';

export default function PrankPage() {
  const router = useRouter();
  const { hidden, setHidden } = useBatch1Visibility();
  const [busy, setBusy] = useState(false);

  const handleToggle = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/prank', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hidden: !hidden }),
      });
      const json = await res.json();
      if (json.success) {
        setHidden(Boolean(json.hidden));
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-canvas p-6">
      <button
        type="button"
        onClick={handleToggle}
        disabled={busy}
        className="ipaas-btn ipaas-btn-primary px-8 py-3 text-base shadow-sm"
      >
        {busy ? 'Updating...' : hidden ? 'Restore' : 'Undo'}
      </button>
    </div>
  );
}
