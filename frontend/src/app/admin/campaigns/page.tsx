'use client';

import { useEffect, useState, useCallback } from 'react';
import { getCsrfToken } from '@/lib/auth-utils';
import styles from '../admin.module.css';

// ─── Types ────────────────────────────────────────────────────────────────────

interface Campaign {
  id: string;
  name: string;
  description: string | null;
  banner_url: string | null;
  area_name: string | null;
  starts_at: string;
  ends_at: string;
  status: 'upcoming' | 'active' | 'completed' | 'cancelled' | 'pending_approval';
  rejection_reason?: string | null;
  total_participants: number;
  total_reports: number;
  total_waste_kg: number;
  total_cleanups: number;
  created_by: string;
  created_at: string;
  participant_count: number;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtDate(d: string) {
  return new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function fmtDateTime(d: string) {
  return new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

const STATUS_CFG = {
  upcoming:         { bg: 'rgba(96,165,250,0.12)',  text: '#60a5fa', border: 'rgba(96,165,250,0.25)',  label: 'Upcoming' },
  active:           { bg: 'rgba(52,211,153,0.12)',  text: '#34d399', border: 'rgba(52,211,153,0.25)',  label: 'Active' },
  completed:        { bg: 'rgba(148,163,184,0.12)', text: '#94a3b8', border: 'rgba(148,163,184,0.25)', label: 'Completed' },
  cancelled:        { bg: 'rgba(220,38,38,0.12)',   text: '#f87171', border: 'rgba(220,38,38,0.25)',   label: 'Cancelled' },
  pending_approval: { bg: 'rgba(251,191,36,0.12)',  text: '#fbbf24', border: 'rgba(251,191,36,0.25)',  label: 'Pending Approval' },
} as const;

function StatusBadge({ status }: { status: Campaign['status'] }) {
  const c = STATUS_CFG[status] ?? STATUS_CFG.upcoming;
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 5,
      padding: '3px 10px', borderRadius: 20, fontSize: '0.63rem', fontWeight: 700,
      textTransform: 'uppercase', letterSpacing: '0.08em',
      background: c.bg, color: c.text, border: `1px solid ${c.border}`,
    }}>
      <span style={{ width: 5, height: 5, borderRadius: '50%', background: c.text }} />
      {c.label}
    </span>
  );
}

// ─── Participants modal ───────────────────────────────────────────────────────

