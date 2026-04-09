'use client';

import { useEffect, useState, useCallback } from 'react';
import styles from '../admin.module.css';

interface ImpactData {
  total_reports: number;
  total_users: number;
  severity_breakdown: Record<string, number>;
  class_breakdown: Record<string, number>;
  status_breakdown: Record<string, number>;
  role_breakdown: Record<string, number>;
}

export default function AdminImpactPage() {
  const [data, setData] = useState<ImpactData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await fetch('/api/admin/analytics/overview', { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to load impact data');
      setData(await res.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) {
    return <div className={styles.loading}><div className={styles.spinner} /><span>Calculating impact...</span></div>;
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

  const approvedCount = data.status_breakdown.approved || 0;
  const totalWasteObjects = Object.values(data.class_breakdown).reduce((a, b) => a + b, 0);

  return (
    <div>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Environmental Impact</h1>
        <p className={styles.pageSubtitle}>Platform-wide impact metrics and contributions</p>
      </div>

      <div className={styles.kpiGrid}>
        <div className={styles.kpiCard}>
          <div className={styles.kpiLabel}>Reports Submitted</div>
          <div className={styles.kpiValue}>{data.total_reports}</div>
        </div>
        <div className={styles.kpiCard}>
          <div className={styles.kpiLabel}>Reports Approved</div>
          <div className={styles.kpiValue} style={{ color: '#22c55e' }}>{approvedCount}</div>
        </div>
        <div className={styles.kpiCard}>
          <div className={styles.kpiLabel}>Waste Objects Detected</div>
          <div className={styles.kpiValue} style={{ color: '#3b82f6' }}>{totalWasteObjects}</div>
        </div>
        <div className={styles.kpiCard}>
          <div className={styles.kpiLabel}>Community Members</div>
          <div className={styles.kpiValue} style={{ color: '#6366f1' }}>{data.total_users}</div>
        </div>
        <div className={styles.kpiCard}>
          <div className={styles.kpiLabel}>Active Reporters</div>
          <div className={styles.kpiValue} style={{ color: '#06b6d4' }}>{data.role_breakdown.reporter || 0}</div>
        </div>
        <div className={styles.kpiCard}>
          <div className={styles.kpiLabel}>Critical Reports</div>
          <div className={styles.kpiValue} style={{ color: '#ef4444' }}>{data.severity_breakdown.critical || 0}</div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginTop: 8 }}>
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>Waste Types Identified</div>
          </div>
          <div className={styles.cardBody}>
            {Object.entries(data.class_breakdown).length === 0 ? (
              <div style={{ color: 'var(--col-text-dim)' }}>No data yet</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {Object.entries(data.class_breakdown).sort((a, b) => b[1] - a[1]).map(([cls, count]) => {
                  const pct = totalWasteObjects > 0 ? Math.round((count / totalWasteObjects) * 100) : 0;
                  return (
                    <div key={cls}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: 4 }}>
                        <span style={{ textTransform: 'capitalize' }}>{cls.replace(/_/g, ' ')}</span>
                        <span><strong>{count}</strong> ({pct}%)</span>
                      </div>
                      <div style={{ height: 6, background: 'rgba(255,255,255,0.06)', borderRadius: 3 }}>
                        <div style={{ height: '100%', width: `${pct}%`, background: '#3b82f6', borderRadius: 3 }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>Severity Distribution</div>
          </div>
          <div className={styles.cardBody}>
            {Object.entries(data.severity_breakdown).length === 0 ? (
              <div style={{ color: 'var(--col-text-dim)' }}>No data yet</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {['critical', 'high', 'medium', 'low'].filter((s) => data.severity_breakdown[s]).map((sev) => {
                  const count = data.severity_breakdown[sev];
                  const pct = data.total_reports > 0 ? Math.round((count / data.total_reports) * 100) : 0;
                  const colors: Record<string, string> = { critical: '#ef4444', high: '#f97316', medium: '#f59e0b', low: '#22c55e' };
                  return (
                    <div key={sev}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: 4 }}>
                        <span style={{ textTransform: 'capitalize' }}>{sev}</span>
                        <span><strong>{count}</strong> ({pct}%)</span>
                      </div>
                      <div style={{ height: 6, background: 'rgba(255,255,255,0.06)', borderRadius: 3 }}>
                        <div style={{ height: '100%', width: `${pct}%`, background: colors[sev], borderRadius: 3 }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
