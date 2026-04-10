'use client';

import { useEffect, useState, useCallback } from 'react';
import { getCsrfToken } from '@/lib/auth-utils';
import styles from '../admin.module.css';

const API = '/api/admin';
const LIMIT = 20;

interface CleanupTask {
  id: string;
  report_id: string | null;
  assigned_to: string | null;
  status: string;
  priority: string;
  notes: string | null;
  due_at: string | null;
  created_at: string;
  completed_at: string | null;
  proof_image: string | null;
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

  // Create modal
  const [showCreate, setShowCreate] = useState(false);
  const [createReportId, setCreateReportId] = useState('');
  const [createPriority, setCreatePriority] = useState('medium');
  const [createNotes, setCreateNotes] = useState('');
  const [createAssignedTo, setCreateAssignedTo] = useState('');
  const [createDueAt, setCreateDueAt] = useState('');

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
    setActionLoading(id);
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

  const handleCreate = async () => {
    try {
      setActionLoading('create');
      const csrf = getCsrfToken();
      const body: Record<string, string> = { priority: createPriority };
      if (createReportId.trim()) body.report_id = createReportId.trim();
      if (createNotes.trim()) body.notes = createNotes.trim();
      if (createAssignedTo.trim()) body.assigned_to = createAssignedTo.trim();
      if (createDueAt.trim()) body.due_at = new Date(createDueAt.trim()).toISOString();
      const res = await fetch(`${API}/cleanup`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.detail || 'Create failed');
      }
      setShowCreate(false);
      setCreateReportId('');
      setCreateNotes('');
      setCreateAssignedTo('');
      setCreatePriority('medium');
      setCreateDueAt('');
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Create failed');
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div>
      <div className={styles.pageHeader}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <h1 className={styles.pageTitle}>Cleanup Tasks</h1>
            <p className={styles.pageSubtitle}>Assign and manage waste cleanup operations</p>
          </div>
          <button className={`${styles.btn} ${styles.btnPrimary}`} onClick={() => setShowCreate(true)}>
            + New Task
          </button>
        </div>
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
          <div className={styles.emptyText}>Create a new task to get started</div>
        </div>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Status</th>
                <th>Priority</th>
                <th>Report ID</th>
                <th>Assigned To</th>
                <th>Notes</th>
                <th>Due</th>
                <th>Created</th>
                <th>Completed</th>
                <th>Proof</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {tasks.map((t) => (
                <tr key={t.id}>
                  <td>{statusBadge(t.status)}</td>
                  <td>{priorityBadge(t.priority ?? 'medium')}</td>
                  <td style={{ fontFamily: 'monospace', fontSize: '0.7rem' }}>
                    {t.report_id ? t.report_id.slice(0, 8) + '…' : '-'}
                  </td>
                  <td style={{ fontFamily: 'monospace', fontSize: '0.7rem' }}>
                    {t.assigned_to ? t.assigned_to.slice(0, 8) + '…' : <span style={{ color: 'var(--col-text-dim)' }}>Unassigned</span>}
                  </td>
                  <td style={{ maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '0.75rem' }}>
                    {t.notes || <span style={{ color: 'var(--col-text-dim)' }}>-</span>}
                  </td>
                  <td style={{ fontSize: '0.75rem', color: t.due_at && new Date(t.due_at) < new Date() ? '#f87171' : 'var(--col-text-muted)' }}>
                    {t.due_at ? new Date(t.due_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '-'}
                  </td>
                  <td style={{ fontSize: '0.75rem', color: 'var(--col-text-muted)' }}>{timeAgo(t.created_at)}</td>
                  <td style={{ fontSize: '0.75rem', color: 'var(--col-text-muted)' }}>{t.completed_at ? timeAgo(t.completed_at) : '-'}</td>
                  <td>
                    {t.proof_image ? (
                      <a href={t.proof_image} target="_blank" rel="noopener noreferrer"
                        style={{ fontSize: '0.72rem', color: '#60a5fa', textDecoration: 'underline' }}>
                        View
                      </a>
                    ) : <span style={{ color: 'var(--col-text-dim)', fontSize: '0.72rem' }}>-</span>}
                  </td>
                  <td>
                    {!['completed', 'cancelled'].includes(t.status) && (
                      <button
                        className={`${styles.btn} ${styles.btnSmall} ${styles.btnDanger}`}
                        disabled={actionLoading === t.id}
                        onClick={() => handleCancel(t.id)}
                      >
                        {actionLoading === t.id ? '…' : 'Cancel'}
                      </button>
                    )}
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

      {/* Create Modal */}
      {showCreate && (
        <div className={styles.modalOverlay} onClick={() => setShowCreate(false)}>
          <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Create Cleanup Task</h3>
              <button className={styles.btnIcon} onClick={() => setShowCreate(false)}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
              </button>
            </div>
            <div className={styles.modalBody}>
              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Report ID <span style={{ fontWeight: 400, color: 'var(--col-text-dim)' }}>(optional)</span></label>
                <input className={styles.searchInput} style={{ width: '100%', paddingLeft: 12 }} value={createReportId} onChange={(e) => setCreateReportId(e.target.value)} placeholder="UUID of related report" />
              </div>
              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Priority</label>
                <select className={styles.select} value={createPriority} onChange={(e) => setCreatePriority(e.target.value)}>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </div>
              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Assign to User ID <span style={{ fontWeight: 400, color: 'var(--col-text-dim)' }}>(optional)</span></label>
                <input className={styles.searchInput} style={{ width: '100%', paddingLeft: 12 }} value={createAssignedTo} onChange={(e) => setCreateAssignedTo(e.target.value)} placeholder="UUID of reporter to assign" />
              </div>
              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Due Date <span style={{ fontWeight: 400, color: 'var(--col-text-dim)' }}>(optional)</span></label>
                <input type="datetime-local" className={styles.searchInput} style={{ width: '100%', paddingLeft: 12 }} value={createDueAt} onChange={(e) => setCreateDueAt(e.target.value)} />
              </div>
              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Notes / Instructions</label>
                <textarea className={styles.textarea} value={createNotes} onChange={(e) => setCreateNotes(e.target.value)} placeholder="Instructions for the cleanup crew..." />
              </div>
            </div>
            <div className={styles.modalFooter}>
              <button className={`${styles.btn} ${styles.btnGhost}`} onClick={() => setShowCreate(false)}>Cancel</button>
              <button className={`${styles.btn} ${styles.btnPrimary}`} disabled={actionLoading === 'create'} onClick={handleCreate}>
                {actionLoading === 'create' ? 'Creating...' : 'Create Task'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
