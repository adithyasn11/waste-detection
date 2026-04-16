'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/ProtectedRoute';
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

const SEVERITY_COLOR: Record<string, string> = {
  low: '#4ade80', medium: '#fbbf24', high: '#fb923c', critical: '#f87171',
};

const SEVERITY_BG: Record<string, string> = {
  low: 'rgba(34,197,94,0.18)', medium: 'rgba(251,191,36,0.18)',
  high: 'rgba(251,146,60,0.18)', critical: 'rgba(248,113,113,0.18)',
};

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString('en', { month: 'short', day: 'numeric' });
}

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

function MyReportsList() {
  const [reports, setReports] = useState<Report[]>([]);
  const [count, setCount]     = useState(0);
  const [offset, setOffset]   = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState('');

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

  // Derive stats from loaded page (approximate — uses current page only)
  const approved = reports.filter(r => r.status === 'approved').length;
  const pending  = reports.filter(r => r.status === 'pending').length;
  const rejected = reports.filter(r => r.status === 'rejected').length;

  return (
    <main className={styles.page}>

      {/* Header */}
      <div className={styles.header}>
        <h1 className={styles.title}>My Reports</h1>
        <p className={styles.subtitle}>
          Your submitted waste detections — track their review status and see them on the map once approved.
        </p>
      </div>

      {/* Stats strip — only show when we have data */}
      {!loading && reports.length > 0 && (
        <div className={styles.stats}>
          <div className={styles.statCard}>
            <span className={styles.statNum}>{count}</span>
            <span className={styles.statLabel}>Total</span>
          </div>
          <div className={styles.statCard}>
            <span className={styles.statNum} style={{ color: '#fbbf24' }}>{pending}</span>
            <span className={styles.statLabel}>Pending</span>
          </div>
          <div className={styles.statCard}>
            <span className={styles.statNum} style={{ color: '#4ade80' }}>{approved}</span>
            <span className={styles.statLabel}>Approved</span>
          </div>
          <div className={styles.statCard}>
            <span className={styles.statNum} style={{ color: '#f87171' }}>{rejected}</span>
            <span className={styles.statLabel}>Rejected</span>
          </div>
        </div>
      )}

      {error && <div className={styles.error}>{error}</div>}

      {loading ? (
        <div className={styles.center}>
          <div className={styles.spinner} />
          <span>Loading your reports…</span>
        </div>
      ) : reports.length === 0 ? (
        <div className={styles.empty}>
          <div className={styles.emptyIcon}>📋</div>
          <div className={styles.emptyTitle}>No reports yet</div>
          <p style={{ color: 'var(--col-text-muted)', fontSize: '0.875rem', margin: 0 }}>
            Use{' '}
            <Link href="/detect" style={{ color: 'var(--col-primary)', textDecoration: 'none', fontWeight: 600 }}>
              AI Detection
            </Link>{' '}
            to submit your first waste report.
          </p>
        </div>
      ) : (
        <>
          <div className={styles.grid}>
            {reports.map((r) => (
              <Link key={r.id} href={`/my-reports/${r.id}`} className={styles.card}>

                {/* Image / portrait area */}
                <div className={styles.cardMedia}>
                  {r.image_url ? (
                    <img src={r.image_url} alt="Report photo" className={styles.cardImg} />
                  ) : (
                    <div className={styles.cardImgPlaceholder}>🗑️</div>
                  )}

                  {/* Gradient scrim */}
                  <div className={styles.cardScrim} />

                  {/* Status badge overlay */}
                  <span className={`${styles.cardStatusBadge} ${statusBadgeClass(r.status)}`}>
                    {statusLabel(r.status)}
                  </span>

                  {/* Waste estimate overlay */}
                  {r.estimated_waste_kg != null && (
                    <span className={styles.cardWaste}>~{r.estimated_waste_kg} kg</span>
                  )}

                  {/* Severity colour bar */}
                  <div
                    className={styles.cardSeverityBar}
                    style={{ background: SEVERITY_COLOR[r.severity] || '#888' }}
                  />
                </div>

                {/* Card body */}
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
              </Link>
            ))}
          </div>

          {/* Pagination */}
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
