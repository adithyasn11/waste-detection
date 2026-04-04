'use client';

import ProtectedRoute from '@/components/ProtectedRoute';

export default function MyReportDetailPage() {
  return (
    <ProtectedRoute roles={['reporter', 'admin']}>
      <main style={{ padding: '100px 24px', maxWidth: '900px', margin: '0 auto' }}>
        <h1 style={{ color: 'var(--col-text)', marginBottom: '8px' }}>Report Detail</h1>
        <p style={{ color: 'var(--col-text-muted)' }}>Report detail view — coming in Phase 4.</p>
      </main>
    </ProtectedRoute>
  );
}
