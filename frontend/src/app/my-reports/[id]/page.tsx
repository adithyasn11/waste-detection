'use client';

import { useEffect, useState, useCallback, use } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/ProtectedRoute';
import styles from '../my-reports.module.css';

interface Detection {
  id: string;
  class_name: string;
  confidence: number;
}

interface Report {
  id: string;
  image_url: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  severity: string;
  status: string;
  is_flagged: boolean;
  estimated_waste_kg: number | null;
  description: string | null;
  created_at: string;
  detections: Detection[];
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

function ReportDetail({ reportId }: { reportId: string }) {
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const reportRes = await fetch(`/api/reports/my/${reportId}`, { credentials: 'include' });
      if (!reportRes.ok) {
        const j = await reportRes.json().catch(() => ({ detail: 'Failed to load report' }));
        throw new Error(j.detail || 'Report not found');
      }
      const reportData: Report = await reportRes.json();
      setReport(reportData);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [reportId]);

  useEffect(() => { load(); }, [load]);

  if (loading) {
    return (
      <main className={styles.detailPage}>
        <div className={styles.center}><div className={styles.spinner} /><span>Loading…</span></div>
      </main>
    );
  }

  if (error || !report) {
    return (
      <main className={styles.detailPage}>
        <Link href="/my-reports" className={styles.backLink}>← My Reports</Link>
        <div className={styles.error}>{error || 'Report not found'}</div>
      </main>
    );
  }

  return (
    <main className={styles.detailPage}>
      <Link href="/my-reports" className={styles.backLink}>← My Reports</Link>

      <div className={styles.detailCard}>
        {report.image_url ? (
          <img src={report.image_url} alt="Report" className={styles.detailImage} />
        ) : (
          <div className={styles.detailImagePlaceholder}>🗑️</div>
        )}
        <div className={styles.detailBody}>
          <h1 className={styles.detailTitle}>
            {report.city || report.address || 'Unknown location'}
            {report.state ? `, ${report.state}` : ''}
          </h1>
          <div className={styles.detailMeta}>
            <span className={`${styles.badge} ${statusClass(report.status)}`}>{report.status}</span>
            <span className={`${styles.badge} ${severityClass(report.severity)}`}>{report.severity}</span>
            {report.estimated_waste_kg != null && (
              <span className={`${styles.badge} ${styles.badgePending}`}>{report.estimated_waste_kg} kg estimated</span>
            )}
            {report.is_flagged && (
              <span className={`${styles.badge} ${styles.badgeRejected}`}>Flagged</span>
            )}
            <span style={{ fontSize: '0.75rem', color: 'var(--col-text-muted)' }}>{timeAgo(report.created_at)}</span>
          </div>
          {report.description && <p className={styles.detailDesc}>{report.description}</p>}
        </div>
      </div>

      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>AI Detections</h2>
        <p style={{ color: 'var(--col-text-muted)', fontSize: '0.8rem', margin: '0 0 12px' }}>
          Detection feedback is now collected during report submission.
        </p>

        {report.detections.length === 0 ? (
          <p style={{ color: 'var(--col-text-muted)', fontSize: '0.875rem', margin: 0 }}>
            No detections were found in this report.
          </p>
        ) : (
          <div className={styles.detectionList}>
            {report.detections.map((det) => (
              <div key={det.id} className={styles.detectionRow}>
                <div className={styles.detectionHeader}>
                  <div>
                    <span className={styles.detectionName}>{det.class_name.replace(/_/g, ' ')}</span>
                    <span className={styles.detectionConf} style={{ marginLeft: 10 }}>
                      {Math.round(det.confidence * 100)}% confidence
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

export default function MyReportDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <ProtectedRoute roles={['user', 'admin']}>
      <ReportDetail reportId={id} />
    </ProtectedRoute>
  );
}
