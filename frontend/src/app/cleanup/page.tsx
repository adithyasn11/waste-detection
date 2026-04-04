'use client';

import ProtectedRoute from '@/components/ProtectedRoute';

export default function CleanupTrackerPage() {
  return (
    <ProtectedRoute roles={['reporter', 'admin']}>
      <main style={{ padding: '100px 24px', maxWidth: '1100px', margin: '0 auto' }}>
        <h1 style={{ color: 'var(--col-text)', marginBottom: '8px' }}>Cleanup Operations</h1>
        <p style={{ color: 'var(--col-text-muted)' }}>Public cleanup tracker — coming in Phase 7.</p>
      </main>
    </ProtectedRoute>
  );
}
