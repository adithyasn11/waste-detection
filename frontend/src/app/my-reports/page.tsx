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

function severityClass(s: string) {
  if (s === 'low') return styles.badgeLow;
  if (s === 'medium') return styles.badgeMedium;
  if (s === 'high') return styles.badgeHigh;
  if (s === 'critical') return styles.badgeCritical;
  return styles.badgePending;
}

function statusClass(s: string) {
  if (s === 'approved') return styles.badgeApproved;
  if (s === 'rejected') return styles.badgeRejected;
  return styles.badgePending;
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function MyReportsList() {
  const [reports, setReports] = useState<Report[]>([]);
  const [count, setCount] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({ limit: String(LIMIT), offset: String(offset) });
      const res = await fetch(`/api/reports/my/list?${qs}`, { credentials: 'include' });
      if (!res.ok) {
        const j = await res.json().catch(() => ({ detail: 'Failed to load reports' }));
        throw new Error(j.detail || 'Failed to load reports');
      }
      const data = await res.json();
      setReports(data.reports || []);
      setCount(data.count ?? (data.reports?.length ?? 0));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [offset]);

  useEffect(() => { load(); }, [load]);

  return (
    <main className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.title}>My Reports</h1>
        <p className={styles.subtitle}>Your submitted waste reports — click any to view detections and leave feedback</p>
      </div>

      {error && <div className={styles.error}>{error}</div>}

      {loading ? (
        <div className={styles.center}>
          <div className={styles.spinner} />
          <span>Loading reports…</span>
        </div>
      ) : reports.length === 0 ? (
        <div className={styles.empty}>
          <div className={styles.emptyIcon}>📋</div>
          <div className={styles.emptyTitle}>No reports yet</div>
          <p style={{ color: 'var(--col-text-muted)', fontSize: '0.875rem' }}>
            Submit a report from the <Link href="/submit" style={{ color: 'var(--col-accent)' }}>+ Report</Link> page to get started.
          </p>
        </div>
      ) : (
        <>
          <div className={styles.grid}>
            {reports.map((r) => (
              <Link key={r.id} href={`/my-reports/${r.id}`} className={styles.card}>
                {r.image_url ? (
                  <img src={r.image_url} alt="Report" className={styles.cardThumb} />
                ) : (
                  <div className={styles.cardThumbPlaceholder}>🗑️</div>
                )}
                <div className={styles.cardBody}>
                  <div className={styles.cardMeta}>
                    <span className={`${styles.badge} ${statusClass(r.status)}`}>{r.status}</span>
                    <span className={`${styles.badge} ${severityClass(r.severity)}`}>{r.severity}</span>
                    {r.estimated_waste_kg != null && (
                      <span className={`${styles.badge} ${styles.badgePending}`}>{r.estimated_waste_kg} kg</span>
                    )}
                  </div>
                  <p className={styles.cardTitle}>
                    {r.city || r.address || 'Unknown location'}
                    {r.state ? `, ${r.state}` : ''}
                  </p>
                  <p className={styles.cardSub}>{timeAgo(r.created_at)}</p>
                </div>
              </Link>
            ))}
          </div>

          <div className={styles.pagination}>
            <span className={styles.paginationInfo}>
              Showing {reports.length ? offset + 1 : 0}–{offset + reports.length} of {count}
            </span>
            <div className={styles.paginationBtns}>
              <button
                className={`${styles.btn} ${styles.btnSmall} ${styles.btnGhost}`}
                disabled={offset === 0}
                onClick={() => setOffset(Math.max(0, offset - LIMIT))}
              >
                Previous
              </button>
              <button
                className={`${styles.btn} ${styles.btnSmall} ${styles.btnGhost}`}
                disabled={offset + reports.length >= count}
                onClick={() => setOffset(offset + LIMIT)}
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </main>
  );
}

export default function MyReportsPage() {
  return (
    <ProtectedRoute roles={['user', 'admin']}>
      <MyReportsList />
    </ProtectedRoute>
  );
}
