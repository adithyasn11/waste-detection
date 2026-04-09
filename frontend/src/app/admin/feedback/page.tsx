'use client';

import { useEffect, useState, useCallback } from 'react';
import { getCsrfToken } from '@/lib/auth-utils';
import styles from '../admin.module.css';

const API = '/api/admin';
const LIMIT = 20;

interface FeedbackItem {
  id: string;
  report_id: string;
  detection_id: string | null;
  user_id: string;
  is_correct: boolean;
  corrected_label: string | null;
  comment: string | null;
  admin_reviewed: boolean;
  mark_for_retrain: boolean;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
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

export default function AdminFeedbackPage() {
  const [feedback, setFeedback] = useState<FeedbackItem[]>([]);
  const [reviewed, setReviewed] = useState<string>('');
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const qs = new URLSearchParams();
      qs.set('limit', String(LIMIT));
      qs.set('offset', String(offset));
      if (reviewed === 'true') qs.set('reviewed', 'true');
      if (reviewed === 'false') qs.set('reviewed', 'false');
      const res = await fetch(`${API}/feedback?${qs}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to load feedback');
      const data = await res.json();
      setFeedback(data.feedback || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [offset, reviewed]);

  useEffect(() => { load(); }, [load]);

  const handleReview = async (id: string, markRetrain: boolean) => {
    setActionLoading(id);
    try {
      const csrf = getCsrfToken();
      const res = await fetch(`${API}/feedback/${id}/review`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
        body: JSON.stringify({ admin_reviewed: true, mark_for_retrain: markRetrain }),
      });
      if (!res.ok) throw new Error('Review failed');
      setFeedback((prev) => prev.map((f) =>
        f.id === id ? { ...f, admin_reviewed: true, mark_for_retrain: markRetrain } : f
      ));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed');
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Detection Feedback</h1>
        <p className={styles.pageSubtitle}>Review community feedback on AI detections</p>
      </div>

      {error && <div className={styles.error}>{error}</div>}

      <div className={styles.filterTabs}>
        {[
          { value: '', label: 'All' },
          { value: 'false', label: 'Unreviewed' },
          { value: 'true', label: 'Reviewed' },
        ].map((tab) => (
          <button
            key={tab.value}
            className={`${styles.filterTab} ${reviewed === tab.value ? styles.filterTabActive : ''}`}
            onClick={() => { setReviewed(tab.value); setOffset(0); }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className={styles.loading}><div className={styles.spinner} /><span>Loading feedback...</span></div>
      ) : feedback.length === 0 ? (
        <div className={styles.empty}>
          <div className={styles.emptyIcon}>&#128172;</div>
          <div className={styles.emptyTitle}>No feedback yet</div>
          <div className={styles.emptyText}>Feedback will appear here when users submit detection corrections</div>
        </div>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Correct?</th>
                <th>Corrected Label</th>
                <th>Comment</th>
                <th>Report</th>
                <th>Status</th>
                <th>Retrain?</th>
                <th>Submitted</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {feedback.map((f) => (
                <tr key={f.id}>
                  <td>
                    <span className={`${styles.badge} ${f.is_correct ? styles.badgeApproved : styles.badgeRejected}`}>
                      {f.is_correct ? 'Correct' : 'Incorrect'}
                    </span>
                  </td>
                  <td style={{ textTransform: 'capitalize' }}>{f.corrected_label?.replace(/_/g, ' ') || '-'}</td>
                  <td style={{ maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.comment || '-'}</td>
                  <td style={{ fontFamily: 'monospace', fontSize: '0.7rem' }}>{f.report_id.slice(0, 8)}...</td>
                  <td>
                    <span className={`${styles.badge} ${f.admin_reviewed ? styles.badgeApproved : styles.badgePending}`}>
                      {f.admin_reviewed ? 'Reviewed' : 'Pending'}
                    </span>
                  </td>
                  <td>
                    {f.mark_for_retrain ? (
                      <span className={`${styles.badge} ${styles.badgeFlagged}`}>Yes</span>
                    ) : (
                      <span style={{ color: 'var(--col-text-dim)', fontSize: '0.75rem' }}>No</span>
                    )}
                  </td>
                  <td style={{ fontSize: '0.75rem', color: 'var(--col-text-muted)' }}>{timeAgo(f.created_at)}</td>
                  <td>
                    {!f.admin_reviewed && (
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button
                          className={`${styles.btn} ${styles.btnSmall} ${styles.btnSuccess}`}
                          disabled={actionLoading === f.id}
                          onClick={() => handleReview(f.id, false)}
                        >
                          Acknowledge
                        </button>
                        <button
                          className={`${styles.btn} ${styles.btnSmall} ${styles.btnWarning}`}
                          disabled={actionLoading === f.id}
                          onClick={() => handleReview(f.id, true)}
                          title="Mark for retraining"
                        >
                          Retrain
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className={styles.pagination}>
            <span className={styles.paginationInfo}>Showing {offset + 1}–{offset + feedback.length}</span>
            <div className={styles.paginationBtns}>
              <button className={`${styles.btn} ${styles.btnSmall} ${styles.btnGhost}`} disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - LIMIT))}>Previous</button>
              <button className={`${styles.btn} ${styles.btnSmall} ${styles.btnGhost}`} disabled={feedback.length < LIMIT} onClick={() => setOffset(offset + LIMIT)}>Next</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
