'use client';

import ProtectedRoute from '@/components/ProtectedRoute';

export default function MyReportsPage() {
  return (
    <ProtectedRoute roles={['reporter', 'admin']}>
      <main style={{ padding: '100px 24px', maxWidth: '1100px', margin: '0 auto' }}>
        <h1 style={{ color: 'var(--col-text)', marginBottom: '8px' }}>My Reports</h1>
        <p style={{ color: 'var(--col-text-muted)' }}>Personal report history — coming in Phase 4.</p>
      </main>
    </ProtectedRoute>
  );
}
