'use client';

import dynamic from 'next/dynamic';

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
    <div style={{ padding: '32px 36px', height: '100%', display: 'flex', flexDirection: 'column' }}>
      <h2 style={{ marginBottom: '20px', fontSize: '1.4rem', fontWeight: 700, color: 'var(--col-text)', letterSpacing: '-0.02em' }}>Live Map</h2>
      <div style={{ flex: 1, borderRadius: '8px', overflow: 'hidden', minHeight: 'calc(100vh - 160px)' }}>
        <MapViewer />
      </div>
    </div>
  );
}
