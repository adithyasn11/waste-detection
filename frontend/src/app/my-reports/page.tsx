'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/ProtectedRoute';
import PageLoader from '@/components/PageLoader';
import { usePageTransitionLoader } from '@/lib/usePageTransitionLoader';
import { timeAgo as istTimeAgo } from '@/lib/date-utils';
import styles from './my-reports.module.css';

const LIMIT = 12;

interface Report {
  id: string;
  image_url: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  severity: string;
  status: string;
  estimated_waste_kg: number | null;
  description: string | null;
  created_at: string;
}

interface Detection {
  id: string;
  class_name: string;
  confidence: number;
}

interface ReportDetail extends Report {
  is_flagged: boolean;
  detections: Detection[];
}

const SEVERITY_COLOR: Record<string, string> = {
  low: 'var(--col-primary)', medium: 'var(--col-primary)', high: 'var(--col-primary)', critical: 'var(--col-primary)',
};

const SEVERITY_BG: Record<string, string> = {
  low: 'rgba(201,169,110,0.18)', medium: 'rgba(201,169,110,0.18)',
  high: 'rgba(201,169,110,0.18)', critical: 'rgba(201,169,110,0.18)',
};

const timeAgo = istTimeAgo;

function statusBadgeClass(s: string) {
  if (s === 'approved') return styles.statusApproved;
  if (s === 'rejected') return styles.statusRejected;
  return styles.statusPending;
}

function statusLabel(s: string) {
  if (s === 'approved') return '✓ Approved';
  if (s === 'rejected') return '✕ Rejected';
  return '⏳ Pending';
}

// ─── Report Detail Modal ──────────────────────────────────────────────────────

const MODAL_SPIN = `
  @keyframes _mrModalIn { from { opacity:0; transform:translateY(18px) scale(0.98); } to { opacity:1; transform:translateY(0) scale(1); } }
  @keyframes _mrSpin { to { transform:rotate(360deg); } }
`;