function ParticipantsModal({ campaign, onClose }: { campaign: Campaign; onClose: () => void }) {
  const [rows, setRows]       = useState<{user_id:string;joined_at:string;reports_submitted:number;users:{full_name:string|null;email:string|null}}[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState('');

  useEffect(() => {
    fetch(`/api/campaigns/${campaign.id}/participants`, { credentials: 'include' })
      .then(r => r.ok ? r.json() : r.json().then((j: {detail?: string}) => { throw new Error(j.detail); }))
      .then(d => setRows(d.participants || []))
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [campaign.id]);

  return (
    <div onClick={onClose}
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <div onClick={e => e.stopPropagation()}
        style={{ background: 'var(--col-card)', border: '1px solid var(--col-border)', borderRadius: 14, width: '100%', maxWidth: 520, maxHeight: '80vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div style={{ padding: '20px 24px 16px', borderBottom: '1px solid var(--col-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontWeight: 700, color: 'var(--col-text)', fontSize: '0.95rem' }}>Participants ({rows.length})</div>
            <div style={{ fontSize: '0.72rem', color: 'var(--col-text-muted)', marginTop: 2 }}>{campaign.name}</div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--col-text-muted)' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M18 6L6 18M6 6l12 12" /></svg>
          </button>
        </div>
        <div style={{ overflowY: 'auto', flex: 1, padding: '8px 24px 20px' }}>
          {loading && <div style={{ textAlign: 'center', padding: 24, color: 'var(--col-text-muted)', fontSize: '0.83rem' }}>Loading…</div>}
          {error   && <div style={{ color: '#f87171', padding: '12px 0', fontSize: '0.8rem' }}>{error}</div>}
          {!loading && !error && rows.length === 0 && (
            <div style={{ textAlign: 'center', padding: '32px 0', color: 'var(--col-text-muted)', fontSize: '0.83rem' }}>No participants yet.</div>
          )}
          {rows.map((p, i) => (
            <div key={p.user_id} style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              padding: '11px 0', borderBottom: i < rows.length - 1 ? '1px solid var(--col-border)' : 'none',
            }}>
              <div>
                <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--col-text)' }}>
                  {p.users?.full_name || 'Anonymous'}
                </div>
                <div style={{ fontSize: '0.7rem', color: 'var(--col-text-muted)' }}>
                  {p.users?.email && <span style={{ marginRight: 8 }}>{p.users.email}</span>}
                  Joined {fmtDate(p.joined_at)}
                </div>
              </div>
              <div style={{ textAlign: 'right', flexShrink: 0, marginLeft: 12 }}>
                <div style={{ fontSize: '1rem', fontWeight: 700, color: '#c8a96e' }}>{p.reports_submitted}</div>
                <div style={{ fontSize: '0.6rem', color: 'var(--col-text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>reports</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── Status tabs ──────────────────────────────────────────────────────────────

const STATUS_TABS = [
  { value: '',                 label: 'All' },
  { value: 'pending_approval', label: 'Pending Approval' },
  { value: 'active',           label: 'Active' },
  { value: 'upcoming',         label: 'Upcoming' },
  { value: 'completed',        label: 'Completed' },
  { value: 'cancelled',        label: 'Cancelled' },
];

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function AdminCampaignsPage() {
  const [campaigns, setCampaigns]         = useState<Campaign[]>([]);
  const [statusFilter, setStatusFilter]   = useState('');
  const [loading, setLoading]             = useState(true);
  const [error, setError]                 = useState('');
  const [deletingId, setDeletingId]       = useState<string | null>(null);
  const [deleteError, setDeleteError]     = useState<Record<string, string>>({});
  const [viewParticipants, setViewParticipants] = useState<Campaign | null>(null);
  const [approvingId, setApprovingId]     = useState<string | null>(null);
  const [rejectingId, setRejectingId]     = useState<string | null>(null);
  const [rejectReason, setRejectReason]   = useState<Record<string, string>>({});
  const [showRejectInput, setShowRejectInput] = useState<Record<string, boolean>>({});
  const [approveError, setApproveError]   = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      // Use admin/all endpoint to see every campaign including cancelled
      const url = statusFilter
        ? `/api/campaigns/admin/all?status=${statusFilter}`
        : '/api/campaigns/admin/all';
      const res = await fetch(url, { credentials: 'include' });
      if (!res.ok) {
        // fallback to regular list if admin endpoint not yet reachable
        const res2 = await fetch('/api/campaigns?limit=100', { credentials: 'include' });
        if (!res2.ok) throw new Error('Failed to load campaigns');
        const d2 = await res2.json();
        setCampaigns(d2.campaigns || []);
        return;
      }
      const data = await res.json();
      setCampaigns(data.campaigns || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => { load(); }, [load]);

  const handleDelete = async (campaign: Campaign) => {
    if (!confirm(`Cancel campaign "${campaign.name}"? It will be hidden from all users.`)) return;
    setDeletingId(campaign.id);
    setDeleteError(prev => { const n = { ...prev }; delete n[campaign.id]; return n; });
    try {
      const csrf = getCsrfToken();
      const res  = await fetch(`/api/campaigns/${campaign.id}`, {
        method: 'DELETE', credentials: 'include',
        headers: csrf ? { 'X-CSRF-Token': csrf } : {},
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({ detail: 'Failed' }));
        throw new Error(j.detail || 'Failed to cancel');
      }
      setCampaigns(prev => prev.map(c => c.id === campaign.id ? { ...c, status: 'cancelled' } : c));
    } catch (e) {
      setDeleteError(prev => ({ ...prev, [campaign.id]: e instanceof Error ? e.message : 'Failed' }));
    } finally {
      setDeletingId(null);
    }
  };

  const handleApprove = async (campaign: Campaign) => {
    setApprovingId(campaign.id);
    setApproveError(prev => { const n = { ...prev }; delete n[campaign.id]; return n; });
    try {
      const csrf = getCsrfToken();
      const res  = await fetch(`/api/campaigns/${campaign.id}/approve`, {
        method: 'PUT', credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
        body: JSON.stringify({}),
      });
      if (!res.ok) { const j = await res.json().catch(() => ({ detail: 'Failed' })); throw new Error(j.detail); }
      await load();
    } catch (e) {
      setApproveError(prev => ({ ...prev, [campaign.id]: e instanceof Error ? e.message : 'Failed' }));
    } finally {
      setApprovingId(null);
    }
  };

  const handleReject = async (campaign: Campaign) => {
    const reason = rejectReason[campaign.id]?.trim();
    if (!reason) return;
    setRejectingId(campaign.id);
    setApproveError(prev => { const n = { ...prev }; delete n[campaign.id]; return n; });
    try {
      const csrf = getCsrfToken();
      const res  = await fetch(`/api/campaigns/${campaign.id}/reject`, {
        method: 'PUT', credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
        body: JSON.stringify({ reason }),
      });
      if (!res.ok) { const j = await res.json().catch(() => ({ detail: 'Failed' })); throw new Error(j.detail); }
      setShowRejectInput(prev => { const n = { ...prev }; delete n[campaign.id]; return n; });
      setRejectReason(prev => { const n = { ...prev }; delete n[campaign.id]; return n; });
      await load();
    } catch (e) {
      setApproveError(prev => ({ ...prev, [campaign.id]: e instanceof Error ? e.message : 'Failed' }));
    } finally {
      setRejectingId(null);
    }
  };

  // Summary counts
  const counts = {
    total:    campaigns.length,
    active:   campaigns.filter(c => c.status === 'active').length,
    upcoming: campaigns.filter(c => c.status === 'upcoming').length,
    completed:campaigns.filter(c => c.status === 'completed').length,
    cancelled:campaigns.filter(c => c.status === 'cancelled').length,
    pending:  campaigns.filter(c => c.status === 'pending_approval').length,
  };

  const totalParticipants = campaigns.reduce((s, c) => s + (c.participant_count || c.total_participants || 0), 0);

  return (
    <div>
      {/* Header */}
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Cleanup Campaigns</h1>
        <p className={styles.pageSubtitle}>Monitor all community campaigns — reporters create and manage their own events</p>
      </div>

      {/* Summary stats */}
      {!loading && campaigns.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6,1fr)', gap: 10, marginBottom: 24 }}>
          {[
            { label: 'Total',        value: counts.total,        color: 'var(--col-text-muted)' },
            { label: 'Pending',      value: counts.pending,      color: '#fbbf24' },
            { label: 'Active',       value: counts.active,       color: '#34d399' },
            { label: 'Upcoming',     value: counts.upcoming,     color: '#60a5fa' },
            { label: 'Completed',    value: counts.completed,    color: '#94a3b8' },
            { label: 'Participants', value: totalParticipants,   color: '#c8a96e' },
          ].map(s => (
            <div key={s.label} style={{ background: 'var(--col-card)', border: '1px solid var(--col-border)', borderRadius: 8, padding: '12px 16px' }}>
              <div style={{ fontSize: '1.4rem', fontWeight: 700, color: s.color, lineHeight: 1, marginBottom: 3 }}>{s.value}</div>
              <div style={{ fontSize: '0.65rem', color: 'var(--col-text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', fontWeight: 600 }}>{s.label}</div>
            </div>
          ))}
        </div>
      )}

      {/* Error */}
      {error && <div className={styles.error}>{error}</div>}

      {/* Status tabs */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 20, flexWrap: 'wrap', alignItems: 'center' }}>
        {STATUS_TABS.map(t => (
          <button key={t.value} onClick={() => setStatusFilter(t.value)} style={{
            padding: '5px 14px', borderRadius: 6, border: '1px solid',
            fontSize: '0.77rem', fontWeight: 600, cursor: 'pointer',
            borderColor: statusFilter === t.value ? 'rgba(200,169,110,0.5)' : 'var(--col-border)',
            background: statusFilter === t.value ? 'rgba(200,169,110,0.1)' : 'transparent',
            color: statusFilter === t.value ? '#c8a96e' : 'var(--col-text-muted)',
          }}>
            {t.label}
          </button>
        ))}
        <button onClick={load} style={{
          marginLeft: 'auto', padding: '5px 12px', borderRadius: 6,
          border: '1px solid var(--col-border)', background: 'transparent',
          color: 'var(--col-text-muted)', fontSize: '0.77rem', cursor: 'pointer',
          display: 'flex', alignItems: 'center', gap: 5,
        }}>
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
            <polyline points="23 4 23 10 17 10" /><polyline points="1 20 1 14 7 14" />
            <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
          </svg>
          Refresh
        </button>
      </div>

      {/* Loading */}
      {loading && (
        <div className={styles.loading}>
          <div className={styles.spinner} />
          <span>Loading campaigns…</span>
        </div>
      )}

      {/* Empty */}
      {!loading && !error && campaigns.length === 0 && (
        <div className={styles.empty}>
          <div className={styles.emptyIcon}>🏕️</div>
          <div className={styles.emptyTitle}>No campaigns found</div>
          <div className={styles.emptyText}>
            Reporters can create community cleanup campaigns from their dashboard.
          </div>
        </div>
      )}

      {/* Table */}
      {!loading && campaigns.length > 0 && (
        <div style={{
          background: 'var(--col-card)', border: '1px solid var(--col-border)',
          borderRadius: 10, overflow: 'hidden',
        }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
            <thead>
              <tr style={{ background: 'var(--col-surface)', borderBottom: '1px solid var(--col-border)' }}>
                {['Campaign', 'Status', 'Dates', 'Participants', 'Reports', 'Actions'].map(h => (
                  <th key={h} style={{
                    padding: '11px 14px', textAlign: 'left',
                    fontSize: '0.65rem', fontWeight: 700, color: 'var(--col-text-muted)',
                    textTransform: 'uppercase', letterSpacing: '0.07em',
                  }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {campaigns.map((c, i) => {
                const isCancelled = c.status === 'cancelled';
                const isDeleting  = deletingId === c.id;
                return (
                  <tr key={c.id} style={{
                    borderBottom: i < campaigns.length - 1 ? '1px solid var(--col-border)' : 'none',
                    opacity: isCancelled ? 0.55 : 1,
                    background: isCancelled ? 'rgba(220,38,38,0.03)' : 'transparent',
                  }}>
                    {/* Campaign name + area */}
                    <td style={{ padding: '12px 14px', maxWidth: 240 }}>
                      <div style={{ fontWeight: 600, color: 'var(--col-text)', marginBottom: 2 }}>{c.name}</div>
                      {c.area_name && (
                        <div style={{ fontSize: '0.7rem', color: 'var(--col-text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                          <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
                            <path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0118 0z" /><circle cx="12" cy="10" r="3" />
                          </svg>
                          {c.area_name}
                        </div>
                      )}
                      {c.description && (
                        <div style={{ fontSize: '0.7rem', color: 'var(--col-text-dim)', marginTop: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 200 }}>
                          {c.description}
                        </div>
                      )}
                    </td>

                    {/* Status */}
                    <td style={{ padding: '12px 14px' }}>
                      <StatusBadge status={c.status} />
                    </td>

                    {/* Dates */}
                    <td style={{ padding: '12px 14px', color: 'var(--col-text-muted)', fontSize: '0.75rem', whiteSpace: 'nowrap' }}>
                      <div>{fmtDate(c.starts_at)}</div>
                      <div style={{ color: 'var(--col-text-dim)' }}>→ {fmtDate(c.ends_at)}</div>
                    </td>

                    {/* Participants */}
                    <td style={{ padding: '12px 14px' }}>
                      <button
                        onClick={() => setViewParticipants(c)}
                        style={{
                          background: 'rgba(96,165,250,0.08)', border: '1px solid rgba(96,165,250,0.18)',
                          borderRadius: 6, padding: '4px 10px', cursor: 'pointer',
                          color: '#60a5fa', fontSize: '0.78rem', fontWeight: 700,
                          display: 'flex', alignItems: 'center', gap: 5,
                        }}
                      >
                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
                          <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" /><circle cx="9" cy="7" r="4" />
                        </svg>
                        {c.participant_count || c.total_participants}
                      </button>
                    </td>

                    {/* Reports */}
                    <td style={{ padding: '12px 14px', color: 'var(--col-text)', fontWeight: 600 }}>
                      {c.total_reports}
                    </td>

                    {/* Actions */}
                    <td style={{ padding: '12px 14px' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {(deleteError[c.id] || approveError[c.id]) && (
                          <span style={{ fontSize: '0.7rem', color: '#f87171' }}>{deleteError[c.id] || approveError[c.id]}</span>
                        )}
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                          {/* Approve/Reject for pending_approval */}
                          {c.status === 'pending_approval' && (
                            <>
                              <button
                                disabled={approvingId === c.id}
                                onClick={() => handleApprove(c)}
                                style={{
                                  padding: '5px 12px', borderRadius: 6,
                                  border: '1px solid rgba(52,211,153,0.25)',
                                  background: 'rgba(52,211,153,0.08)',
                                  color: '#34d399', fontSize: '0.75rem', fontWeight: 600,
                                  cursor: approvingId === c.id ? 'not-allowed' : 'pointer',
                                  opacity: approvingId === c.id ? 0.6 : 1,
                                  display: 'flex', alignItems: 'center', gap: 5,
                                }}
                              >
                                {approvingId === c.id ? (
                                  <div style={{ width: 11, height: 11, border: '2px solid rgba(52,211,153,0.3)', borderTopColor: '#34d399', borderRadius: '50%', animation: '_cspin 0.7s linear infinite' }} />
                                ) : (
                                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><polyline points="20 6 9 17 4 12" /></svg>
                                )}
                                Approve
                              </button>
                              <button
                                disabled={rejectingId === c.id}
                                onClick={() => setShowRejectInput(prev => ({ ...prev, [c.id]: !prev[c.id] }))}
                                style={{
                                  padding: '5px 12px', borderRadius: 6,
                                  border: '1px solid rgba(220,38,38,0.25)',
                                  background: 'rgba(220,38,38,0.08)',
                                  color: '#f87171', fontSize: '0.75rem', fontWeight: 600,
                                  cursor: 'pointer',
                                  display: 'flex', alignItems: 'center', gap: 5,
                                }}
                              >
                                Reject
                              </button>
                            </>
                          )}

                          {!isCancelled && c.status !== 'pending_approval' && (
                            <button
                              disabled={isDeleting}
                              onClick={() => handleDelete(c)}
                              style={{
                                padding: '5px 12px', borderRadius: 6,
                                border: '1px solid rgba(220,38,38,0.25)',
                                background: 'rgba(220,38,38,0.08)',
                                color: '#f87171', fontSize: '0.75rem', fontWeight: 600,
                                cursor: isDeleting ? 'not-allowed' : 'pointer',
                                opacity: isDeleting ? 0.6 : 1,
                                display: 'flex', alignItems: 'center', gap: 5,
                              }}
                            >
                              {isDeleting ? (
                                <div style={{ width: 11, height: 11, border: '2px solid rgba(248,113,113,0.3)', borderTopColor: '#f87171', borderRadius: '50%', animation: '_cspin 0.7s linear infinite' }} />
                              ) : (
                                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
                                  <polyline points="3 6 5 6 21 6" />
                                  <path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6" />
                                  <path d="M10 11v6M14 11v6" />
                                </svg>
                              )}
                              Cancel
                            </button>
                          )}
                          {isCancelled && (
                            <span style={{ fontSize: '0.72rem', color: 'var(--col-text-dim)', fontStyle: 'italic' }}>Cancelled</span>
                          )}
                        </div>

                        {/* Reject reason input */}
                        {showRejectInput[c.id] && (
                          <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                            <input
                              value={rejectReason[c.id] || ''}
                              onChange={e => setRejectReason(prev => ({ ...prev, [c.id]: e.target.value }))}
                              placeholder="Reason for rejection…"
                              style={{
                                flex: 1, padding: '4px 8px', borderRadius: 5, fontSize: '0.72rem',
                                border: '1px solid rgba(220,38,38,0.3)', background: 'var(--col-surface)',
                                color: 'var(--col-text)', outline: 'none', minWidth: 0,
                              }}
                            />
                            <button
                              disabled={rejectingId === c.id || !rejectReason[c.id]?.trim()}
                              onClick={() => handleReject(c)}
                              style={{
                                padding: '4px 10px', borderRadius: 5, border: '1px solid rgba(220,38,38,0.3)',
                                background: 'rgba(220,38,38,0.12)', color: '#f87171',
                                fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer',
                                opacity: (!rejectReason[c.id]?.trim() || rejectingId === c.id) ? 0.5 : 1,
                              }}
                            >
                              {rejectingId === c.id ? '…' : 'Send'}
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Created at info note */}
      {!loading && campaigns.length > 0 && (
        <p style={{ fontSize: '0.72rem', color: 'var(--col-text-dim)', marginTop: 16 }}>
          Reporters create and manage their own campaigns. As admin, you can cancel any campaign that violates platform guidelines.
        </p>
      )}

      {/* Participants modal */}
      {viewParticipants && (
        <ParticipantsModal campaign={viewParticipants} onClose={() => setViewParticipants(null)} />
      )}

      <style>{`@keyframes _cspin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
