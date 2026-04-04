'use client';

import dynamic from 'next/dynamic';
import ProtectedRoute from '@/components/ProtectedRoute';
import styles from '@/app/page.module.css';

// Load map dynamically on the client side only to avoid SSR window issues
const MapViewer = dynamic(() => import('@/components/MapViewer'), {
  ssr: false,
  loading: () => (
    <div style={{
      display: 'flex', justifyContent: 'center', alignItems: 'center', 
      height: '100%', border: '1px solid var(--col-border)', borderRadius: '12px'
    }}>
      <p style={{ color: 'var(--col-text-muted)' }}>Loading Engine / Map Tiles...</p>
    </div>
  )
});

export default function MapPage() {
  return (
    <ProtectedRoute roles={['user', 'reporter', 'admin']}>
      <div className={styles.main} style={{ paddingTop: '100px' }}>
        <div style={{ maxWidth: '1200px', margin: '0 auto', width: '100%', padding: '0 24px', height: 'calc(100vh - 150px)', display: 'flex', flexDirection: 'column' }}>
          <h2 style={{ marginBottom: '20px', fontSize: '2rem' }}>Pollution Hotspot Map</h2>
          <div style={{ flex: 1, borderRadius: '12px', overflow: 'hidden' }}>
            <MapViewer />
          </div>
        </div>
      </div>
    </ProtectedRoute>
  );
}
