'use client';

import ProtectedRoute from '@/components/ProtectedRoute';

export default function StatsPage() {
  return (
    <ProtectedRoute roles={['reporter', 'admin']}>
      <main style={{ padding: '100px 24px', maxWidth: '1100px', margin: '0 auto' }}>
        <h1 style={{ color: 'var(--col-text)', marginBottom: '8px' }}>Platform Statistics</h1>
        <p style={{ color: 'var(--col-text-muted)' }}>Live stats dashboard — coming in Phase 7.</p>
      </main>
    </ProtectedRoute>
  );
}
