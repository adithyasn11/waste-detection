'use client';

import { useEffect, useState, useCallback } from 'react';
import styles from '../admin.module.css';

interface AnalyticsData {
  total_reports: number;
  total_users: number;
  approval_rate: number;
  severity_breakdown: Record<string, number>;
  class_breakdown: Record<string, number>;
  status_breakdown: Record<string, number>;
  role_breakdown: Record<string, number>;
}

const SEVERITY_COLORS: Record<string, string> = {
  low: '#22c55e',
  medium: '#f59e0b',
  high: '#f97316',
  critical: '#ef4444',
};

const STATUS_COLORS: Record<string, string> = {
  pending: '#f59e0b',
  approved: '#22c55e',
  rejected: '#ef4444',
  flagged: '#a855f7',
};

const CLASS_COLORS: Record<string, string> = {
  general_waste: '#6366f1',
  plastic_bag: '#06b6d4',
  plastic_bottle: '#3b82f6',
  unknown: '#6b7280',
};

const ROLE_COLORS: Record<string, string> = {
  user: '#9ca3af',
  reporter: '#3b82f6',
  admin: '#a855f7',
};

function BarChart({ data, colors, label }: { data: Record<string, number>; colors: Record<string, string>; label: string }) {
  const entries = Object.entries(data).sort((a, b) => b[1] - a[1]);
  const max = Math.max(...entries.map(([, v]) => v), 1);

  return (
    <div className={styles.card}>
      <div className={styles.cardHeader}>
        <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>{label}</div>
      </div>
      <div className={styles.cardBody}>
        {entries.length === 0 ? (
          <div style={{ color: 'var(--col-text-dim)', fontSize: '0.8rem' }}>No data</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {entries.map(([key, value]) => (
              <div key={key}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span style={{ fontSize: '0.78rem', textTransform: 'capitalize' }}>{key.replace(/_/g, ' ')}</span>
                  <span style={{ fontSize: '0.78rem', fontWeight: 700 }}>{value}</span>
                </div>
                <div style={{ height: 6, background: 'rgba(255,255,255,0.06)', borderRadius: 3, overflow: 'hidden' }}>
                  <div
                    style={{
                      height: '100%',
                      width: `${(value / max) * 100}%`,
                      background: colors[key] || '#6b7280',
                      borderRadius: 3,
                      transition: 'width 0.5s ease',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function AdminAnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await fetch('/api/admin/analytics/overview', { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to load analytics');
      setData(await res.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) {
    return <div className={styles.loading}><div className={styles.spinner} /><span>Loading analytics...</span></div>;
  }

  if (error) {
    return (
      <div>
        <div className={styles.error}>{error}</div>
        <button className={`${styles.btn} ${styles.btnPrimary}`} onClick={load}>Retry</button>
      </div>
    );
  }

  if (!data) return null;
  const classCount = Object.entries(data.class_breakdown).filter(([name, count]) => name !== 'unknown' && count > 0).length;

  return (
    <div>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Analytics</h1>
        <p className={styles.pageSubtitle}>Platform-wide statistics and trends</p>
      </div>

      {/* Top-level KPIs */}
      <div className={styles.kpiGrid} style={{ marginBottom: 24 }}>
        <div className={styles.kpiCard}>
          <div className={styles.kpiLabel}>Total Reports</div>
          <div className={styles.kpiValue}>{data.total_reports}</div>
        </div>
        <div className={styles.kpiCard}>
          <div className={styles.kpiLabel}>Total Users</div>
          <div className={styles.kpiValue}>{data.total_users}</div>
        </div>
        <div className={styles.kpiCard}>
          <div className={styles.kpiLabel}>Approval Rate</div>
          <div className={styles.kpiValue} style={{ color: '#22c55e' }}>
            {`${data.approval_rate}%`}
          </div>
        </div>
        <div className={styles.kpiCard}>
          <div className={styles.kpiLabel}>Detection Classes</div>
          <div className={styles.kpiValue}>{classCount}</div>
        </div>
      </div>

      {/* Charts Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(380px, 1fr))', gap: 16 }}>
        <BarChart data={data.status_breakdown} colors={STATUS_COLORS} label="Reports by Status" />
        <BarChart data={data.severity_breakdown} colors={SEVERITY_COLORS} label="Reports by Severity" />
        <BarChart data={data.class_breakdown} colors={CLASS_COLORS} label="Detection Classes" />
        <BarChart data={data.role_breakdown} colors={ROLE_COLORS} label="Users by Role" />
      </div>
    </div>
  );
}
