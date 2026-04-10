'use client';

import { useEffect, useState, useCallback } from 'react';
import { getCsrfToken } from '@/lib/auth-utils';

// ─── Types ────────────────────────────────────────────────────────────────────

interface ReportMeta {
  id: string;
  latitude: number | null;
  longitude: number | null;
  address: string | null;
  severity: string;
  image_url: string | null;
}

interface CleanupTask {
  id: string;
  report_id: string | null;
  assigned_to: string | null;
  status: 'pending' | 'assigned' | 'in_progress' | 'completed' | 'cancelled';
  priority: 'low' | 'medium' | 'high' | 'critical';
  notes: string | null;
  due_at: string | null;
  created_at: string;
  completed_at: string | null;
  proof_image: string | null;
  reports: ReportMeta | null;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const STATUS_LABEL: Record<string, string> = {
  pending: 'Pending',
  assigned: 'Assigned',
  in_progress: 'In Progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

const STATUS_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  pending:     { bg: 'rgba(251,191,36,0.1)',  text: '#fbbf24', border: 'rgba(251,191,36,0.25)' },
  assigned:    { bg: 'rgba(96,165,250,0.1)',  text: '#60a5fa', border: 'rgba(96,165,250,0.25)' },
  in_progress: { bg: 'rgba(52,211,153,0.1)',  text: '#34d399', border: 'rgba(52,211,153,0.25)' },
  completed:   { bg: 'rgba(74,222,128,0.1)',  text: '#4ade80', border: 'rgba(74,222,128,0.25)' },
  cancelled:   { bg: 'rgba(148,163,184,0.1)', text: '#94a3b8', border: 'rgba(148,163,184,0.25)' },
};

const PRIORITY_COLORS: Record<string, { dot: string; text: string }> = {
  low:      { dot: '#4ade80', text: '#4ade80' },
  medium:   { dot: '#fbbf24', text: '#fbbf24' },
  high:     { dot: '#fb923c', text: '#fb923c' },
  critical: { dot: '#f87171', text: '#f87171' },
};

function timeAgo(dateStr: string | null): string {
  if (!dateStr) return '—';
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function fmtDate(dateStr: string | null): string {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

const SPIN = `@keyframes _cspin { to { transform: rotate(360deg); } }`;

// ─── Status Badge ─────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: string }) {
  const c = STATUS_COLORS[status] ?? STATUS_COLORS.pending;
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 5,
      padding: '3px 10px', borderRadius: 20, fontSize: '0.68rem', fontWeight: 700,
      textTransform: 'uppercase', letterSpacing: '0.07em',
      background: c.bg, color: c.text, border: `1px solid ${c.border}`,
    }}>
      <span style={{ width: 5, height: 5, borderRadius: '50%', background: c.text, flexShrink: 0 }} />
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}

// ─── Priority Dot ─────────────────────────────────────────────────────────────

function PriorityBadge({ priority }: { priority: string }) {
  const c = PRIORITY_COLORS[priority] ?? PRIORITY_COLORS.medium;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.75rem', color: c.text, fontWeight: 600 }}>
      <span style={{ width: 7, height: 7, borderRadius: '50%', background: c.dot, flexShrink: 0 }} />
      {priority.charAt(0).toUpperCase() + priority.slice(1)}
    </span>
  );
}

// ─── Filter Tabs ──────────────────────────────────────────────────────────────

