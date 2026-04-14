'use client';

import { useEffect, useState, useRef } from 'react';

interface Report {
  id: string;
  image_url: string | null;
  video_url: string | null;
  media_type: string | null;
  address: string | null;
  city: string | null;
  severity: string;
  description: string | null;
  status: string;
  estimated_waste_kg: number | null;
  detection_rating: number | null;
  created_at: string;
}

const SEVERITY_COLOR: Record<string, string> = {
  low: '#4ade80',
  medium: '#fbbf24',
  high: '#fb923c',
  critical: '#f87171',
};

function VideoModal({ url, onClose }: { url: string; onClose: () => void }) {
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  return (
    <div
      ref={overlayRef}
      onClick={(e) => e.target === overlayRef.current && onClose()}
      style={{
        position: 'fixed', inset: 0, zIndex: 1000,
        background: 'rgba(0,0,0,0.92)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '24px',
      }}
    >
      <button
        onClick={onClose}
        style={{
          position: 'absolute', top: 20, right: 24,
          background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.2)',
          borderRadius: '50%', width: 40, height: 40,
          color: '#fff', fontSize: '1.1rem', cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          lineHeight: 1,
        }}
        aria-label="Close"
      >✕</button>
      <video
        src={url}
        controls
        autoPlay
        style={{
          maxWidth: '92vw', maxHeight: '88vh',
          borderRadius: 10,
          boxShadow: '0 24px 80px rgba(0,0,0,0.8)',
          background: '#000',
        }}
      />
    </div>
  );
}

function ImageModal({ url, onClose }: { url: string; onClose: () => void }) {
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  return (
    <div
      ref={overlayRef}
      onClick={(e) => e.target === overlayRef.current && onClose()}
      style={{
        position: 'fixed', inset: 0, zIndex: 1000,
        background: 'rgba(0,0,0,0.92)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '24px',
      }}
    >
      <button
        onClick={onClose}
        style={{
          position: 'absolute', top: 20, right: 24,
          background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.2)',
          borderRadius: '50%', width: 40, height: 40,
          color: '#fff', fontSize: '1.1rem', cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}
        aria-label="Close"
      >✕</button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt="Report media"
        style={{
          maxWidth: '92vw', maxHeight: '88vh',
          borderRadius: 10,
          objectFit: 'contain',
          boxShadow: '0 24px 80px rgba(0,0,0,0.8)',
        }}
      />
    </div>
  );
}

