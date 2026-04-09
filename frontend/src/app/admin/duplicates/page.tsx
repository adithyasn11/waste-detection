'use client';

import { useEffect, useState, useCallback } from 'react';
import styles from '../admin.module.css';

interface DuplicatePair {
  id: string;
  report_a_id: string;
  report_b_id: string;
  similarity_score: number;
  status: string;
  reviewed_by: string | null;
  created_at: string;
}

export default function AdminDuplicatesPage() {
  const [duplicates, setDuplicates] = useState<DuplicatePair[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await fetch('/api/duplicates/', { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to load duplicates');
      const data = await res.json();
      setDuplicates(data.duplicates || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <div>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Duplicate Reports</h1>
        <p className={styles.pageSubtitle}>Review and merge duplicate report pairs</p>
      </div>

      {error && <div className={styles.error}>{error}</div>}

      {loading ? (
        <div className={styles.loading}><div className={styles.spinner} /><span>Loading duplicates...</span></div>
      ) : duplicates.length === 0 ? (
        <div className={styles.empty}>
          <div className={styles.emptyIcon}>&#128257;</div>
          <div className={styles.emptyTitle}>No duplicates detected</div>
          <div className={styles.emptyText}>Duplicate report pairs will appear here when detected by the system</div>
        </div>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Report A</th>
                <th>Report B</th>
                <th>Similarity</th>
                <th>Status</th>
                <th>Detected</th>
              </tr>
            </thead>
            <tbody>
              {duplicates.map((d) => (
                <tr key={d.id}>
                  <td style={{ fontFamily: 'monospace', fontSize: '0.7rem' }}>{d.report_a_id.slice(0, 8)}...</td>
                  <td style={{ fontFamily: 'monospace', fontSize: '0.7rem' }}>{d.report_b_id.slice(0, 8)}...</td>
                  <td><strong>{(d.similarity_score * 100).toFixed(0)}%</strong></td>
                  <td>
                    <span className={`${styles.badge} ${d.status === 'confirmed' ? styles.badgeApproved : d.status === 'dismissed' ? styles.badgeCancelled : styles.badgePending}`}>
                      {d.status}
                    </span>
                  </td>
                  <td style={{ fontSize: '0.75rem', color: 'var(--col-text-muted)' }}>{new Date(d.created_at).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
