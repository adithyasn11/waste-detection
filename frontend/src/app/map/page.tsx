'use client';

import { useState, useCallback } from 'react';
import dynamic from 'next/dynamic';
import ProtectedRoute from '@/components/ProtectedRoute';
import PageLoader from '@/components/PageLoader';
import { usePageTransitionLoader } from '@/lib/usePageTransitionLoader';

// MapViewer must be client-only (Leaflet requires window)
const MapViewer = dynamic(() => import('@/components/MapViewer'), { ssr: false });

export default function MapPage() {
  const [mapReady, setMapReady] = useState(false);
  const handleReady = useCallback(() => setMapReady(true), []);
  const loaderVisible = usePageTransitionLoader(!mapReady);

  return (
    <ProtectedRoute roles={['user', 'reporter', 'admin']}>
      {/* Loader stays visible until geolocation settled + tiles loaded at user position */}
      <PageLoader visible={loaderVisible} />

      <div style={{
        paddingTop: '80px',
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        boxSizing: 'border-box',
        background: 'radial-gradient(ellipse 900px 460px at 50% 12%, rgba(201,169,110,0.08), transparent 70%), var(--col-bg)',
      }}>
        <div style={{
          flex: 1,
          maxWidth: '1200px',
          width: '100%',
          margin: '0 auto',
          padding: '24px 24px 24px',
          display: 'flex',
          flexDirection: 'column',
          minHeight: 0,
        }}>
          <h2 style={{
            margin: '0 0 16px',
            fontSize: 'clamp(2.2rem, 4vw, 3.2rem)',
            fontFamily: 'var(--font-display)',
            fontWeight: 300,
            color: 'var(--col-text)',
            letterSpacing: '-0.04em',
            lineHeight: 1.05,
            flexShrink: 0,
          }}>
            Pollution Hotspot Map<span style={{ color: 'var(--col-primary)' }}>.</span>
          </h2>
          <p style={{
            margin: '0 0 14px',
            color: 'rgba(240,234,226,0.84)',
            fontSize: '0.84rem',
            lineHeight: 1.65,
            letterSpacing: '0.01em',
          }}>
            Live environmental intelligence with high-contrast marker visibility and premium theme styling.
          </p>

          <div style={{
            flex: 1,
            borderRadius: '4px',
            overflow: 'hidden',
            border: '1px solid rgba(201,169,110,0.28)',
            minHeight: 0,
            boxShadow: '0 18px 56px rgba(0,0,0,0.45)',
          }}>
            <MapViewer onReady={handleReady} />
          </div>
        </div>
      </div>
    </ProtectedRoute>
  );
}