function ReportCard({ report, onOpenMedia }: {
  report: Report;
  onOpenMedia: (type: 'video' | 'image', url: string) => void;
}) {
  const isVideo = report.media_type === 'video' || !!report.video_url;
  const thumbUrl = report.image_url;
  const playUrl = isVideo ? report.video_url : report.image_url;
  const sevColor = SEVERITY_COLOR[report.severity] || '#888';
  const date = new Date(report.created_at).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric',
  });

  return (
    <div style={{
      background: 'var(--col-card)',
      border: '1px solid var(--col-border)',
      borderRadius: 12,
      overflow: 'hidden',
      display: 'flex',
      flexDirection: 'column',
    }}>
      {/* Media area — portrait aspect 3:4 */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          paddingBottom: '133.33%', // 3:4 portrait
          background: 'var(--col-surface)',
          cursor: playUrl ? 'pointer' : 'default',
        }}
        onClick={() => playUrl && onOpenMedia(isVideo ? 'video' : 'image', playUrl)}
      >
        <div style={{ position: 'absolute', inset: 0 }}>
          {thumbUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={thumbUrl}
              alt=""
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
          ) : (
            <div style={{
              width: '100%', height: '100%',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: 'var(--col-text-dim)',
            }}>
              <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.3 }}>
                <rect x="3" y="3" width="18" height="18" rx="2" />
                <circle cx="8.5" cy="8.5" r="1.5" />
                <polyline points="21 15 16 10 5 21" />
              </svg>
            </div>
          )}

          {/* Play button overlay for video */}
          {isVideo && playUrl && (
            <div style={{
              position: 'absolute', inset: 0,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: 'rgba(0,0,0,0.3)',
            }}>
              <div style={{
                width: 52, height: 52, borderRadius: '50%',
                background: 'rgba(255,255,255,0.92)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: '0 4px 20px rgba(0,0,0,0.4)',
              }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="#111" style={{ marginLeft: 3 }}>
                  <polygon points="5 3 19 12 5 21 5 3" />
                </svg>
              </div>
            </div>
          )}

          {/* Image enlarge hint */}
          {!isVideo && thumbUrl && (
            <div style={{
              position: 'absolute', top: 8, right: 8,
              background: 'rgba(0,0,0,0.55)',
              borderRadius: 6, padding: '3px 7px',
              display: 'flex', alignItems: 'center', gap: 4,
            }}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                <polyline points="15 3 21 3 21 9" />
                <polyline points="9 21 3 21 3 15" />
                <line x1="21" y1="3" x2="14" y2="10" />
                <line x1="3" y1="21" x2="10" y2="14" />
              </svg>
            </div>
          )}

          {/* Video badge */}
          {isVideo && (
            <div style={{
              position: 'absolute', top: 8, left: 8,
              background: 'rgba(0,0,0,0.65)',
              borderRadius: 6, padding: '2px 8px',
              fontSize: '0.62rem', fontWeight: 700, color: '#fff',
              letterSpacing: '0.08em', textTransform: 'uppercase',
              display: 'flex', alignItems: 'center', gap: 4,
            }}>
              <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
                <polygon points="23 7 16 12 23 17 23 7" />
                <rect x="1" y="5" width="15" height="14" rx="2" ry="2" fill="currentColor" />
              </svg>
              Video
            </div>
          )}
        </div>
      </div>

      {/* Card body */}
      <div style={{ padding: '14px 14px 16px', flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {/* Severity + Status row */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{
            padding: '2px 10px', borderRadius: 20,
            fontSize: '0.63rem', fontWeight: 700, textTransform: 'capitalize',
            background: `${sevColor}22`, color: sevColor,
          }}>{report.severity}</span>
          <span style={{
            padding: '2px 10px', borderRadius: 20,
            fontSize: '0.63rem', fontWeight: 600, textTransform: 'capitalize',
            background: 'rgba(255,255,255,0.05)', color: 'var(--col-text-dim)',
            border: '1px solid var(--col-border)',
          }}>{report.status}</span>
        </div>

        {/* Location */}
        <div style={{ fontSize: '0.78rem', fontWeight: 500, color: 'var(--col-text)', lineHeight: 1.4, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
          {report.address || report.city || 'Unknown location'}
        </div>

        {/* Description */}
        {report.description && (
          <div style={{ fontSize: '0.72rem', color: 'var(--col-text-dim)', lineHeight: 1.4, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
            {report.description}
          </div>
        )}

        {/* Footer */}
        <div style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 6, borderTop: '1px solid var(--col-border)' }}>
          <span style={{ fontSize: '0.68rem', color: 'var(--col-text-dim)' }}>{date}</span>
          {report.estimated_waste_kg != null && (
            <span style={{ fontSize: '0.68rem', color: 'var(--col-text-dim)' }}>
              ~{report.estimated_waste_kg} kg
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export default function MyReportsPage() {
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modal, setModal] = useState<{ type: 'video' | 'image'; url: string } | null>(null);

  useEffect(() => {
    fetch('/api/reports/my/list?limit=50', { credentials: 'include' })
      .then(r => r.json())
      .then(d => setReports(d.reports || []))
      .catch(() => setError('Failed to load reports.'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div style={{ padding: '32px 36px' }}>
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--col-text)', letterSpacing: '-0.02em', marginBottom: 4 }}>
          My Reports
        </h1>
        <p style={{ fontSize: '0.82rem', color: 'var(--col-text-muted)' }}>
          All field reports you have submitted.
        </p>
      </div>

      {loading && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--col-text-muted)', fontSize: '0.85rem', padding: '40px 0' }}>
          <style>{`@keyframes rSpin { to { transform: rotate(360deg); } }`}</style>
          <div style={{ width: 16, height: 16, border: '2px solid var(--col-border)', borderTopColor: 'var(--col-primary)', borderRadius: '50%', animation: 'rSpin 0.7s linear infinite' }} />
          Loading reports…
        </div>
      )}

      {error && (
        <div style={{ padding: '12px 16px', background: 'rgba(220,38,38,0.09)', border: '1px solid rgba(220,38,38,0.18)', borderRadius: 6, color: '#f87171', fontSize: '0.82rem' }}>
          {error}
        </div>
      )}

      {!loading && !error && reports.length === 0 && (
        <div style={{ textAlign: 'center', padding: '60px 24px', color: 'var(--col-text-muted)' }}>
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.25, margin: '0 auto 16px', display: 'block' }}>
            <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" /><polyline points="14 2 14 8 20 8" />
          </svg>
          <p style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--col-text)', marginBottom: 4 }}>No reports yet</p>
          <p style={{ fontSize: '0.8rem' }}>Submit your first field report to see it here.</p>
        </div>
      )}

      {!loading && reports.length > 0 && (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
          gap: 18,
        }}>
          {reports.map(r => (
            <ReportCard
              key={r.id}
              report={r}
              onOpenMedia={(type, url) => setModal({ type, url })}
            />
          ))}
        </div>
      )}

      {modal?.type === 'video' && (
        <VideoModal url={modal.url} onClose={() => setModal(null)} />
      )}
      {modal?.type === 'image' && (
        <ImageModal url={modal.url} onClose={() => setModal(null)} />
      )}
    </div>
  );
}
