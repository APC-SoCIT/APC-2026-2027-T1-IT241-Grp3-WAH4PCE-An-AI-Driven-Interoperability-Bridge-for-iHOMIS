'use client'; // Error boundaries must be Client Components

import { useEffect } from 'react';

export default function SaveError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  useEffect(() => {
    console.error('[iHOMIS Save] Render error:', error);
  }, [error]);

  return (
    <div className="portal-card p-5 max-w-xl" role="alert">
      <h2 className="portal-section-title">Something went wrong on this form</h2>
      <p className="text-sm mb-4" style={{ color: 'var(--color-text-secondary)' }}>
        The patient form could not be displayed. Nothing has been saved. You can try again.
      </p>
      <button onClick={() => unstable_retry()} className="portal-btn portal-btn-primary">
        Try again
      </button>
    </div>
  );
}
