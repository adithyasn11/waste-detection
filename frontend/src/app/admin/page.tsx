'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { getStats, getReports, getLogs, type AdminStats, type AdminReport, type AdminLog } from '@/lib/admin-api';
import styles from './admin.module.css';

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function actionColor(action: string): string {
  if (action.includes('approve') || action.includes('completed_cleanup')) return '#22c55e';
  if (action.includes('reject')) return '#ef4444';
  if (action.includes('flag')) return '#a855f7';
  if (action.includes('suspend')) return '#f97316';
  if (action.includes('signup')) return '#06b6d4';
  if (action.includes('report')) return '#ec4899';
  if (action.includes('cleanup')) return '#14b8a6';
  return '#3b82f6';
}

function actionLabel(action: string): string {
  if (action.startsWith('approve_report')) return 'Approved a report';
  if (action.startsWith('reject_report')) return 'Rejected a report';
  if (action.startsWith('flag_report')) return 'Flagged a report';
  if (action.startsWith('update_user')) return 'Updated a user';
  if (action === 'created_report') return 'Submitted a new report';
  if (action === 'user_signup') return 'New user registered';
  if (action === 'reporter_signup') return 'New reporter registered';
  if (action === 'created_cleanup') return 'Created a cleanup task';
  if (action === 'completed_cleanup') return 'Completed a cleanup task';
  return action.replace(/_/g, ' ');
}

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [pendingReports, setPendingReports] = useState<AdminReport[]>([]);
  const [recentLogs, setRecentLogs] = useState<AdminLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const [s, r, l] = await Promise.all([
        getStats(),
        getReports({ limit: 5, status: 'pending', submitted_by_role: 'user' }),
        getLogs({ limit: 10 }),
      ]);
      setStats(s);
      setPendingReports(r.reports);
      setRecentLogs(l.logs);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) {
    return <div className={styles.loading}><div className={styles.spinner} /><span>Loading dashboard...</span></div>;
  }

  if (error) {
    return (
      <div>
        <div className={styles.error}>{error}</div>
        <button className={`${styles.btn} ${styles.btnPrimary}`} onClick={load}>Retry</button>
      </div>
    );
  }

  const kpis = stats ? [
    { label: 'Total Reports', value: stats.total_reports, color: '#3b82f6' },
    { label: 'Pending Review', value: stats.pending_reports, color: '#f59e0b', urgent: stats.pending_reports > 0 },
    { label: 'Approved', value: stats.approved_reports, color: '#22c55e' },
    { label: 'Rejected', value: stats.rejected_reports, color: '#ef4444' },
    { label: 'Flagged', value: stats.flagged_reports, color: '#a855f7' },
    { label: 'Total Users', value: stats.total_users, color: '#6366f1' },
    { label: 'Open Cleanups', value: stats.open_cleanups, color: '#06b6d4' },
    { label: 'Completed Cleanups', value: stats.total_cleanups, color: '#22c55e' },
  ] : [];

  return (
    <div>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Dashboard</h1>
        <p className={styles.pageSubtitle}>Platform overview and quick actions</p>
      </div>

      {/* KPI Cards */}
      <div className={styles.kpiGrid}>
        {kpis.map((kpi) => (
          <div key={kpi.label} className={styles.kpiCard} style={kpi.urgent ? { borderColor: 'rgba(245, 158, 11, 0.3)' } : {}}>
            <div className={styles.kpiLabel}>{kpi.label}</div>
            <div className={styles.kpiValue} style={{ color: kpi.color }}>{kpi.value}</div>
          </div>
        ))}
      </div>

      {/* Quick Actions */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 28, flexWrap: 'wrap' }}>
        <Link href="/admin/reports" className={`${styles.btn} ${styles.btnPrimary}`}>
          Review Pending Reports {stats && stats.pending_reports > 0 && `(${stats.pending_reports})`}
        </Link>
        <Link href="/admin/users" className={`${styles.btn} ${styles.btnGhost}`}>Manage Users</Link>
        <Link href="/admin/cleanup" className={`${styles.btn} ${styles.btnGhost}`}>Cleanup Tasks</Link>
        <Link href="/admin/hotspots" className={`${styles.btn} ${styles.btnGhost}`}>View Hotspots</Link>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
        {/* Pending Reports */}
        <div className={styles.tableWrap}>
          <div className={styles.tableToolbar}>
            <span className={styles.tableTitle}>Pending Reports</span>
            <Link href="/admin/reports?status=pending" className={`${styles.btn} ${styles.btnSmall} ${styles.btnGhost}`}>View All</Link>
          </div>
          {pendingReports.length === 0 ? (
            <div className={styles.empty}>
              <div className={styles.emptyTitle}>No pending reports</div>
              <div className={styles.emptyText}>All reports have been reviewed</div>
            </div>
          ) : (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Location</th>
                  <th>Severity</th>
                  <th>Objects</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                {pendingReports.map((r) => (
                  <tr key={r.id}>
                    <td style={{ maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {r.address || `${r.latitude.toFixed(3)}, ${r.longitude.toFixed(3)}`}
                    </td>
                    <td>
                      <span className={`${styles.badge} ${styles[`badge${r.severity.charAt(0).toUpperCase() + r.severity.slice(1)}` as keyof typeof styles] || ''}`}>
                        {r.severity}
                      </span>
                    </td>
                    <td>{r.total_objects}</td>
                    <td style={{ color: 'var(--col-text-muted)', fontSize: '0.75rem' }}>{timeAgo(r.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Recent Activity */}
        <div className={styles.tableWrap}>
          <div className={styles.tableToolbar}>
            <span className={styles.tableTitle}>Recent Activity</span>
            <Link href="/admin/logs" className={`${styles.btn} ${styles.btnSmall} ${styles.btnGhost}`}>View All</Link>
          </div>
          {recentLogs.length === 0 ? (
            <div className={styles.empty}>
              <div className={styles.emptyTitle}>No activity yet</div>
              <div className={styles.emptyText}>Admin actions will appear here</div>
            </div>
          ) : (
            <div className={styles.activityList}>
              {recentLogs.map((log) => (
                <div key={log.id} className={styles.activityItem}>
                  <div className={styles.activityDot} style={{ background: actionColor(log.action) }} />
                  <div className={styles.activityContent}>
                    <div className={styles.activityText}>{actionLabel(log.action)}</div>
                    <div className={styles.activityTime}>{timeAgo(log.created_at)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
