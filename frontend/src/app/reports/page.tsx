'use client';

import ProtectedRoute from '@/components/ProtectedRoute';

export default function ReportsPage() {
  return (
    <ProtectedRoute roles={['reporter', 'admin']}>
      <main style={{ padding: '100px 24px', maxWidth: '1100px', margin: '0 auto' }}>
        <h1 style={{ color: 'var(--col-text)', marginBottom: '8px' }}>Waste Reports</h1>
        <p style={{ color: 'var(--col-text-muted)' }}>Approved report list — coming in Phase 7.</p>
      </main>
    </ProtectedRoute>
  );
}
