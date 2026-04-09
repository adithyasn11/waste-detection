'use client';

import { useEffect, useState } from 'react';

interface Report {
  id: string;
  image_url: string | null;
  address: string | null;
  city: string | null;
  severity: string;
  status: string;
  description: string | null;
  created_at: string;
}

const SEVERITY_COLOR: Record<string, string> = {
  low: '#4ade80', medium: '#fbbf24', high: '#fb923c', critical: '#f87171',
};
const STATUS_COLOR: Record<string, string> = {
  pending: '#fbbf24', approved: '#4ade80', rejected: '#f87171', flagged: '#c084fc',
};

export default function MyReportsPage() {
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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
          All field reports you have submitted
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
        <div style={{ background: 'var(--col-card)', border: '1px solid var(--col-border)', borderRadius: 8, overflow: 'hidden' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '52px 1fr 110px 90px 150px', padding: '9px 16px', borderBottom: '1px solid var(--col-border)', background: 'rgba(255,255,255,0.02)' }}>
            {['Image', 'Location', 'Severity', 'Status', 'Submitted'].map(h => (
              <span key={h} style={{ fontSize: '0.62rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--col-text-dim)' }}>{h}</span>
            ))}
          </div>
          {reports.map((r, i) => (
            <div
              key={r.id}
              style={{
                display: 'grid', gridTemplateColumns: '52px 1fr 110px 90px 150px',
                padding: '11px 16px',
                borderBottom: i < reports.length - 1 ? '1px solid var(--col-border)' : 'none',
                alignItems: 'center',
              }}
              onMouseEnter={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.02)')}
              onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
            >
              {/* Thumbnail */}
              <div style={{ width: 40, height: 40, borderRadius: 6, overflow: 'hidden', background: 'var(--col-surface)', border: '1px solid var(--col-border)' }}>
                {r.image_url
                  ? <img src={r.image_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  : <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--col-text-dim)', fontSize: 10 }}>—</div>
                }
              </div>
              {/* Location */}
              <div style={{ paddingRight: 12, minWidth: 0 }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 500, color: 'var(--col-text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {r.address || r.city || 'Unknown location'}
                </div>
                {r.description && (
                  <div style={{ fontSize: '0.7rem', color: 'var(--col-text-dim)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: 2 }}>
                    {r.description}
                  </div>
                )}
              </div>
              {/* Severity badge */}
              <span style={{
                display: 'inline-flex', padding: '2px 10px', borderRadius: 20,
                fontSize: '0.67rem', fontWeight: 700, textTransform: 'capitalize',
                background: `${SEVERITY_COLOR[r.severity] || '#888'}22`,
                color: SEVERITY_COLOR[r.severity] || '#888',
              }}>{r.severity}</span>
              {/* Status badge */}
              <span style={{
                display: 'inline-flex', padding: '2px 10px', borderRadius: 20,
                fontSize: '0.67rem', fontWeight: 700, textTransform: 'capitalize',
                background: `${STATUS_COLOR[r.status] || '#888'}22`,
                color: STATUS_COLOR[r.status] || '#888',
              }}>{r.status}</span>
              {/* Date */}
              <span style={{ fontSize: '0.74rem', color: 'var(--col-text-dim)' }}>
                {new Date(r.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
