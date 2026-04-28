'use client';

import { useState, useCallback } from 'react';
import dynamic from 'next/dynamic';
import PageLoader from '@/components/PageLoader';

const MapViewer = dynamic(() => import('@/components/MapViewer'), { ssr: false });

export default function ReporterMapPage() {
  const [mapReady, setMapReady] = useState(false);
  const handleReady = useCallback(() => setMapReady(true), []);

  return (
    <div style={{ padding: '32px 36px', height: '100%', display: 'flex', flexDirection: 'column' }}>
      <PageLoader visible={!mapReady} />

      <h2 style={{
        marginBottom: '20px',
        fontSize: '1.4rem',
        fontWeight: 700,
        color: 'var(--col-text)',
        letterSpacing: '-0.02em',
        flexShrink: 0,
      }}>
        Live Map
      </h2>

      <div style={{
        flex: 1,
        borderRadius: '4px',
        overflow: 'hidden',
        border: '1px solid var(--col-border)',
        minHeight: 'calc(100vh - 160px)',
      }}>
        <MapViewer onReady={handleReady} />
      </div>
    </div>
  );
}