function ReportDetailModal({ reportId, onClose }: { reportId: string; onClose: () => void }) {
  const [report, setReport] = useState<ReportDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true); setError('');
      try {
        const res = await fetch(`/api/reports/my/${reportId}`, { credentials: 'include' });
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || 'Failed to load report');
        const data: ReportDetail = await res.json();
        if (!cancelled) setReport(data);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [reportId]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') onClose(); }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <>
      <style>{MODAL_SPIN}</style>
      <div
        onClick={onClose}
        style={{
          position: 'fixed', inset: 0, zIndex: 900,
          background: 'rgba(0,0,0,0.88)',
          backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)',
          display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
          padding: '80px 20px 40px', overflowY: 'auto',
        }}
      >
        <div
          onClick={e => e.stopPropagation()}
          style={{
            width: '100%', maxWidth: 720,
            background: '#0E0D0F',
            border: '1px solid rgba(201,169,110,0.22)',
            borderRadius: 2, overflow: 'hidden',
            animation: '_mrModalIn 0.32s ease both',
            flexShrink: 0,
          }}
        >
          {/* Gold accent */}
          <div style={{ height: 2, background: 'linear-gradient(90deg, var(--col-primary), rgba(201,169,110,0.3))', opacity: 0.8 }} />

          {/* Header */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '18px 24px 0' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9, letterSpacing: '0.22em', textTransform: 'uppercase', color: 'var(--col-primary)', opacity: 0.75 }}>
              Report Details
            </div>
            <button
              onClick={onClose}
              style={{
                background: 'none', border: '1px solid #1E1B21', cursor: 'pointer',
                color: 'rgba(240,234,226,0.5)', padding: '6px 8px', borderRadius: 1, lineHeight: 0,
                transition: 'border-color 0.2s, color 0.2s',
              }}
              onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.borderColor = 'rgba(201,169,110,0.3)'; (e.currentTarget as HTMLButtonElement).style.color = 'var(--col-primary)'; }}
              onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.borderColor = '#1E1B21'; (e.currentTarget as HTMLButtonElement).style.color = 'rgba(240,234,226,0.5)'; }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M18 6L6 18M6 6l12 12" /></svg>
            </button>
          </div>

          {/* Loading */}
          {loading && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '48px 24px', color: 'var(--col-text-dim)' }}>
              <div style={{ width: 16, height: 16, border: '1.5px solid #2E2933', borderTopColor: 'var(--col-primary)', borderRadius: '50%', animation: '_mrSpin 0.8s linear infinite' }} />
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '0.16em', textTransform: 'uppercase' }}>Loading…</span>
            </div>
          )}

          {/* Error */}
          {!loading && error && (
            <div style={{ padding: '20px 24px', borderLeft: '2px solid var(--col-primary)', background: 'rgba(201,169,110,0.06)', margin: '20px 24px', fontFamily: 'var(--font-body)', fontSize: 13, color: 'var(--col-primary)' }}>
              {error}
            </div>
          )}

          {/* Content */}
          {!loading && report && (
            <div style={{ padding: '20px 24px 28px', display: 'flex', flexDirection: 'column', gap: 16 }}>

              {/* Status notice */}
              {report.status === 'pending' && (
                <div style={{ padding: '14px 16px', borderRadius: 1, background: 'rgba(201,169,110,0.06)', borderLeft: '2px solid var(--col-primary)', display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                  <span style={{ color: 'var(--col-primary)', fontSize: '1.1rem', lineHeight: 1 }}>⏳</span>
                  <div>
                    <div style={{ fontFamily: 'var(--font-body)', fontSize: 13, fontWeight: 700, color: 'var(--col-primary)', marginBottom: 3 }}>Pending Admin Review</div>
                    <div style={{ fontFamily: 'var(--font-body)', fontSize: 12, color: 'rgba(201,169,110,0.65)', lineHeight: 1.55 }}>
                      Your report is in the review queue. Once approved, it will appear on the community map.
                    </div>
                  </div>
                </div>
              )}
              {report.status === 'rejected' && (
                <div style={{ padding: '14px 16px', borderRadius: 1, background: 'rgba(255,255,255,0.03)', borderLeft: '2px solid rgba(255,255,255,0.15)', display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                  <span style={{ color: 'rgba(240,234,226,0.45)', fontSize: '1.1rem', lineHeight: 1 }}>✕</span>
                  <div>
                    <div style={{ fontFamily: 'var(--font-body)', fontSize: 13, fontWeight: 700, color: 'rgba(240,234,226,0.6)', marginBottom: 3 }}>Report Rejected</div>
                    <div style={{ fontFamily: 'var(--font-body)', fontSize: 12, color: 'rgba(240,234,226,0.38)', lineHeight: 1.55 }}>
                      An admin has rejected this report. It will not appear on the map.
                    </div>
                  </div>
                </div>
              )}
              {report.status === 'approved' && (
                <div style={{ padding: '14px 16px', borderRadius: 1, background: 'rgba(201,169,110,0.08)', borderLeft: '2px solid var(--col-primary)', display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                  <span style={{ color: 'var(--col-primary)', fontSize: '1.1rem', lineHeight: 1 }}>✓</span>
                  <div>
                    <div style={{ fontFamily: 'var(--font-body)', fontSize: 13, fontWeight: 700, color: 'var(--col-primary)', marginBottom: 3 }}>Approved & Live on Map</div>
                    <div style={{ fontFamily: 'var(--font-body)', fontSize: 12, color: 'rgba(201,169,110,0.65)', lineHeight: 1.55 }}>
                      Your report has been verified and is now visible on the community map.
                    </div>
                  </div>
                </div>
              )}

              {/* Photo */}
              {report.image_url ? (
                <img
                  src={report.image_url} alt="Report"
                  style={{ width: '100%', maxHeight: 420, objectFit: 'cover', display: 'block', borderRadius: 1, border: '1px solid rgba(201,169,110,0.12)' }}
                />
              ) : (
                <div style={{ width: '100%', height: 180, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '3rem', color: 'rgba(255,255,255,0.08)', background: '#0d0d0d', borderRadius: 1 }}>🗑️</div>
              )}

              {/* Title + meta */}
              <div>
                <h2 style={{ fontFamily: 'var(--font-body)', fontSize: '1.2rem', fontWeight: 700, color: '#F0EAE2', margin: '0 0 12px', letterSpacing: '-0.02em' }}>
                  {report.city || report.address || 'Unknown location'}
                  {report.state ? `, ${report.state}` : ''}
                </h2>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 12 }}>
                  <span className={`${styles.badge} ${styles.statusPending === statusBadgeClass(report.status) ? styles.badgePending : report.status === 'approved' ? styles.badgeApproved : styles.badgeRejected}`}>
                    {statusLabel(report.status)}
                  </span>
                  <span className={`${styles.badge} ${styles.badgePending}`} style={{ color: 'var(--col-primary)' }}>
                    {report.severity}
                  </span>
                  {report.estimated_waste_kg != null && (
                    <span className={`${styles.badge} ${styles.badgePending}`}>
                      ~{report.estimated_waste_kg} kg estimated
                    </span>
                  )}
                  {report.is_flagged && (
                    <span className={`${styles.badge} ${styles.badgeRejected}`}>Flagged</span>
                  )}
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9, color: 'rgba(240,234,226,0.4)', letterSpacing: '0.08em' }}>
                    {timeAgo(report.created_at)}
                  </span>
                </div>
                {report.description && (
                  <p style={{ fontFamily: 'var(--font-body)', fontSize: 14, color: 'rgba(240,234,226,0.65)', lineHeight: 1.7, margin: 0 }}>
                    {report.description}
                  </p>
                )}
              </div>

              {/* Location details */}
              {(report.address || report.city) && (
                <div style={{ padding: '14px 16px', border: '1px solid #1E1B21', borderRadius: 1 }}>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 8, letterSpacing: '0.2em', textTransform: 'uppercase', color: 'var(--col-text-dim)', marginBottom: 8 }}>Location</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontFamily: 'var(--font-body)', fontSize: 13, color: 'rgba(240,234,226,0.72)' }}>
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0118 0z" /><circle cx="12" cy="10" r="3" /></svg>
                    {[report.address, report.city, report.state].filter(Boolean).join(', ')}
                  </div>
                </div>
              )}

              {/* AI Detections */}
              <div style={{ borderTop: '1px solid #1E1B21', paddingTop: 16 }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9, fontWeight: 600, letterSpacing: '0.2em', textTransform: 'uppercase', color: 'var(--col-text-dim)', marginBottom: 12 }}>
                  AI Detections
                </div>
                {report.detections.length === 0 ? (
                  <p style={{ fontFamily: 'var(--font-body)', fontSize: 13, color: 'rgba(240,234,226,0.35)', margin: 0 }}>
                    No detections recorded for this report.
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {report.detections.map(det => (
                      <div key={det.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', border: '1px solid #1E1B21', borderRadius: 1, borderLeft: '2px solid rgba(201,169,110,0.3)' }}>
                        <span style={{ fontFamily: 'var(--font-body)', fontSize: 14, fontWeight: 600, color: '#F0EAE2', textTransform: 'capitalize' }}>
                          {det.class_name.replace(/_/g, ' ')}
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div style={{ width: 80, height: 4, background: '#1E1B21', borderRadius: 2, overflow: 'hidden' }}>
                            <div style={{ width: `${Math.round(det.confidence * 100)}%`, height: '100%', background: 'var(--col-primary)', opacity: 0.7, borderRadius: 2 }} />
                          </div>
                          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'rgba(240,234,226,0.5)', letterSpacing: '0.08em' }}>
                            {Math.round(det.confidence * 100)}%
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

// ─── My Reports List ──────────────────────────────────────────────────────────

function MyReportsList() {
  const [reports, setReports]             = useState<Report[]>([]);
  const [count, setCount]                 = useState(0);
  const [offset, setOffset]               = useState(0);
  const [loading, setLoading]             = useState(true);
  const [error, setError]                 = useState('');
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const loaderVisible = usePageTransitionLoader(loading);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const qs = new URLSearchParams({ limit: String(LIMIT), offset: String(offset) });
      const res = await fetch(`/api/reports/my/list?${qs}`, { credentials: 'include' });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.detail || 'Failed to load reports');
      }
      const data = await res.json();
      setReports(data.reports || []);
      setCount(data.count ?? (data.reports?.length ?? 0));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally { setLoading(false); }
  }, [offset]);

  useEffect(() => { load(); }, [load]);

  const approved = reports.filter(r => r.status === 'approved').length;
  const pending  = reports.filter(r => r.status === 'pending').length;
  const rejected = reports.filter(r => r.status === 'rejected').length;

  return (
    <main className={styles.page}>

      <div className={styles.header}>
        <div className={styles.eyebrow}>Field Reports</div>
        <h1 className={styles.title}>My Reports<span style={{ color: 'var(--col-primary)' }}>.</span></h1>
      </div>

      {!loading && (
        <div className={styles.stats}>
          {[
            { num: count,    label: 'Total' },
            { num: pending,  label: 'Pending' },
            { num: approved, label: 'Approved' },
            { num: rejected, label: 'Rejected' },
          ].map(s => (
            <div key={s.label} className={styles.statCard}>
              <span className={styles.statNum}>{s.num}</span>
              <span className={styles.statLabel}>{s.label}</span>
            </div>
          ))}
        </div>
      )}

      {error && <div className={styles.error}>{error}</div>}

      <PageLoader visible={loaderVisible} />
      {!loading && reports.length === 0 ? (
        <div className={styles.empty}>
          <div className={styles.emptyRule} />
          <div className={styles.emptyText}>
            <p className={styles.emptyHeading}>No reports yet.</p>
            <p className={styles.emptySub}>
              Use{' '}
              <Link href="/detect" className={styles.emptyLink}>AI Detection</Link>
              {' '}to submit your first waste report
            </p>
          </div>
          <div className={styles.emptyRule} />
        </div>
      ) : (
        <>
          <div className={styles.grid}>
            {reports.map((r) => (
              <div
                key={r.id}
                className={styles.card}
                onClick={() => setSelectedReportId(r.id)}
                role="button"
                tabIndex={0}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') setSelectedReportId(r.id); }}
              >
                <div className={styles.cardMedia}>
                  {r.image_url ? (
                    <img src={r.image_url} alt="Report photo" className={styles.cardImg} />
                  ) : (
                    <div className={styles.cardImgPlaceholder}>🗑️</div>
                  )}
                  <div className={styles.cardScrim} />
                  <span className={`${styles.cardStatusBadge} ${statusBadgeClass(r.status)}`}>
                    {statusLabel(r.status)}
                  </span>
                  {r.estimated_waste_kg != null && (
                    <span className={styles.cardWaste}>~{r.estimated_waste_kg} kg</span>
                  )}
                  <div
                    className={styles.cardSeverityBar}
                    style={{ background: SEVERITY_COLOR[r.severity] || '#888' }}
                  />
                </div>
                <div className={styles.cardBody}>
                  <p className={styles.cardLocation}>
                    {r.city || r.address || 'Unknown location'}
                    {r.state ? `, ${r.state}` : ''}
                  </p>
                  <div className={styles.cardRow}>
                    <span className={styles.cardTime}>{timeAgo(r.created_at)}</span>
                    <span
                      className={styles.cardSeverity}
                      style={{
                        color: SEVERITY_COLOR[r.severity] || '#888',
                        borderColor: SEVERITY_BG[r.severity] || 'var(--col-border)',
                        background: SEVERITY_BG[r.severity] || 'transparent',
                      }}
                    >
                      {r.severity}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className={styles.pagination}>
            <span className={styles.paginationInfo}>
              {offset + 1}–{offset + reports.length} of {count} reports
            </span>
            <div className={styles.paginationBtns}>
              <button
                className={`${styles.btn} ${styles.btnSmall} ${styles.btnGhost}`}
                disabled={offset === 0}
                onClick={() => setOffset(Math.max(0, offset - LIMIT))}
              >← Previous</button>
              <button
                className={`${styles.btn} ${styles.btnSmall} ${styles.btnGhost}`}
                disabled={offset + reports.length >= count}
                onClick={() => setOffset(offset + LIMIT)}
              >Next →</button>
            </div>
          </div>
        </>
      )}

      {/* ── Report Detail Modal ── */}
      {selectedReportId && (
        <ReportDetailModal
          reportId={selectedReportId}
          onClose={() => setSelectedReportId(null)}
        />
      )}
    </main>
  );
}

export default function MyReportsPage() {
  return (
    <ProtectedRoute roles={['user', 'reporter', 'admin']}>
      <MyReportsList />
    </ProtectedRoute>
  );
}