const FILTER_TABS = [
  { value: 'active', label: 'Active' },
  { value: 'all',    label: 'All Mine' },
];

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function CleanupJobsPage() {
  const [tasks, setTasks] = useState<CleanupTask[]>([]);
  const [filter, setFilter] = useState<'active' | 'all'>('active');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [actionError, setActionError] = useState<Record<string, string>>({});

  // Complete modal state
  const [completeTask, setCompleteTask] = useState<CleanupTask | null>(null);
  const [proofUrl, setProofUrl] = useState('');
  const [completing, setCompleting] = useState(false);

  const fetchTasks = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/cleanup/my?limit=50', { credentials: 'include' });
      if (!res.ok) throw new Error(await res.text());
      const data = await res.json();
      setTasks(data.tasks || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load cleanup jobs');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchTasks(); }, [fetchTasks]);

  const displayTasks = filter === 'active'
    ? tasks.filter(t => ['assigned', 'pending', 'in_progress'].includes(t.status))
    : tasks;

  // ── Accept task ─────────────────────────────────────────────────────────────

  const handleAccept = async (task: CleanupTask) => {
    setActionLoading(task.id);
    setActionError(prev => { const n = { ...prev }; delete n[task.id]; return n; });
    try {
      const csrf = getCsrfToken();
      const res = await fetch(`/api/cleanup/${task.id}/accept`, {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
        },
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({ detail: 'Accept failed' }));
        throw new Error(body.detail || 'Accept failed');
      }
      setTasks(prev => prev.map(t => t.id === task.id ? { ...t, status: 'in_progress' } : t));
    } catch (e) {
      setActionError(prev => ({ ...prev, [task.id]: e instanceof Error ? e.message : 'Failed' }));
    } finally {
      setActionLoading(null);
    }
  };

  // ── Complete task ────────────────────────────────────────────────────────────

  const handleComplete = async () => {
    if (!completeTask) return;
    setCompleting(true);
    try {
      const csrf = getCsrfToken();
      const res = await fetch(`/api/cleanup/${completeTask.id}/complete`, {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
        },
        body: JSON.stringify({ proof_image: proofUrl.trim() || null }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({ detail: 'Complete failed' }));
        throw new Error(body.detail || 'Complete failed');
      }
      setTasks(prev => prev.map(t =>
        t.id === completeTask.id
          ? { ...t, status: 'completed', completed_at: new Date().toISOString(), proof_image: proofUrl.trim() || null }
          : t
      ));
      setCompleteTask(null);
      setProofUrl('');
    } catch (e) {
      setActionError(prev => ({ ...prev, [completeTask.id]: e instanceof Error ? e.message : 'Failed' }));
      setCompleteTask(null);
    } finally {
      setCompleting(false);
    }
  };

  // ── Stats ────────────────────────────────────────────────────────────────────

  const stats = {
    assigned:    tasks.filter(t => t.status === 'assigned').length,
    in_progress: tasks.filter(t => t.status === 'in_progress').length,
    completed:   tasks.filter(t => t.status === 'completed').length,
    total:       tasks.length,
  };

  // ─── Render ─────────────────────────────────────────────────────────────────

  return (
    <div style={{ padding: '32px 36px', maxWidth: 960, fontFamily: 'Inter, sans-serif' }}>
      <style>{SPIN}</style>

      {/* Header */}
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--col-text)', letterSpacing: '-0.02em', marginBottom: 4 }}>
          Cleanup Jobs
        </h1>
        <p style={{ fontSize: '0.82rem', color: 'var(--col-text-muted)' }}>
          Your assigned cleanup tasks — accept, work, and mark complete with proof
        </p>
      </div>

      {/* Stats row */}
      {!loading && tasks.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 24 }}>
          {[
            { label: 'Assigned', value: stats.assigned, color: '#60a5fa' },
            { label: 'In Progress', value: stats.in_progress, color: '#34d399' },
            { label: 'Completed', value: stats.completed, color: '#4ade80' },
            { label: 'Total', value: stats.total, color: 'var(--col-text-muted)' },
          ].map(s => (
            <div key={s.label} style={{
              background: 'var(--col-card)', border: '1px solid var(--col-border)',
              borderRadius: 8, padding: '14px 18px',
            }}>
              <div style={{ fontSize: '1.5rem', fontWeight: 700, color: s.color, lineHeight: 1, marginBottom: 4 }}>
                {s.value}
              </div>
              <div style={{ fontSize: '0.7rem', color: 'var(--col-text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', fontWeight: 600 }}>
                {s.label}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Global error */}
      {error && (
        <div style={{ padding: '12px 16px', background: 'rgba(220,38,38,0.09)', border: '1px solid rgba(220,38,38,0.18)', borderRadius: 6, color: '#f87171', fontSize: '0.82rem', marginBottom: 20 }}>
          {error}
        </div>
      )}

      {/* Filter tabs */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 20 }}>
        {FILTER_TABS.map(tab => (
          <button
            key={tab.value}
            onClick={() => setFilter(tab.value as 'active' | 'all')}
            style={{
              padding: '5px 16px', borderRadius: 6, border: '1px solid',
              fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s',
              borderColor: filter === tab.value ? 'rgba(200,169,110,0.5)' : 'var(--col-border)',
              background: filter === tab.value ? 'rgba(200,169,110,0.1)' : 'transparent',
              color: filter === tab.value ? '#c8a96e' : 'var(--col-text-muted)',
            }}
          >
            {tab.label}
          </button>
        ))}
        <button
          onClick={fetchTasks}
          style={{
            marginLeft: 'auto', padding: '5px 14px', borderRadius: 6,
            border: '1px solid var(--col-border)', background: 'transparent',
            color: 'var(--col-text-muted)', fontSize: '0.78rem', cursor: 'pointer',
            display: 'flex', alignItems: 'center', gap: 6,
          }}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
            <polyline points="23 4 23 10 17 10" /><polyline points="1 20 1 14 7 14" />
            <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
          </svg>
          Refresh
        </button>
      </div>

      {/* Loading */}
      {loading && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--col-text-muted)', fontSize: '0.85rem', padding: '40px 0' }}>
          <div style={{ width: 16, height: 16, border: '2px solid var(--col-border)', borderTopColor: '#c8a96e', borderRadius: '50%', animation: '_cspin 0.7s linear infinite' }} />
          Loading cleanup jobs…
        </div>
      )}

      {/* Empty state */}
      {!loading && !error && displayTasks.length === 0 && (
        <div style={{ textAlign: 'center', padding: '60px 24px', color: 'var(--col-text-muted)' }}>
          <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.2, margin: '0 auto 16px', display: 'block' }}>
            <polyline points="9 11 12 14 22 4" />
            <path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11" />
          </svg>
          <p style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--col-text)', marginBottom: 6 }}>
            {filter === 'active' ? 'No active jobs' : 'No cleanup jobs yet'}
          </p>
          <p style={{ fontSize: '0.8rem' }}>
            {filter === 'active'
              ? 'All your active jobs are done. Switch to "All Mine" to see history.'
              : 'An admin will assign cleanup tasks to you. Check back soon.'}
          </p>
        </div>
      )}

      {/* Task cards */}
      {!loading && displayTasks.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {displayTasks.map(task => {
            const report = task.reports;
            const canAccept = task.status === 'assigned' || task.status === 'pending';
            const canComplete = task.status === 'in_progress';
            const isDone = task.status === 'completed' || task.status === 'cancelled';
            const err = actionError[task.id];
            const isLoading = actionLoading === task.id;

            return (
              <div
                key={task.id}
                style={{
                  background: 'var(--col-card)',
                  border: `1px solid ${isDone ? 'var(--col-border)' : 'var(--col-border)'}`,
                  borderRadius: 10,
                  overflow: 'hidden',
                  opacity: isDone ? 0.65 : 1,
                  transition: 'opacity 0.2s',
                }}
              >
                <div style={{ padding: '18px 20px' }}>
                  {/* Top row */}
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <StatusBadge status={task.status} />
                      <PriorityBadge priority={task.priority} />
                      {task.due_at && (
                        <span style={{
                          fontSize: '0.68rem', color: new Date(task.due_at) < new Date() ? '#f87171' : 'var(--col-text-muted)',
                          fontWeight: 600,
                        }}>
                          Due {fmtDate(task.due_at)}
                        </span>
                      )}
                    </div>
                    <span style={{ fontSize: '0.68rem', color: 'var(--col-text-dim)', whiteSpace: 'nowrap', flexShrink: 0 }}>
                      {timeAgo(task.created_at)}
                    </span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: report?.image_url ? '60px 1fr' : '1fr', gap: 14, alignItems: 'start' }}>
                    {/* Image */}
                    {report?.image_url && (
                      <div style={{ width: 60, height: 60, borderRadius: 6, overflow: 'hidden', background: 'var(--col-surface)', border: '1px solid var(--col-border)', flexShrink: 0 }}>
                        <img src={report.image_url} alt="Waste" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      </div>
                    )}

                    {/* Details */}
                    <div>
                      {report?.address ? (
                        <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--col-text)', marginBottom: 3 }}>
                          {report.address}
                        </div>
                      ) : (
                        <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--col-text-muted)', marginBottom: 3 }}>
                          {task.report_id ? `Report ${task.report_id.slice(0, 8)}…` : 'No linked report'}
                        </div>
                      )}

                      {report?.severity && (
                        <div style={{ fontSize: '0.72rem', color: 'var(--col-text-muted)', marginBottom: 4 }}>
                          Severity: <span style={{ color: { low: '#4ade80', medium: '#fbbf24', high: '#fb923c', critical: '#f87171' }[report.severity] || '#888', fontWeight: 600 }}>{report.severity}</span>
                        </div>
                      )}

                      {task.notes && (
                        <div style={{
                          marginTop: 6, padding: '8px 12px',
                          background: 'rgba(200,169,110,0.05)', border: '1px solid rgba(200,169,110,0.15)',
                          borderRadius: 6, fontSize: '0.78rem', color: 'var(--col-text-muted)', lineHeight: 1.5,
                        }}>
                          <span style={{ color: '#c8a96e', fontWeight: 700, fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Instructions: </span>
                          {task.notes}
                        </div>
                      )}

                      {task.status === 'completed' && task.completed_at && (
                        <div style={{ fontSize: '0.72rem', color: '#4ade80', marginTop: 6, fontWeight: 600 }}>
                          Completed {timeAgo(task.completed_at)}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Error */}
                  {err && (
                    <div style={{ marginTop: 10, padding: '8px 12px', background: 'rgba(220,38,38,0.08)', border: '1px solid rgba(220,38,38,0.18)', borderRadius: 6, color: '#f87171', fontSize: '0.75rem' }}>
                      {err}
                    </div>
                  )}

                  {/* Actions */}
                  {(canAccept || canComplete) && (
                    <div style={{ display: 'flex', gap: 8, marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--col-border)' }}>
                      {canAccept && (
                        <button
                          disabled={isLoading}
                          onClick={() => handleAccept(task)}
                          style={{
                            padding: '7px 18px', borderRadius: 6, border: 'none', cursor: isLoading ? 'not-allowed' : 'pointer',
                            background: 'rgba(96,165,250,0.15)', color: '#60a5fa',
                            fontSize: '0.78rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6,
                            opacity: isLoading ? 0.6 : 1, transition: 'opacity 0.15s',
                          }}
                        >
                          {isLoading ? (
                            <div style={{ width: 12, height: 12, border: '2px solid rgba(96,165,250,0.3)', borderTopColor: '#60a5fa', borderRadius: '50%', animation: '_cspin 0.7s linear infinite' }} />
                          ) : (
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><polyline points="20 6 9 17 4 12" /></svg>
                          )}
                          Accept Job
                        </button>
                      )}
                      {canComplete && (
                        <button
                          disabled={isLoading}
                          onClick={() => { setCompleteTask(task); setProofUrl(''); }}
                          style={{
                            padding: '7px 18px', borderRadius: 6, border: 'none', cursor: isLoading ? 'not-allowed' : 'pointer',
                            background: 'rgba(52,211,153,0.15)', color: '#34d399',
                            fontSize: '0.78rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6,
                            opacity: isLoading ? 0.6 : 1, transition: 'opacity 0.15s',
                          }}
                        >
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><polyline points="9 11 12 14 22 4" /><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11" /></svg>
                          Mark Complete
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Complete Modal */}
      {completeTask && (
        <div
          onClick={() => !completing && setCompleteTask(null)}
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20,
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              background: 'var(--col-card)', border: '1px solid var(--col-border)', borderRadius: 12,
              width: '100%', maxWidth: 460, padding: '28px 28px 24px',
            }}
          >
            {/* Modal header */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--col-text)', marginBottom: 3 }}>Mark as Complete</h3>
                <p style={{ fontSize: '0.75rem', color: 'var(--col-text-muted)' }}>
                  Optionally add a proof image URL before confirming
                </p>
              </div>
              <button
                onClick={() => setCompleteTask(null)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--col-text-muted)', padding: 4 }}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M18 6L6 18M6 6l12 12" /></svg>
              </button>
            </div>

            {/* Task summary */}
            <div style={{
              padding: '12px 14px', background: 'var(--col-surface)', border: '1px solid var(--col-border)',
              borderRadius: 8, marginBottom: 20,
            }}>
              <div style={{ fontSize: '0.75rem', color: 'var(--col-text-muted)', marginBottom: 4, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Task</div>
              <div style={{ fontSize: '0.85rem', color: 'var(--col-text)', fontWeight: 500 }}>
                {completeTask.reports?.address || (completeTask.report_id ? `Report ${completeTask.report_id.slice(0, 8)}…` : 'Standalone cleanup task')}
              </div>
              {completeTask.notes && (
                <div style={{ fontSize: '0.75rem', color: 'var(--col-text-muted)', marginTop: 4 }}>{completeTask.notes}</div>
              )}
            </div>

            {/* Proof URL input */}
            <div style={{ marginBottom: 20 }}>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--col-text-muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Proof Image URL <span style={{ color: 'var(--col-text-dim)', fontWeight: 400, textTransform: 'none' }}>(optional)</span>
              </label>
              <input
                type="url"
                placeholder="https://…/cleanup-proof.jpg"
                value={proofUrl}
                onChange={e => setProofUrl(e.target.value)}
                style={{
                  width: '100%', boxSizing: 'border-box',
                  padding: '9px 12px', borderRadius: 6,
                  border: '1px solid var(--col-border)', background: 'var(--col-surface)',
                  color: 'var(--col-text)', fontSize: '0.82rem', outline: 'none',
                  fontFamily: 'Inter, sans-serif',
                }}
              />
              <p style={{ fontSize: '0.68rem', color: 'var(--col-text-dim)', marginTop: 6 }}>
                Paste a publicly accessible image URL showing the cleaned area
              </p>
            </div>

            {/* Proof preview */}
            {proofUrl.trim() && (
              <div style={{ marginBottom: 16 }}>
                <img
                  src={proofUrl.trim()}
                  alt="Proof preview"
                  onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
                  style={{ width: '100%', maxHeight: 180, objectFit: 'cover', borderRadius: 6, border: '1px solid var(--col-border)' }}
                />
              </div>
            )}

            {/* Actions */}
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button
                onClick={() => setCompleteTask(null)}
                disabled={completing}
                style={{
                  padding: '8px 18px', borderRadius: 6, border: '1px solid var(--col-border)',
                  background: 'transparent', color: 'var(--col-text-muted)', fontSize: '0.82rem',
                  cursor: completing ? 'not-allowed' : 'pointer', fontWeight: 600,
                }}
              >
                Cancel
              </button>
              <button
                onClick={handleComplete}
                disabled={completing}
                style={{
                  padding: '8px 20px', borderRadius: 6, border: 'none',
                  background: completing ? 'rgba(52,211,153,0.2)' : 'rgba(52,211,153,0.2)',
                  color: '#34d399', fontSize: '0.82rem',
                  cursor: completing ? 'not-allowed' : 'pointer', fontWeight: 700,
                  display: 'flex', alignItems: 'center', gap: 7,
                  opacity: completing ? 0.7 : 1,
                }}
              >
                {completing ? (
                  <div style={{ width: 13, height: 13, border: '2px solid rgba(52,211,153,0.3)', borderTopColor: '#34d399', borderRadius: '50%', animation: '_cspin 0.7s linear infinite' }} />
                ) : (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><polyline points="20 6 9 17 4 12" /></svg>
                )}
                {completing ? 'Saving…' : 'Confirm Complete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
