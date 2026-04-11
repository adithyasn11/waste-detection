'use client';

import { useEffect, useState, useCallback } from 'react';
import { getCsrfToken } from '@/lib/auth-utils';
import styles from '../admin.module.css';

interface DuplicatePair {
  id: string;
  report_a_id: string;
  report_b_id: string;
  similarity_score: number;
  distance_meters?: number;
  status: string;
  reviewed_by: string | null;
  created_at: string;
}

const STATUS_TABS = [
  { value: '', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'dismissed', label: 'Dismissed' },
];

export default function AdminDuplicatesPage() {
  const [duplicates, setDuplicates] = useState<DuplicatePair[]>([]);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const qs = new URLSearchParams();
      if (statusFilter) qs.set('status', statusFilter);
      const res = await fetch(`/api/duplicates?${qs}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to load duplicates');
      const data = await res.json();
      setDuplicates(data.duplicates || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => { load(); }, [load]);

  const handleScan = async () => {
    setScanning(true);
    setError('');
    try {
      const csrf = getCsrfToken();
      const res = await fetch('/api/duplicates/detect', {
        method: 'POST',
        credentials: 'include',
        headers: csrf ? { 'X-CSRF-Token': csrf } : {},
      });
      if (!res.ok) throw new Error('Scan failed');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Scan failed');
    } finally {
      setScanning(false);
    }
  };

  const handleReview = async (id: string, action: 'confirm' | 'dismiss') => {
    setActionLoading(id + action);
    try {
      const csrf = getCsrfToken();
      const res = await fetch(`/api/duplicates/${id}/review`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) throw new Error('Action failed');
      const updated = await res.json();
      setDuplicates(prev => prev.map(d => d.id === id ? { ...d, status: updated.status } : d));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed');
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div>
      <div className={styles.pageHeader}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <h1 className={styles.pageTitle}>Duplicate Reports</h1>
            <p className={styles.pageSubtitle}>Review and action near-duplicate report pairs detected by proximity analysis</p>
          </div>
          <button
            className={`${styles.btn} ${styles.btnPrimary}`}
            onClick={handleScan}
            disabled={scanning}
          >
            {scanning ? 'Scanning...' : '🔍 Scan Now'}
          </button>
        </div>
      </div>

      {error && <div className={styles.error}>{error}</div>}

      <div className={styles.filterTabs}>
        {STATUS_TABS.map(tab => (
          <button
            key={tab.value}
            className={`${styles.filterTab} ${statusFilter === tab.value ? styles.filterTabActive : ''}`}
            onClick={() => setStatusFilter(tab.value)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className={styles.loading}><div className={styles.spinner} /><span>Loading duplicates...</span></div>
      ) : duplicates.length === 0 ? (
        <div className={styles.empty}>
          <div className={styles.emptyIcon}>&#128257;</div>
          <div className={styles.emptyTitle}>No duplicates detected</div>
          <div className={styles.emptyText}>
            {statusFilter
              ? `No ${statusFilter} duplicate pairs`
              : 'Click "Scan Now" to detect near-duplicate reports within 100 m of each other'}
          </div>
        </div>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Report A</th>
                <th>Report B</th>
                <th>Similarity</th>
                <th>Distance</th>
                <th>Status</th>
                <th>Detected</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {duplicates.map(d => (
                <tr key={d.id}>
                  <td style={{ fontFamily: 'monospace', fontSize: '0.7rem' }}>{d.report_a_id.slice(0, 8)}…</td>
                  <td style={{ fontFamily: 'monospace', fontSize: '0.7rem' }}>{d.report_b_id.slice(0, 8)}…</td>
                  <td>
                    <strong style={{ color: d.similarity_score >= 0.8 ? '#f87171' : d.similarity_score >= 0.5 ? '#fbbf24' : 'var(--col-text)' }}>
                      {(d.similarity_score * 100).toFixed(0)}%
                    </strong>
                  </td>
                  <td style={{ fontSize: '0.75rem', color: 'var(--col-text-muted)' }}>
                    {d.distance_meters != null ? `${d.distance_meters} m` : '-'}
                  </td>
                  <td>
                    <span className={`${styles.badge} ${
                      d.status === 'confirmed' ? styles.badgeApproved
                      : d.status === 'dismissed' ? styles.badgeCancelled
                      : styles.badgePending
                    }`}>
                      {d.status}
                    </span>
                  </td>
                  <td style={{ fontSize: '0.75rem', color: 'var(--col-text-muted)' }}>
                    {new Date(d.created_at).toLocaleDateString()}
                  </td>
                  <td>
                    {d.status === 'pending' && (
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button
                          className={`${styles.btn} ${styles.btnSmall} ${styles.btnSuccess}`}
                          disabled={!!actionLoading}
                          onClick={() => handleReview(d.id, 'confirm')}
                        >
                          {actionLoading === d.id + 'confirm' ? '…' : 'Confirm'}
                        </button>
                        <button
                          className={`${styles.btn} ${styles.btnSmall} ${styles.btnGhost}`}
                          disabled={!!actionLoading}
                          onClick={() => handleReview(d.id, 'dismiss')}
                        >
                          {actionLoading === d.id + 'dismiss' ? '…' : 'Dismiss'}
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
