'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import dynamic from 'next/dynamic';
import { getCsrfToken } from '@/lib/auth-utils';
import ImageViewer from '@/components/ImageViewer';
import { fmtDate as istFmtDate, fmtDateTime as istFmtDateTime, timeAgo as istTimeAgo, fmtDateShort as istFmtDateShort } from '@/lib/date-utils';

const MapPicker = dynamic(() => import('@/components/MapPicker'), { ssr: false });

// ─── Types ────────────────────────────────────────────────────────────────────

interface CleanupTask {
  id: string;
  title: string;
  description: string | null;
  location_name: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  priority: 'low' | 'medium' | 'high' | 'critical';
  status: 'open' | 'proof_submitted' | 'completed' | 'cancelled';
  proof_photo_url: string | null;
  proof_photo_urls: string[] | null;
  garbage_photo_urls: string[] | null;
  submitted_by: string | null;
  submitted_at: string | null;
  submitter_name: string | null;
  confirmed_by: string | null;
  confirmed_at: string | null;
  rejected_reason: string | null;
  created_at: string;
  cancelled_at: string | null;
}

interface CreateForm {
  title: string;
  description: string;
  location_name: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  priority: 'low' | 'medium' | 'high' | 'critical';
  garbage_photo_urls: string[];
}

// ─── Constants ────────────────────────────────────────────────────────────────

const SPIN = `@keyframes _cspin { to { transform: rotate(360deg); } }`;

const STATUS_CFG: Record<string, { label: string; bg: string; text: string; border: string; dot: string }> = {
  open:             { label: 'Open',            bg: 'rgba(96,165,250,0.1)',   text: '#60a5fa', border: 'rgba(96,165,250,0.25)',   dot: '#60a5fa' },
  proof_submitted:  { label: 'Proof Submitted', bg: 'rgba(251,191,36,0.1)',   text: '#fbbf24', border: 'rgba(251,191,36,0.25)',   dot: '#fbbf24' },
  completed:        { label: 'Completed',        bg: 'rgba(200,169,110,0.12)', text: '#c8a96e', border: 'rgba(200,169,110,0.3)',   dot: '#c8a96e' },
  cancelled:        { label: 'Cancelled',        bg: 'rgba(148,163,184,0.08)',text: '#94a3b8', border: 'rgba(148,163,184,0.2)',   dot: '#94a3b8' },
};

const PRIORITY_CLR: Record<string, string> = {
  low: '#c8a96e', medium: '#fbbf24', high: '#fb923c', critical: '#f87171',
};

const TABS = [
  { value: 'all',            label: 'All Tasks' },
  { value: 'open',           label: 'Open' },
  { value: 'proof_submitted',label: 'Needs Review' },
  { value: 'completed',      label: 'Completed' },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

const fmtDate = istFmtDateTime;      // was showing date+time
const fmtDateShort = istFmtDateShort;
const timeAgo = istTimeAgo;

// ─── Sub-components ──────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: string }) {
  const c = STATUS_CFG[status] ?? STATUS_CFG.open;
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 5,
      padding: '3px 10px', borderRadius: 20, fontSize: '0.67rem', fontWeight: 700,
      textTransform: 'uppercase', letterSpacing: '0.07em',
      background: c.bg, color: c.text, border: `1px solid ${c.border}`,
    }}>
      <span style={{ width: 5, height: 5, borderRadius: '50%', background: c.dot, flexShrink: 0 }} />
      {c.label}
    </span>
  );
}

function PriorityDot({ priority }: { priority: string }) {
  const clr = PRIORITY_CLR[priority] ?? '#888';
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.73rem', color: clr, fontWeight: 600 }}>
      <span style={{ width: 7, height: 7, borderRadius: '50%', background: clr }} />
      {priority.charAt(0).toUpperCase() + priority.slice(1)}
    </span>
  );
}

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', gap: 12, padding: '9px 0', borderBottom: '1px solid #1e1a24' }}>
      <div style={{ fontSize: '0.68rem', fontWeight: 700, color: 'rgba(255,255,255,0.3)', textTransform: 'uppercase', letterSpacing: '0.08em', minWidth: 110, flexShrink: 0, paddingTop: 1 }}>{label}</div>
      <div style={{ fontSize: '0.82rem', color: 'rgba(255,255,255,0.75)', flex: 1, lineHeight: 1.5 }}>{value}</div>
    </div>
  );
}

// ─── Task Detail Modal ────────────────────────────────────────────────────────

