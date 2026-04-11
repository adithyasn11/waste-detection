'use client';

import { useEffect, useState, useCallback } from 'react';
import { getCsrfToken } from '@/lib/auth-utils';
import styles from '../admin.module.css';

const API = '/api/admin';
const LIMIT = 20;

interface CleanupTask {
  id: string;
  title: string;
  description: string | null;
  location_name: string | null;
  address: string | null;
  created_by: string | null;
  submitted_by: string | null;
  status: string;
  priority: string;
  notes: string | null;
  due_at: string | null;
  created_at: string;
  confirmed_at: string | null;
  cancelled_at: string | null;
  proof_photo_url: string | null;
  proof_photo_urls: string[] | null;
  garbage_photo_urls: string[] | null;
}

const STATUS_TABS = [
  { value: '', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'assigned', label: 'Assigned' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

function statusBadge(status: string) {
  const map: Record<string, string> = {
    pending: styles.badgePending,
    assigned: styles.badgeInProgress,
    in_progress: styles.badgeInProgress,
    completed: styles.badgeCompleted,
    cancelled: styles.badgeCancelled,
  };
  return <span className={`${styles.badge} ${map[status] || ''}`}>{status.replace('_', ' ')}</span>;
}

function priorityBadge(priority: string) {
  const map: Record<string, string> = {
    low: styles.badgeLow,
    medium: styles.badgeMedium,
    high: styles.badgeHigh,
    critical: styles.badgeCritical,
  };
  return <span className={`${styles.badge} ${map[priority] || ''}`}>{priority}</span>;
}

function timeAgo(dateStr: string | null): string {
  if (!dateStr) return '-';
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export default function AdminCleanupPage() {
  const [tasks, setTasks] = useState<CleanupTask[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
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
      if (statusFilter) qs.set('status', statusFilter);
      const res = await fetch(`${API}/cleanup?${qs}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to load cleanup tasks');
      const data = await res.json();
      setTasks(data.tasks || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [offset, statusFilter]);

  useEffect(() => { load(); }, [load]);

  const handleCancel = async (id: string) => {
    setActionLoading(id + '_cancel');
    try {
      const csrf = getCsrfToken();
      const res = await fetch(`${API}/cleanup/${id}/cancel`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
      });
      if (!res.ok) throw new Error('Cancel failed');
      setTasks((prev) => prev.map((t) => t.id === id ? { ...t, status: 'cancelled' } : t));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed');
    } finally {
      setActionLoading(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Permanently delete this cleanup task?')) return;
    setActionLoading(id + '_delete');
    try {
      const csrf = getCsrfToken();
      const res = await fetch(`${API}/cleanup/${id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: csrf ? { 'X-CSRF-Token': csrf } : {},
      });
      if (!res.ok) throw new Error('Delete failed');
      setTasks(prev => prev.filter(t => t.id !== id));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Delete failed');
    } finally {
      setActionLoading(null);
    }
  };


  return (
    <div>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Cleanup Tasks</h1>
        <p className={styles.pageSubtitle}>Monitor and manage reporter-created cleanup operations</p>
      </div>

      {error && <div className={styles.error}>{error}</div>}

      <div className={styles.filterTabs}>
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.value}
            className={`${styles.filterTab} ${statusFilter === tab.value ? styles.filterTabActive : ''}`}
            onClick={() => { setStatusFilter(tab.value); setOffset(0); }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className={styles.loading}><div className={styles.spinner} /><span>Loading tasks...</span></div>
      ) : tasks.length === 0 ? (
        <div className={styles.empty}>
          <div className={styles.emptyIcon}>&#128465;</div>
          <div className={styles.emptyTitle}>No cleanup tasks</div>
          <div className={styles.emptyText}>Cleanup tasks created by reporters will appear here</div>
        </div>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Status</th>
                <th>Priority</th>
                <th>Title</th>
                <th>Location</th>
                <th>Created By</th>
                <th>Submitter</th>
                <th>Created</th>
                <th>Proof</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {tasks.map((t) => (
                <tr key={t.id}>
                  <td>{statusBadge(t.status)}</td>
                  <td>{priorityBadge(t.priority ?? 'medium')}</td>
                  <td style={{ maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '0.82rem', fontWeight: 600 }}>
                    {t.title || '-'}
                  </td>
                  <td style={{ maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '0.75rem', color: 'var(--col-text-muted)' }}>
                    {t.address || t.location_name || '-'}
                  </td>
                  <td style={{ fontFamily: 'monospace', fontSize: '0.7rem' }}>
                    {t.created_by ? t.created_by.slice(0, 8) + '…' : '-'}
                  </td>
                  <td style={{ fontFamily: 'monospace', fontSize: '0.7rem' }}>
                    {t.submitted_by ? t.submitted_by.slice(0, 8) + '…' : <span style={{ color: 'var(--col-text-dim)' }}>-</span>}
                  </td>
                  <td style={{ fontSize: '0.75rem', color: 'var(--col-text-muted)' }}>{timeAgo(t.created_at)}</td>
                  <td>
                    {(t.proof_photo_url || (t.proof_photo_urls && t.proof_photo_urls.length > 0)) ? (
                      <a href={t.proof_photo_url || t.proof_photo_urls![0]} target="_blank" rel="noopener noreferrer"
                        style={{ fontSize: '0.72rem', color: '#60a5fa', textDecoration: 'underline' }}>
                        View ({t.proof_photo_urls?.length ?? 1})
                      </a>
                    ) : <span style={{ color: 'var(--col-text-dim)', fontSize: '0.72rem' }}>-</span>}
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 4 }}>
                      {!['completed', 'cancelled'].includes(t.status) && (
                        <button
                          className={`${styles.btn} ${styles.btnSmall} ${styles.btnWarning}`}
                          disabled={!!actionLoading}
                          onClick={() => handleCancel(t.id)}
                        >
                          {actionLoading === t.id + '_cancel' ? '…' : 'Cancel'}
                        </button>
                      )}
                      <button
                        className={`${styles.btn} ${styles.btnSmall} ${styles.btnDanger}`}
                        disabled={!!actionLoading}
                        onClick={() => handleDelete(t.id)}
                      >
                        {actionLoading === t.id + '_delete' ? '…' : 'Delete'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className={styles.pagination}>
            <span className={styles.paginationInfo}>Showing {offset + 1}–{offset + tasks.length}</span>
            <div className={styles.paginationBtns}>
              <button className={`${styles.btn} ${styles.btnSmall} ${styles.btnGhost}`} disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - LIMIT))}>Previous</button>
              <button className={`${styles.btn} ${styles.btnSmall} ${styles.btnGhost}`} disabled={tasks.length < LIMIT} onClick={() => setOffset(offset + LIMIT)}>Next</button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