function TaskDetailModal({
  task: initialTask, onClose, onUpdated,
}: { task: CleanupTask; onClose: () => void; onUpdated: (updated: CleanupTask) => void }) {
  const [task, setTask] = useState(initialTask);
  const [acting, setActing] = useState<'confirm' | 'reject' | 'cancel' | null>(null);
  const [showRejectInput, setShowRejectInput] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [err, setErr] = useState('');
  const [viewer, setViewer] = useState<{ images: string[]; idx: number; label: string } | null>(null);

  // Lock body scroll
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  // Keyboard escape
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape' && !viewer) onClose(); };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onClose, viewer]);

  const garbagePhotos: string[] = (task.garbage_photo_urls ?? []).filter(Boolean);
  const proofPhotos: string[] = (() => {
    if (task.proof_photo_urls && task.proof_photo_urls.length > 0) return task.proof_photo_urls.filter(Boolean);
    if (task.proof_photo_url) return [task.proof_photo_url];
    return [];
  })();

  async function handleConfirm() {
    setActing('confirm'); setErr('');
    try {
      const csrf = getCsrfToken();
      const res = await fetch(`/api/cleanup/${task.id}/confirm`, {
        method: 'PUT', credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
      });
      if (!res.ok) { const b = await res.json().catch(() => ({})); throw new Error(b.detail || 'Failed to confirm'); }
      const data = await res.json();
      const updated = { ...task, ...data.task };
      setTask(updated);
      onUpdated(updated);
    } catch (e) { setErr(e instanceof Error ? e.message : 'Failed'); }
    finally { setActing(null); }
  }

  async function handleReject() {
    setActing('reject'); setErr('');
    try {
      const csrf = getCsrfToken();
      const res = await fetch(`/api/cleanup/${task.id}/reject`, {
        method: 'PUT', credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
        body: JSON.stringify({ reason: rejectReason.trim() || null }),
      });
      if (!res.ok) { const b = await res.json().catch(() => ({})); throw new Error(b.detail || 'Failed to reject'); }
      const data = await res.json();
      const updated = { ...task, ...data.task };
      setTask(updated);
      onUpdated(updated);
      setShowRejectInput(false);
      setRejectReason('');
    } catch (e) { setErr(e instanceof Error ? e.message : 'Failed'); }
    finally { setActing(null); }
  }

  async function handleCancel() {
    if (!confirm(`Cancel "${task.title}"? This cannot be undone.`)) return;
    setActing('cancel'); setErr('');
    try {
      const csrf = getCsrfToken();
      const res = await fetch(`/api/cleanup/${task.id}/cancel`, {
        method: 'PUT', credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
      });
      if (!res.ok) { const b = await res.json().catch(() => ({})); throw new Error(b.detail || 'Failed to cancel'); }
      const updated = { ...task, status: 'cancelled' as const };
      setTask(updated);
      onUpdated(updated);
    } catch (e) { setErr(e instanceof Error ? e.message : 'Failed'); }
    finally { setActing(null); }
  }

  const statusCfg = STATUS_CFG[task.status] ?? STATUS_CFG.open;

  return (
    <>
      <div
        onClick={onClose}
        style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(5px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '20px' }}
      >
        <div
          onClick={e => e.stopPropagation()}
          style={{
            background: '#0D0B0F', border: '1px solid #2a2530', borderRadius: 14,
            width: '100%', maxWidth: 680, maxHeight: '92vh', overflowY: 'auto',
            display: 'flex', flexDirection: 'column',
            boxShadow: '0 40px 120px rgba(0,0,0,0.9)',
          }}
        >
          {/* Header */}
          <div style={{
            display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
            padding: '22px 24px 16px', borderBottom: '1px solid var(--col-border)', gap: 16,
            position: 'sticky', top: 0, background: '#0D0B0F', zIndex: 1, borderRadius: '14px 14px 0 0',
          }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                <StatusBadge status={task.status} />
                <PriorityDot priority={task.priority} />
              </div>
              <h2 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--col-text)', margin: 0, lineHeight: 1.3 }}>{task.title}</h2>
            </div>
            <button
              onClick={onClose}
              style={{ background: 'var(--col-surface)', border: '1px solid var(--col-border)', borderRadius: 8, width: 34, height: 34, cursor: 'pointer', color: 'var(--col-text-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><path d="M18 6L6 18M6 6l12 12" /></svg>
            </button>
          </div>

          {/* Body */}
          <div style={{ padding: '20px 24px', flex: 1 }}>

            {/* Status banner for proof_submitted */}
            {task.status === 'proof_submitted' && (
              <div style={{ padding: '12px 16px', background: 'rgba(251,191,36,0.08)', border: '1px solid rgba(251,191,36,0.25)', borderRadius: 8, marginBottom: 20, display: 'flex', alignItems: 'center', gap: 10 }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" strokeWidth={2.5}><circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></svg>
                <div style={{ fontSize: '0.82rem', color: '#fbbf24' }}>
                  <strong>{task.submitter_name || 'A user'}</strong> submitted proof {timeAgo(task.submitted_at)} — review and confirm or reject below.
                </div>
              </div>
            )}

            {/* Status banner for completed */}
            {task.status === 'completed' && (
              <div style={{ padding: '12px 16px', background: 'rgba(200,169,110,0.07)', border: '1px solid rgba(200,169,110,0.25)', borderRadius: 8, marginBottom: 20, display: 'flex', alignItems: 'center', gap: 10 }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#c8a96e" strokeWidth={2.5}><polyline points="20 6 9 17 4 12" /></svg>
                <div style={{ fontSize: '0.82rem', color: '#c8a96e' }}>
                  Completed by <strong>{task.submitter_name || 'a user'}</strong> · confirmed {fmtDateShort(task.confirmed_at)}
                </div>
              </div>
            )}

            {/* Status banner for cancelled */}
            {task.status === 'cancelled' && (
              <div style={{ padding: '12px 16px', background: 'rgba(148,163,184,0.07)', border: '1px solid rgba(148,163,184,0.2)', borderRadius: 8, marginBottom: 20, display: 'flex', alignItems: 'center', gap: 10 }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth={2.5}><circle cx="12" cy="12" r="10" /><line x1="15" y1="9" x2="9" y2="15" /><line x1="9" y1="9" x2="15" y2="15" /></svg>
                <div style={{ fontSize: '0.82rem', color: '#94a3b8' }}>This task was cancelled.</div>
              </div>
            )}

            {/* Rejected reason banner */}
            {task.status === 'open' && task.rejected_reason && (
              <div style={{ padding: '12px 16px', background: 'rgba(248,113,113,0.07)', border: '1px solid rgba(248,113,113,0.2)', borderRadius: 8, marginBottom: 20 }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#f87171', marginBottom: 3 }}>Previous proof rejected</div>
                <div style={{ fontSize: '0.8rem', color: '#f87171', opacity: 0.85 }}>{task.rejected_reason}</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--col-text-muted)', marginTop: 4 }}>Task is open again — a new user may submit proof.</div>
              </div>
            )}

            {/* ── Garbage site photos ── */}
            {garbagePhotos.length > 0 && (
              <div style={{ marginBottom: 20 }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--col-text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 10 }}>
                  Garbage Site Photos ({garbagePhotos.length})
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 8 }}>
                  {garbagePhotos.map((url, i) => (
                    <div
                      key={i}
                      onClick={() => setViewer({ images: garbagePhotos, idx: i, label: 'Garbage Site' })}
                      style={{ aspectRatio: '1', borderRadius: 8, overflow: 'hidden', cursor: 'zoom-in', border: '1px solid var(--col-border)', position: 'relative' }}
                    >
                      <img
                        src={url}
                        alt={`Site ${i + 1}`}
                        onError={e => { (e.target as HTMLImageElement).parentElement!.style.display = 'none'; }}
                        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', transition: 'transform 0.18s' }}
                        onMouseEnter={e => { (e.target as HTMLImageElement).style.transform = 'scale(1.05)'; }}
                        onMouseLeave={e => { (e.target as HTMLImageElement).style.transform = 'scale(1)'; }}
                      />
                      {i === 0 && garbagePhotos.length > 1 && (
                        <div style={{ position: 'absolute', bottom: 5, right: 5, background: 'rgba(0,0,0,0.6)', color: '#fff', fontSize: '0.6rem', fontWeight: 700, padding: '2px 7px', borderRadius: 20 }}>
                          +{garbagePhotos.length - 1}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ── Task details ── */}
            <div style={{ marginBottom: 20 }}>
              <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--col-text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 4 }}>Task Details</div>

              {task.description && (
                <InfoRow label="Description" value={<span style={{ whiteSpace: 'pre-wrap' }}>{task.description}</span>} />
              )}

              {task.location_name && (
                <InfoRow label="Location Name" value={task.location_name} />
              )}

              {task.address && (
                <InfoRow label="Address" value={task.address} />
              )}

              {task.latitude != null && task.longitude != null && (
                <InfoRow
                  label="Coordinates"
                  value={
                    <span style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <code style={{ fontSize: '0.78rem', background: 'var(--col-surface)', padding: '2px 8px', borderRadius: 4, border: '1px solid var(--col-border)' }}>
                        {task.latitude.toFixed(6)}, {task.longitude.toFixed(6)}
                      </code>
                      <a
                        href={`https://www.google.com/maps?q=${task.latitude},${task.longitude}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ fontSize: '0.75rem', color: '#60a5fa', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 4 }}
                      >
                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z" /><circle cx="12" cy="10" r="3" /></svg>
                        Open in Maps ↗
                      </a>
                    </span>
                  }
                />
              )}

              {task.latitude != null && task.longitude != null && (
                <div style={{ marginTop: 12, marginBottom: 16 }}>
                  <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--col-text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 8 }}>
                    Map Preview
                  </div>
                  <MapPicker
                    lat={task.latitude}
                    lng={task.longitude}
                    onChange={() => {}}
                    readOnly
                    height={260}
                  />
                </div>
              )}

              <InfoRow label="Priority" value={<PriorityDot priority={task.priority} />} />
              <InfoRow label="Status" value={<StatusBadge status={task.status} />} />
              <InfoRow label="Created" value={fmtDate(task.created_at)} />
              <InfoRow label="Task ID" value={<code style={{ fontSize: '0.72rem', color: 'var(--col-text-muted)', background: 'var(--col-surface)', padding: '2px 8px', borderRadius: 4, border: '1px solid var(--col-border)', wordBreak: 'break-all' }}>{task.id}</code>} />
            </div>

            {/* ── Submission info ── */}
            {(task.submitted_by || task.submitter_name) && (
              <div style={{ marginBottom: 20 }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--col-text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 4 }}>Submission Info</div>

                <InfoRow
                  label="Submitted By"
                  value={
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ width: 26, height: 26, borderRadius: '50%', background: 'rgba(200,169,110,0.12)', border: '1px solid rgba(200,169,110,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.68rem', fontWeight: 700, color: '#c8a96e', flexShrink: 0 }}>
                        {(task.submitter_name || '?')[0].toUpperCase()}
                      </div>
                      <span style={{ fontWeight: 600 }}>{task.submitter_name || 'Unknown User'}</span>
                    </div>
                  }
                />
                {task.submitted_at && <InfoRow label="Submitted At" value={fmtDate(task.submitted_at)} />}
                {task.confirmed_at && <InfoRow label="Confirmed At" value={fmtDate(task.confirmed_at)} />}
              </div>
            )}

            {/* ── Proof photos ── */}
            {proofPhotos.length > 0 && (
              <div style={{ marginBottom: 20 }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--col-text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 10 }}>
                  Proof Photos ({proofPhotos.length})
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {proofPhotos.map((url, i) => (
                    <div key={i}>
                      <div
                        onClick={() => setViewer({ images: proofPhotos, idx: i, label: 'Proof Photo' })}
                        style={{ cursor: 'zoom-in', borderRadius: 8, overflow: 'hidden', border: '1px solid var(--col-border)' }}
                      >
                        <img
                          src={url}
                          alt={`Proof ${i + 1}`}
                          onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
                          style={{ width: '100%', maxHeight: 280, objectFit: 'cover', display: 'block', transition: 'transform 0.18s' }}
                          onMouseEnter={e => { (e.target as HTMLImageElement).style.transform = 'scale(1.02)'; }}
                          onMouseLeave={e => { (e.target as HTMLImageElement).style.transform = 'scale(1)'; }}
                        />
                      </div>
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ display: 'inline-block', marginTop: 4, fontSize: '0.7rem', color: '#60a5fa', textDecoration: 'none' }}
                      >
                        Open full image {proofPhotos.length > 1 ? `${i + 1}` : ''} ↗
                      </a>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Error */}
            {err && (
              <div style={{ padding: '10px 14px', background: 'rgba(220,38,38,0.09)', border: '1px solid rgba(220,38,38,0.18)', borderRadius: 6, color: '#f87171', fontSize: '0.8rem', marginBottom: 16 }}>
                {err}
              </div>
            )}

            {/* ── Reject reason input ── */}
            {showRejectInput && task.status === 'proof_submitted' && (
              <div style={{ padding: '14px 16px', background: 'rgba(248,113,113,0.06)', border: '1px solid rgba(248,113,113,0.18)', borderRadius: 8, marginBottom: 16 }}>
                <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 700, color: '#f87171', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 8 }}>
                  Reason for Rejection (optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Photo doesn't clearly show the cleaned area"
                  value={rejectReason}
                  onChange={e => setRejectReason(e.target.value)}
                  autoFocus
                  style={{
                    width: '100%', boxSizing: 'border-box', padding: '9px 12px',
                    borderRadius: 6, border: '1px solid rgba(248,113,113,0.3)',
                    background: 'var(--col-surface)', color: 'var(--col-text)',
                    fontSize: '0.82rem', outline: 'none', fontFamily: 'Inter, sans-serif',
                  }}
                />
              </div>
            )}
          </div>

          {/* Footer Actions */}
          {(task.status === 'proof_submitted' || task.status === 'open') && (
            <div style={{
              padding: '16px 24px', borderTop: '1px solid var(--col-border)',
              display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap',
              position: 'sticky', bottom: 0, background: 'var(--col-card)',
              borderRadius: '0 0 14px 14px',
            }}>
              {task.status === 'proof_submitted' && !showRejectInput && (
                <>
                  <button
                    onClick={() => setShowRejectInput(true)}
                    disabled={!!acting}
                    style={{ padding: '8px 18px', borderRadius: 6, border: '1px solid rgba(248,113,113,0.3)', background: 'rgba(248,113,113,0.08)', color: '#f87171', fontSize: '0.82rem', cursor: 'pointer', fontWeight: 700 }}
                  >
                    Reject Proof
                  </button>
                  <button
                    onClick={handleConfirm}
                    disabled={!!acting}
                    style={{ padding: '8px 20px', borderRadius: 6, border: '1px solid rgba(200,169,110,0.35)', background: 'rgba(200,169,110,0.12)', color: '#c8a96e', fontSize: '0.82rem', cursor: acting ? 'not-allowed' : 'pointer', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 7, opacity: acting ? 0.6 : 1 }}
                  >
                    {acting === 'confirm' && <div style={{ width: 12, height: 12, border: '2px solid rgba(200,169,110,0.3)', borderTopColor: '#c8a96e', borderRadius: '50%', animation: '_cspin 0.7s linear infinite' }} />}
                    Confirm Complete ✓
                  </button>
                </>
              )}

              {task.status === 'proof_submitted' && showRejectInput && (
                <>
                  <button
                    onClick={() => { setShowRejectInput(false); setRejectReason(''); }}
                    disabled={!!acting}
                    style={{ padding: '8px 18px', borderRadius: 6, border: '1px solid var(--col-border)', background: 'transparent', color: 'var(--col-text-muted)', fontSize: '0.82rem', cursor: 'pointer', fontWeight: 600 }}
                  >
                    Back
                  </button>
                  <button
                    onClick={handleReject}
                    disabled={!!acting}
                    style={{ padding: '8px 20px', borderRadius: 6, border: 'none', background: 'rgba(248,113,113,0.15)', color: '#f87171', fontSize: '0.82rem', cursor: acting ? 'not-allowed' : 'pointer', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 7, opacity: acting ? 0.6 : 1 }}
                  >
                    {acting === 'reject' && <div style={{ width: 12, height: 12, border: '2px solid rgba(248,113,113,0.3)', borderTopColor: '#f87171', borderRadius: '50%', animation: '_cspin 0.7s linear infinite' }} />}
                    Confirm Rejection
                  </button>
                </>
              )}

              {task.status === 'open' && (
                <button
                  onClick={handleCancel}
                  disabled={!!acting}
                  style={{ padding: '8px 18px', borderRadius: 6, border: '1px solid rgba(148,163,184,0.25)', background: 'transparent', color: 'var(--col-text-muted)', fontSize: '0.82rem', cursor: acting ? 'not-allowed' : 'pointer', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 7, opacity: acting ? 0.6 : 1 }}
                >
                  {acting === 'cancel' && <div style={{ width: 12, height: 12, border: '2px solid rgba(148,163,184,0.3)', borderTopColor: '#94a3b8', borderRadius: '50%', animation: '_cspin 0.7s linear infinite' }} />}
                  Cancel Task
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Image lightbox — above the modal */}
      {viewer && (
        <ImageViewer
          images={viewer.images}
          index={viewer.idx}
          title={viewer.label}
          onClose={() => setViewer(null)}
          onPrev={() => setViewer(v => v && { ...v, idx: Math.max(0, v.idx - 1) })}
          onNext={() => setViewer(v => v && { ...v, idx: Math.min(v.images.length - 1, v.idx + 1) })}
        />
      )}
    </>
  );
}

// ─── Create Task Modal ────────────────────────────────────────────────────────

function CreateModal({
  onClose, onCreated,
}: { onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState<CreateForm>({
    title: '', description: '', location_name: '', address: '',
    latitude: null, longitude: null, priority: 'medium', garbage_photo_urls: [],
  });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const [locating, setLocating] = useState(false);
  const [garbageFiles, setGarbageFiles] = useState<File[]>([]);
  const [garbagePreviews, setGarbagePreviews] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function setField<K extends keyof CreateForm>(k: K, v: CreateForm[K]) {
    setForm(f => ({ ...f, [k]: v }));
  }

  async function reverseGeocode(lat: number, lng: number) {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`,
        { headers: { 'Accept-Language': 'en' } }
      );
      if (res.ok) {
        const data = await res.json();
        if (data.display_name) setField('address', data.display_name);
      }
    } catch { /* silently ignore */ }
  }

  function handleMapChange(lat: number, lng: number) {
    setForm(f => ({ ...f, latitude: lat, longitude: lng }));
    reverseGeocode(lat, lng);
  }

  async function useMyLocation() {
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      pos => {
        const { latitude: lat, longitude: lng } = pos.coords;
        setForm(f => ({ ...f, latitude: lat, longitude: lng }));
        reverseGeocode(lat, lng);
        setLocating(false);
      },
      () => { setErr('Could not get location'); setLocating(false); },
      { timeout: 8000 }
    );
  }

  function handleGarbageFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []).slice(0, 5);
    setGarbageFiles(files);
    setGarbagePreviews(prev => { prev.forEach(URL.revokeObjectURL); return files.map(f => URL.createObjectURL(f)); });
  }

  function removeGarbageFile(idx: number) {
    setGarbageFiles(prev => prev.filter((_, i) => i !== idx));
    setGarbagePreviews(prev => {
      URL.revokeObjectURL(prev[idx]);
      return prev.filter((_, i) => i !== idx);
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim()) { setErr('Title is required'); return; }
    setSaving(true); setErr('');
    try {
      const csrf = getCsrfToken();

      let garbageUrls: string[] = [];
      if (garbageFiles.length > 0) {
        setUploading(true);
        const fd = new FormData();
        garbageFiles.forEach(f => fd.append('files', f));
        const upRes = await fetch('/api/cleanup/upload-garbage-images', {
          method: 'POST', credentials: 'include',
          headers: csrf ? { 'X-CSRF-Token': csrf } : {},
          body: fd,
        });
        setUploading(false);
        if (!upRes.ok) {
          const b = await upRes.json().catch(() => ({}));
          throw new Error(b.detail || 'Failed to upload images');
        }
        const upData = await upRes.json();
        garbageUrls = upData.urls || [];
      }

      const res = await fetch('/api/cleanup', {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
        body: JSON.stringify({
          title: form.title.trim(),
          description: form.description.trim() || null,
          location_name: form.location_name.trim() || null,
          address: form.address.trim() || null,
          latitude: form.latitude,
          longitude: form.longitude,
          priority: form.priority,
          garbage_photo_urls: garbageUrls,
        }),
      });
      if (!res.ok) { const b = await res.json().catch(() => ({})); throw new Error(b.detail || 'Failed to create'); }
      onCreated();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to create');
    } finally {
      setSaving(false);
      setUploading(false);
    }
  }

  const inputStyle: React.CSSProperties = {
    width: '100%', boxSizing: 'border-box', padding: '9px 12px',
    borderRadius: 6, border: '1px solid var(--col-border)', background: 'var(--col-surface)',
    color: 'var(--col-text)', fontSize: '0.83rem', outline: 'none', fontFamily: 'Inter, sans-serif',
  };
  const labelStyle: React.CSSProperties = {
    display: 'block', fontSize: '0.7rem', fontWeight: 700, color: 'var(--col-text-muted)',
    textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 6,
  };

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <form
        onClick={e => e.stopPropagation()}
        onSubmit={handleSubmit}
        style={{ background: 'var(--col-card)', border: '1px solid var(--col-border)', borderRadius: 12, width: '100%', maxWidth: 560, padding: '28px 28px 24px', maxHeight: '90vh', overflowY: 'auto' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 22 }}>
          <div>
            <div style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--col-text)' }}>Create Cleanup Task</div>
            <div style={{ fontSize: '0.73rem', color: 'var(--col-text-muted)', marginTop: 2 }}>Users will be able to see and complete this task</div>
          </div>
          <button type="button" onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--col-text-muted)', padding: 4 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M18 6L6 18M6 6l12 12" /></svg>
          </button>
        </div>

        {err && <div style={{ padding: '8px 12px', background: 'rgba(220,38,38,0.09)', border: '1px solid rgba(220,38,38,0.18)', borderRadius: 6, color: '#f87171', fontSize: '0.78rem', marginBottom: 16 }}>{err}</div>}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={labelStyle}>Title *</label>
            <input style={inputStyle} placeholder="e.g. Clean up plastic waste near riverside" value={form.title} onChange={e => setField('title', e.target.value)} required />
          </div>

          <div>
            <label style={labelStyle}>Description</label>
            <textarea style={{ ...inputStyle, resize: 'vertical', minHeight: 72 }} placeholder="Describe what needs to be done..." value={form.description} onChange={e => setField('description', e.target.value)} />
          </div>

          <div>
            <label style={labelStyle}>Location Name (optional label)</label>
            <input style={inputStyle} placeholder="e.g. Riverside Park, Gate 3" value={form.location_name} onChange={e => setField('location_name', e.target.value)} />
          </div>

          <div>
            <label style={labelStyle}>Pin Location on Map</label>
            <MapPicker lat={form.latitude} lng={form.longitude} onChange={handleMapChange} />
            <p style={{ fontSize: '0.68rem', color: 'var(--col-text-dim)', marginTop: 5 }}>
              Click on the map to place a marker, or drag the marker to adjust.
            </p>
          </div>

          <button
            type="button"
            onClick={useMyLocation}
            disabled={locating}
            style={{ padding: '7px 14px', borderRadius: 6, border: '1px solid var(--col-border)', background: 'transparent', color: 'var(--col-text-muted)', fontSize: '0.75rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, width: 'fit-content' }}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><circle cx="12" cy="12" r="10" /><circle cx="12" cy="12" r="3" /></svg>
            {locating ? 'Getting location…' : 'Use My Location'}
          </button>

          <div>
            <label style={labelStyle}>Address</label>
            <input style={inputStyle} placeholder="Auto-filled when you place a marker — or type manually" value={form.address} onChange={e => setField('address', e.target.value)} />
          </div>

          {(form.latitude !== null && form.longitude !== null) && (
            <div style={{ fontSize: '0.7rem', color: 'var(--col-text-dim)', padding: '6px 10px', background: 'var(--col-surface)', borderRadius: 6, border: '1px solid var(--col-border)' }}>
              Coordinates: {form.latitude.toFixed(5)}, {form.longitude.toFixed(5)}
            </div>
          )}

          <div>
            <label style={labelStyle}>Priority</label>
            <select style={inputStyle} value={form.priority} onChange={e => setField('priority', e.target.value as CreateForm['priority'])}>
              {['low', 'medium', 'high', 'critical'].map(p => <option key={p} value={p}>{p.charAt(0).toUpperCase() + p.slice(1)}</option>)}
            </select>
          </div>

          <div>
            <label style={labelStyle}>Garbage Site Photos (optional)</label>
            <div
              onClick={() => fileInputRef.current?.click()}
              style={{ border: '1px dashed var(--col-border)', borderRadius: 8, padding: '18px', textAlign: 'center', cursor: 'pointer', color: 'var(--col-text-muted)', fontSize: '0.78rem', background: 'var(--col-surface)' }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} style={{ margin: '0 auto 6px', display: 'block', opacity: 0.5 }}><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" /></svg>
              Click to select up to 5 photos of the garbage site
            </div>
            <input ref={fileInputRef} type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={handleGarbageFiles} />

            {garbagePreviews.length > 0 && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                {garbagePreviews.map((src, i) => (
                  <div key={i} style={{ position: 'relative', width: 72, height: 72 }}>
                    <img src={src} alt={`Garbage ${i + 1}`} style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 6, border: '1px solid var(--col-border)' }} />
                    <button
                      type="button"
                      onClick={() => removeGarbageFile(i)}
                      style={{ position: 'absolute', top: -6, right: -6, width: 18, height: 18, borderRadius: '50%', border: 'none', background: '#f87171', color: '#fff', fontSize: '0.6rem', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700 }}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 22 }}>
          <button type="button" onClick={onClose} disabled={saving} style={{ padding: '8px 18px', borderRadius: 6, border: '1px solid var(--col-border)', background: 'transparent', color: 'var(--col-text-muted)', fontSize: '0.82rem', cursor: 'pointer', fontWeight: 600 }}>Cancel</button>
          <button type="submit" disabled={saving} style={{ padding: '8px 20px', borderRadius: 6, border: 'none', background: 'rgba(200,169,110,0.2)', color: '#c8a96e', fontSize: '0.82rem', cursor: saving ? 'not-allowed' : 'pointer', fontWeight: 700, opacity: saving ? 0.6 : 1, display: 'flex', alignItems: 'center', gap: 7 }}>
            {(saving || uploading) && <div style={{ width: 12, height: 12, border: '2px solid rgba(200,169,110,0.3)', borderTopColor: '#c8a96e', borderRadius: '50%', animation: '_cspin 0.7s linear infinite' }} />}
            {uploading ? 'Uploading…' : saving ? 'Creating…' : 'Create Task'}
          </button>
        </div>
      </form>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function ReporterCleanupPage() {
  const [tasks, setTasks] = useState<CleanupTask[]>([]);
  const [tab, setTab] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [detailTask, setDetailTask] = useState<CleanupTask | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await fetch('/api/cleanup/my?limit=100', { credentials: 'include' });
      if (!res.ok) { const b = await res.json().catch(() => ({})); throw new Error(b.detail || 'Failed to load'); }
      const data = await res.json();
      setTasks(data.tasks || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load tasks');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const displayed = tab === 'all' ? tasks : tasks.filter(t => t.status === tab);

  const stats = {
    open:            tasks.filter(t => t.status === 'open').length,
    proof_submitted: tasks.filter(t => t.status === 'proof_submitted').length,
    completed:       tasks.filter(t => t.status === 'completed').length,
    total:           tasks.length,
  };

  function handleTaskUpdated(updated: CleanupTask) {
    setTasks(prev => prev.map(t => t.id === updated.id ? updated : t));
    // Keep the detail modal open with the updated task
    setDetailTask(updated);
  }

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <div style={{ width: '100%', padding: 'clamp(24px,3vw,40px)', paddingBottom: 60, boxSizing: 'border-box', fontFamily: 'Inter, sans-serif' }}>
      <style>{SPIN}</style>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 32, paddingBottom: 24, borderBottom: '1px solid #1e1a24', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: 'clamp(1.5rem,2.5vw,2rem)', fontWeight: 700, color: 'rgba(255,255,255,0.9)', letterSpacing: '-0.02em', margin: '0 0 6px' }}>Cleanup Tasks</h1>
          <p style={{ fontSize: '0.88rem', color: 'rgba(255,255,255,0.38)', margin: 0 }}>Create cleanup tasks for users to complete — click any task to view details or review proof</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexShrink: 0, alignItems: 'center' }}>
          <button onClick={load} style={{ padding: '7px 14px', borderRadius: 8, border: '1px solid #2a2530', background: 'transparent', color: 'rgba(255,255,255,0.4)', fontSize: '0.75rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><polyline points="23 4 23 10 17 10" /><polyline points="1 20 1 14 7 14" /><path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" /></svg>
            Refresh
          </button>
          <button onClick={() => setShowCreate(true)} style={{ padding: '9px 20px', borderRadius: 8, border: 'none', background: 'rgba(200,169,110,0.15)', color: '#c8a96e', fontSize: '0.82rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
            New Task
          </button>
        </div>
      </div>

      {/* Stats */}
      {!loading && tasks.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(140px,1fr))', gap: 14, marginBottom: 28 }}>
          {[
            { label: 'Open',         value: stats.open,            color: '#60a5fa' },
            { label: 'Needs Review', value: stats.proof_submitted, color: '#fbbf24' },
            { label: 'Completed',    value: stats.completed,       color: '#c8a96e' },
            { label: 'Total',        value: stats.total,           color: 'rgba(255,255,255,0.5)' },
          ].map(s => (
            <div key={s.label} style={{ background: '#0D0B0F', border: '1px solid #1e1a24', borderRadius: 10, padding: '16px 20px' }}>
              <div style={{ fontSize: '1.6rem', fontWeight: 700, color: s.color, lineHeight: 1, marginBottom: 4 }}>{s.value}</div>
              <div style={{ fontSize: '0.65rem', color: 'rgba(255,255,255,0.3)', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 600 }}>{s.label}</div>
            </div>
          ))}
        </div>
      )}

      {/* Proof-needs-review alert */}
      {stats.proof_submitted > 0 && (
        <div style={{ padding: '10px 16px', background: 'rgba(251,191,36,0.08)', border: '1px solid rgba(251,191,36,0.25)', borderRadius: 8, display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20, fontSize: '0.82rem', color: '#fbbf24' }}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></svg>
          <strong>{stats.proof_submitted} task{stats.proof_submitted > 1 ? 's' : ''}</strong> waiting for your review — click the task card to review proof photos
        </div>
      )}

      {/* Error */}
      {error && <div style={{ padding: '12px 16px', background: 'rgba(220,38,38,0.09)', border: '1px solid rgba(220,38,38,0.18)', borderRadius: 6, color: '#f87171', fontSize: '0.82rem', marginBottom: 20 }}>{error}</div>}

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 20 }}>
        {TABS.map(t => (
          <button key={t.value} onClick={() => setTab(t.value)} style={{
            padding: '5px 14px', borderRadius: 6, border: '1px solid',
            fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer',
            borderColor: tab === t.value ? 'rgba(200,169,110,0.5)' : 'var(--col-border)',
            background: tab === t.value ? 'rgba(200,169,110,0.1)' : 'transparent',
            color: tab === t.value ? '#c8a96e' : 'var(--col-text-muted)',
            display: 'flex', alignItems: 'center', gap: 6,
          }}>
            {t.label}
            {t.value === 'proof_submitted' && stats.proof_submitted > 0 && (
              <span style={{ background: '#fbbf24', color: '#000', fontSize: '0.6rem', fontWeight: 800, borderRadius: 20, padding: '1px 6px', lineHeight: 1.4 }}>{stats.proof_submitted}</span>
            )}
          </button>
        ))}
      </div>

      {/* Loading */}
      {loading && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--col-text-muted)', fontSize: '0.85rem', padding: '40px 0' }}>
          <div style={{ width: 16, height: 16, border: '2px solid var(--col-border)', borderTopColor: '#c8a96e', borderRadius: '50%', animation: '_cspin 0.7s linear infinite' }} />
          Loading tasks…
        </div>
      )}

      {/* Empty */}
      {!loading && !error && displayed.length === 0 && (
        <div style={{ textAlign: 'center', padding: '60px 24px', color: 'var(--col-text-muted)' }}>
          <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.2, margin: '0 auto 16px', display: 'block' }}>
            <polyline points="9 11 12 14 22 4" /><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11" />
          </svg>
          <p style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--col-text)', marginBottom: 6 }}>
            {tab === 'all' ? 'No cleanup tasks yet' : `No ${tab.replace('_', ' ')} tasks`}
          </p>
          <p style={{ fontSize: '0.8rem', marginBottom: 20 }}>
            {tab === 'all' ? 'Create your first cleanup task so users can help clean up waste in the field.' : 'Switch to "All Tasks" to see everything.'}
          </p>
          {tab === 'all' && (
            <button onClick={() => setShowCreate(true)} style={{ padding: '8px 20px', borderRadius: 6, border: 'none', background: 'rgba(200,169,110,0.15)', color: '#c8a96e', fontSize: '0.82rem', fontWeight: 700, cursor: 'pointer' }}>
              Create First Task
            </button>
          )}
        </div>
      )}

      {/* Task cards */}
      {!loading && displayed.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 20, alignItems: 'start' }}>
          {displayed.map(task => {
            const isReviewable = task.status === 'proof_submitted';
            const locationLabel = task.address || task.location_name;
            const firstGarbagePhoto = task.garbage_photo_urls?.[0];

            return (
              <div
                key={task.id}
                onClick={() => setDetailTask(task)}
                style={{
                  background: '#0D0B0F',
                  border: `1px solid ${isReviewable ? 'rgba(251,191,36,0.35)' : '#1e1a24'}`,
                  borderRadius: 12, overflow: 'hidden', cursor: 'pointer',
                  transition: 'border-color 0.18s, transform 0.18s, box-shadow 0.18s, background 0.18s',
                  opacity: task.status === 'cancelled' ? 0.5 : 1,
                  display: 'flex', flexDirection: 'column',
                }}
                onMouseEnter={e => {
                  (e.currentTarget as HTMLDivElement).style.background = '#131118';
                  (e.currentTarget as HTMLDivElement).style.borderColor = isReviewable ? 'rgba(251,191,36,0.6)' : '#3a3545';
                  (e.currentTarget as HTMLDivElement).style.transform = 'translateY(-2px)';
                  (e.currentTarget as HTMLDivElement).style.boxShadow = '0 12px 40px rgba(0,0,0,0.5)';
                }}
                onMouseLeave={e => {
                  (e.currentTarget as HTMLDivElement).style.background = '#0D0B0F';
                  (e.currentTarget as HTMLDivElement).style.borderColor = isReviewable ? 'rgba(251,191,36,0.35)' : '#1e1a24';
                  (e.currentTarget as HTMLDivElement).style.transform = 'translateY(0)';
                  (e.currentTarget as HTMLDivElement).style.boxShadow = 'none';
                }}
              >
                {/* Garbage site photo banner */}
                {firstGarbagePhoto && (
                  <div style={{ width: '100%', height: 160, overflow: 'hidden', position: 'relative', flexShrink: 0 }}>
                    <img
                      src={firstGarbagePhoto}
                      alt="Garbage site"
                      onError={e => { (e.target as HTMLImageElement).parentElement!.style.display = 'none'; }}
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    />
                    {(task.garbage_photo_urls?.length ?? 0) > 1 && (
                      <div style={{ position: 'absolute', bottom: 8, right: 8, background: 'rgba(0,0,0,0.65)', color: '#fff', fontSize: '0.65rem', fontWeight: 700, padding: '3px 9px', borderRadius: 20, display: 'flex', alignItems: 'center', gap: 4 }}>
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
                        {task.garbage_photo_urls?.length}
                      </div>
                    )}
                  </div>
                )}

                <div style={{ padding: '14px 16px', flex: 1, display: 'flex', flexDirection: 'column' }}>
                  {/* Top row */}
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <StatusBadge status={task.status} />
                      <PriorityDot priority={task.priority} />
                    </div>
                    <span style={{ fontSize: '0.68rem', color: 'var(--col-text-dim)', whiteSpace: 'nowrap' }}>{timeAgo(task.created_at)}</span>
                  </div>

                  {/* Title + location */}
                  <div style={{ marginBottom: 8 }}>
                    <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--col-text)', marginBottom: 3 }}>{task.title}</div>
                    {locationLabel && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: '0.73rem', color: 'var(--col-text-muted)' }}>
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z" /><circle cx="12" cy="10" r="3" /></svg>
                        <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{locationLabel}</span>
                      </div>
                    )}
                    {task.description && (
                      <div style={{ fontSize: '0.75rem', color: 'var(--col-text-muted)', marginTop: 5, lineHeight: 1.5, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                        {task.description}
                      </div>
                    )}
                  </div>

                  {/* Proof submitted info */}
                  {task.status === 'proof_submitted' && task.submitter_name && (
                    <div style={{ padding: '7px 10px', background: 'rgba(251,191,36,0.06)', border: '1px solid rgba(251,191,36,0.2)', borderRadius: 6, marginTop: 'auto', fontSize: '0.75rem', color: '#fbbf24' }}>
                      <strong>{task.submitter_name}</strong> submitted proof — <strong>click to review</strong>
                    </div>
                  )}

                  {/* Completed info */}
                  {task.status === 'completed' && task.submitter_name && (
                    <div style={{ padding: '7px 10px', background: 'rgba(200,169,110,0.07)', border: '1px solid rgba(200,169,110,0.22)', borderRadius: 6, marginTop: 'auto', fontSize: '0.75rem', color: '#c8a96e' }}>
                      ✓ Completed by <strong>{task.submitter_name}</strong>
                    </div>
                  )}

                  {/* Rejected reason */}
                  {task.status === 'open' && task.rejected_reason && (
                    <div style={{ padding: '7px 10px', background: 'rgba(248,113,113,0.06)', border: '1px solid rgba(248,113,113,0.2)', borderRadius: 6, marginTop: 'auto', fontSize: '0.73rem', color: '#f87171' }}>
                      Proof rejected — task is open again
                    </div>
                  )}

                  {/* Click hint */}
                  <div style={{ marginTop: 'auto', paddingTop: 10, borderTop: '1px solid #1e1a24', display: 'flex', justifyContent: 'flex-end' }}>
                    <span style={{ fontSize: '0.68rem', color: 'rgba(255,255,255,0.28)', display: 'flex', alignItems: 'center', gap: 4 }}>
                      View details
                      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><polyline points="9 18 15 12 9 6" /></svg>
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modals */}
      {showCreate && (
        <CreateModal
          onClose={() => setShowCreate(false)}
          onCreated={() => { setShowCreate(false); load(); }}
        />
      )}
      {detailTask && (
        <TaskDetailModal
          task={detailTask}
          onClose={() => setDetailTask(null)}
          onUpdated={handleTaskUpdated}
        />
      )}
    </div>
  );
}
