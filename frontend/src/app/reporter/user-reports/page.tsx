'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { fmtDate as istFmtDate } from '@/lib/date-utils';
import { getCsrfToken } from '@/lib/auth-utils';

interface Report {
  id: string;
  image_url: string | null;
  video_url: string | null;
  media_type: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  severity: string;
  description: string | null;
  status: string;
  estimated_waste_kg: number | null;
  detection_rating: number | null;
  created_at: string;
  latitude: number | null;
  longitude: number | null;
  reporter_id: string | null;
}

interface Detection {
  id: string;
  class_name: string;
  confidence: number;
}


const SEVERITY_COLOR: Record<string, string> = {
  low: '#4ade80',
  medium: '#fbbf24',
  high: '#fb923c',
  critical: '#f87171',
};

const STATUS_COLOR: Record<string, string> = {
  pending:     '#a78bfa',
  approved:    '#C9A96E',
  in_progress: '#fbbf24',
  resolved:    '#4ade80',
  rejected:    '#f87171',
};

const STATUS_ACTIONS = [
  { label: 'Approve', value: 'approved', color: '#C9A96E',  bg: 'rgba(201,169,110,0.12)', border: 'rgba(201,169,110,0.35)' },
  { label: 'Reject',  value: 'rejected', color: '#f87171',  bg: 'rgba(248,113,113,0.10)', border: 'rgba(248,113,113,0.30)' },
  { label: 'Pending', value: 'pending',  color: '#a78bfa',  bg: 'rgba(167,139,250,0.10)', border: 'rgba(167,139,250,0.30)' },
];

const ReportPinMap = dynamic(() => import('../my-reports/ReportPinMap'), {
  ssr: false,
  loading: () => (
    <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.3)', borderRadius: 10 }}>
      <span style={{ color: 'rgba(255,255,255,0.4)', fontSize: '0.8rem' }}>Loading map…</span>
    </div>
  ),
});

/* ──────────── Detail Modal ──────────── */
function ReportDetailModal({
  report: initialReport,
  onClose,
  onStatusChange,
  onDeleted,
}: {
  report: Report;
  onClose: () => void;
  onStatusChange: (id: string, newStatus: string) => void;
  onDeleted: (id: string) => void;
}) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const [report, setReport] = useState<Report>(initialReport);
  const [detections, setDetections] = useState<Detection[] | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusError, setStatusError] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [cleanupTask, setCleanupTask] = useState<{ id: string; status: string; title: string } | null | undefined>(undefined);
  const [creatingTask, setCreatingTask] = useState(false);
  const [taskError, setTaskError] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  // Fetch detections lazily — photo is already available from card data
  useEffect(() => {
    fetch(`/api/reports/reporter/user-reports/${report.id}`, { credentials: 'include' })
      .then(r => r.json())
      .then(d => setDetections(d.detections || []))
      .catch(() => setDetections([]));
  }, [report.id]);

  useEffect(() => {
    fetch(`/api/cleanup/by-report/${report.id}`, { credentials: 'include' })
      .then(r => r.json())
      .then(d => setCleanupTask(d.task ?? null))
      .catch(() => setCleanupTask(null));
  }, [report.id]);

  async function handleStatusChange(newStatus: string) {
    if (newStatus === report.status) return;
    setStatusLoading(true);
    setStatusError('');
    try {
      const csrf = await getCsrfToken();
      const res = await fetch(`/api/reports/reporter/user-reports/${report.id}/status`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf ?? '' },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || `Error ${res.status}`);
      setReport(r => ({ ...r, status: newStatus }));
      onStatusChange(report.id, newStatus);
    } catch (e) {
      setStatusError(e instanceof Error ? e.message : 'Failed to update status');
    } finally {
      setStatusLoading(false);
    }
  }

  async function handleDelete() {
    setDeleteLoading(true);
    setDeleteError('');
    try {
      const csrf = await getCsrfToken();
      const res = await fetch(`/api/reports/reporter/user-reports/${report.id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { 'X-CSRF-Token': csrf ?? '' },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || `Error ${res.status}`);
      onDeleted(report.id);
      onClose();
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : 'Failed to delete');
      setDeleteLoading(false);
      setDeleteConfirm(false);
    }
  }

  async function handleCreateCleanupTask() {
    setCreatingTask(true);
    setTaskError('');
    try {
      const csrf = await getCsrfToken();
      const severityToPriority: Record<string, string> = { low: 'low', medium: 'medium', high: 'high', critical: 'critical' };
      const body = {
        title: `Cleanup: ${report.address || report.city || 'Waste site'}`,
        description: report.description || undefined,
        address: report.address || undefined,
        latitude: report.latitude ?? undefined,
        longitude: report.longitude ?? undefined,
        priority: severityToPriority[report.severity] || 'medium',
        garbage_photo_urls: report.image_url ? [report.image_url] : [],
        report_id: report.id,
      };
      const res = await fetch('/api/cleanup', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf ?? '' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || `Error ${res.status}`);
      setCleanupTask({ id: data.task.id, status: data.task.status, title: data.task.title });
    } catch (e) {
      setTaskError(e instanceof Error ? e.message : 'Failed to create cleanup task');
    } finally {
      setCreatingTask(false);
    }
  }

  const sevColor = SEVERITY_COLOR[report.severity] || '#888';
  const statColor = STATUS_COLOR[report.status] || '#888';
  const date = istFmtDate(report.created_at);
  const hasCoords = report.latitude != null && report.longitude != null;
  const isVideo = report.media_type === 'video' || !!report.video_url;
  const playUrl = isVideo ? report.video_url : report.image_url;

  return (
    <div
      ref={overlayRef}
      onClick={(e) => e.target === overlayRef.current && onClose()}
      style={{
        position: 'fixed', inset: 0, zIndex: 200,
        background: 'rgba(0,0,0,0.88)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '20px',
        backdropFilter: 'blur(6px)',
      }}
    >
      <div style={{
        width: '100%', maxWidth: 1100,
        maxHeight: '92vh',
        background: '#0D0B0F',
        border: '1px solid #2a2530',
        borderRadius: 14,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        boxShadow: '0 40px 120px rgba(0,0,0,0.9)',
      }}>
        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 12,
          padding: '16px 22px',
          borderBottom: '1px solid #1e1a24',
          flexShrink: 0,
        }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{
                padding: '3px 10px', borderRadius: 20,
                fontSize: '0.65rem', fontWeight: 700, textTransform: 'capitalize',
                background: `${sevColor}20`, color: sevColor, border: `1px solid ${sevColor}40`,
              }}>{report.severity}</span>
              <span style={{
                padding: '3px 10px', borderRadius: 20,
                fontSize: '0.65rem', fontWeight: 600, textTransform: 'capitalize',
                background: `${statColor}18`, color: statColor, border: `1px solid ${statColor}35`,
              }}>{report.status.replace(/_/g, ' ')}</span>
              <span style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.3)', fontFamily: 'monospace' }}>{date}</span>
            </div>
            <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'rgba(255,255,255,0.8)', marginTop: 5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {report.address || report.city || 'Unknown location'}
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: '50%', width: 34, height: 34,
              color: 'rgba(255,255,255,0.6)', fontSize: '1rem', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
            }}
            aria-label="Close"
          >✕</button>
        </div>

        {/* Body — two columns */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))',
          flex: 1,
          overflow: 'hidden',
          minHeight: 0,
        }}>
          {/* Left */}
          <div style={{ overflowY: 'auto', padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: 18, borderRight: '1px solid #1e1a24' }}>
            {/* Media — always rendered, placeholder when no image */}
            <div style={{ borderRadius: 10, overflow: 'hidden', background: '#0a0810', border: '1px solid #2a2530', height: 260, flexShrink: 0, position: 'relative' }}>
              {isVideo && playUrl ? (
                <video src={playUrl} controls style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', background: '#000' }} />
              ) : playUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={playUrl} alt="Report" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
              ) : (
                <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, color: 'rgba(255,255,255,0.15)' }}>
                  <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1} strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>
                  </svg>
                  <span style={{ fontSize: '0.72rem', letterSpacing: '0.1em', textTransform: 'uppercase' }}>No photo</span>
                </div>
              )}
              {/* Severity stripe at bottom */}
              <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 3, background: sevColor, opacity: 0.6 }} />
            </div>

            {/* Stats */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10 }}>
              {[
                { label: 'Est. Waste', value: report.estimated_waste_kg != null ? `${report.estimated_waste_kg} kg` : '—' },
                { label: 'AI Rating',  value: report.detection_rating != null  ? `${report.detection_rating}/5`        : '—' },
              ].map(({ label, value }) => (
                <div key={label} style={{
                  background: 'rgba(255,255,255,0.03)', border: '1px solid #1e1a24', borderRadius: 8,
                  padding: '12px 14px', textAlign: 'center',
                }}>
                  <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'rgba(255,255,255,0.85)', marginBottom: 3 }}>{value}</div>
                  <div style={{ fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'rgba(255,255,255,0.3)' }}>{label}</div>
                </div>
              ))}
            </div>

            {/* Description */}
            {report.description && (
              <div>
                <div style={{ fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'rgba(255,255,255,0.3)', marginBottom: 6 }}>Description</div>
                <p style={{ fontSize: '0.83rem', color: 'rgba(255,255,255,0.6)', lineHeight: 1.6, margin: 0 }}>{report.description}</p>
              </div>
            )}

            {/* AI Rating stars */}
            {report.detection_rating != null && (
              <div>
                <div style={{ fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'rgba(255,255,255,0.3)', marginBottom: 6 }}>AI Detection Rating</div>
                <div style={{ display: 'flex', gap: 3, alignItems: 'center' }}>
                  {[1,2,3,4,5].map(n => (
                    <span key={n} style={{ fontSize: '1.25rem', color: n <= (report.detection_rating ?? 0) ? '#fbbf24' : 'rgba(255,255,255,0.12)' }}>★</span>
                  ))}
                  <span style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.4)', marginLeft: 6 }}>{report.detection_rating}/5</span>
                </div>
              </div>
            )}

            {/* GPS */}
            {hasCoords && (
              <div style={{ padding: '10px 14px', background: 'rgba(255,255,255,0.03)', border: '1px solid #1e1a24', borderRadius: 8 }}>
                <div style={{ fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'rgba(255,255,255,0.3)', marginBottom: 4 }}>GPS Coordinates</div>
                <div style={{ fontSize: '0.78rem', fontFamily: 'monospace', color: 'rgba(255,255,255,0.55)' }}>
                  {report.latitude!.toFixed(6)}, {report.longitude!.toFixed(6)}
                </div>
              </div>
            )}

            {/* AI Detections */}
            {detections === null ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'rgba(255,255,255,0.3)', fontSize: '0.75rem' }}>
                <style>{`@keyframes urDetSpin { to { transform: rotate(360deg); } }`}</style>
                <div style={{ width: 12, height: 12, border: '2px solid rgba(201,169,110,0.15)', borderTopColor: '#C9A96E', borderRadius: '50%', animation: 'urDetSpin 0.7s linear infinite', flexShrink: 0 }} />
                Loading detections…
              </div>
            ) : detections.length > 0 ? (
              <div>
                <div style={{ fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'rgba(255,255,255,0.3)', marginBottom: 8 }}>AI Detections</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {detections.map(det => (
                    <div key={det.id} style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      padding: '10px 14px', border: '1px solid #1e1a24', borderRadius: 6,
                      borderLeft: '2px solid rgba(201,169,110,0.3)',
                    }}>
                      <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'rgba(255,255,255,0.75)', textTransform: 'capitalize' }}>
                        {det.class_name.replace(/_/g, ' ')}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div style={{ width: 70, height: 3, background: '#1e1a24', borderRadius: 2, overflow: 'hidden' }}>
                          <div style={{ width: `${Math.round(det.confidence * 100)}%`, height: '100%', background: '#C9A96E', opacity: 0.7, borderRadius: 2 }} />
                        </div>
                        <span style={{ fontFamily: 'monospace', fontSize: '0.7rem', color: 'rgba(255,255,255,0.4)' }}>
                          {Math.round(det.confidence * 100)}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {/* ── Cleanup task section (same as reporter my-reports) ── */}
            {report.status !== 'rejected' && (
              <div style={{ borderTop: '1px solid #1e1a24', paddingTop: 16 }}>
                <div style={{ fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'rgba(255,255,255,0.3)', marginBottom: 10 }}>Cleanup Task</div>

                {cleanupTask === undefined && (
                  <div style={{ fontSize: '0.78rem', color: 'rgba(255,255,255,0.3)' }}>Checking…</div>
                )}

                {report.status === 'resolved' && cleanupTask === null && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', background: 'rgba(74,222,128,0.07)', border: '1px solid rgba(74,222,128,0.2)', borderRadius: 8 }}>
                    <span style={{ color: '#4ade80', fontSize: '1rem' }}>✓</span>
                    <span style={{ fontSize: '0.8rem', color: '#4ade80', fontWeight: 600 }}>Report resolved</span>
                  </div>
                )}

                {cleanupTask && (
                  <div style={{ padding: '12px 14px', background: 'rgba(201,169,110,0.07)', border: '1px solid rgba(201,169,110,0.2)', borderRadius: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: '0.78rem', color: '#C9A96E', fontWeight: 600 }}>Cleanup task created</span>
                      <span style={{
                        padding: '2px 8px', borderRadius: 12, fontSize: '0.62rem', fontWeight: 700, textTransform: 'uppercase',
                        background: cleanupTask.status === 'completed' ? 'rgba(74,222,128,0.12)' : 'rgba(251,191,36,0.12)',
                        color: cleanupTask.status === 'completed' ? '#4ade80' : '#fbbf24',
                        border: `1px solid ${cleanupTask.status === 'completed' ? 'rgba(74,222,128,0.3)' : 'rgba(251,191,36,0.3)'}`,
                      }}>
                        {cleanupTask.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.45)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{cleanupTask.title}</div>
                    <a href="/reporter/cleanup" style={{ fontSize: '0.72rem', color: '#C9A96E', textDecoration: 'none', fontWeight: 600 }}>View in Cleanup Jobs →</a>
                  </div>
                )}

                {cleanupTask === null && report.status !== 'resolved' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <p style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.38)', margin: 0, lineHeight: 1.5 }}>
                      Create a cleanup task so volunteers can clean this site. Once you verify the proof, mark this report as resolved.
                    </p>
                    {taskError && (
                      <div style={{ padding: '8px 12px', background: 'rgba(220,38,38,0.09)', border: '1px solid rgba(220,38,38,0.2)', borderRadius: 6, color: '#f87171', fontSize: '0.75rem' }}>
                        {taskError}
                      </div>
                    )}
                    <button
                      onClick={handleCreateCleanupTask}
                      disabled={creatingTask}
                      style={{
                        padding: '10px 18px',
                        background: creatingTask ? 'rgba(201,169,110,0.1)' : 'rgba(201,169,110,0.15)',
                        border: '1px solid rgba(201,169,110,0.4)',
                        borderRadius: 8,
                        color: '#C9A96E',
                        fontSize: '0.8rem', fontWeight: 700,
                        cursor: creatingTask ? 'not-allowed' : 'pointer',
                        display: 'flex', alignItems: 'center', gap: 8,
                        transition: 'background 0.15s',
                        opacity: creatingTask ? 0.6 : 1,
                      }}
                    >
                      {creatingTask ? (
                        <>
                          <style>{`@keyframes urSpin { to { transform: rotate(360deg); } }`}</style>
                          <div style={{ width: 12, height: 12, border: '2px solid rgba(201,169,110,0.2)', borderTopColor: '#C9A96E', borderRadius: '50%', animation: 'urSpin 0.7s linear infinite' }} />
                          Creating…
                        </>
                      ) : (
                        <>
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                            <path d="M12 5v14M5 12h14" />
                          </svg>
                          Create Cleanup Task
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* ── Status management ── */}
            <div style={{ borderTop: '1px solid #1e1a24', paddingTop: 16 }}>
              <div style={{ fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'rgba(255,255,255,0.3)', marginBottom: 10 }}>Change Status</div>
              {statusError && (
                <div style={{ padding: '8px 12px', background: 'rgba(220,38,38,0.09)', border: '1px solid rgba(220,38,38,0.2)', borderRadius: 6, color: '#f87171', fontSize: '0.75rem', marginBottom: 10 }}>
                  {statusError}
                </div>
              )}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {STATUS_ACTIONS.map(a => (
                  <button
                    key={a.value}
                    disabled={statusLoading || report.status === a.value}
                    onClick={() => handleStatusChange(a.value)}
                    style={{
                      padding: '8px 16px',
                      background: report.status === a.value ? a.bg : 'transparent',
                      border: `1px solid ${report.status === a.value ? a.border : '#2a2530'}`,
                      borderRadius: 8,
                      color: report.status === a.value ? a.color : 'rgba(255,255,255,0.45)',
                      fontSize: '0.75rem', fontWeight: 600,
                      cursor: report.status === a.value || statusLoading ? 'not-allowed' : 'pointer',
                      opacity: statusLoading ? 0.6 : 1,
                      transition: 'background 0.15s, border-color 0.15s, color 0.15s',
                    }}
                    onMouseEnter={e => {
                      if (report.status !== a.value && !statusLoading) {
                        (e.currentTarget as HTMLButtonElement).style.background = a.bg;
                        (e.currentTarget as HTMLButtonElement).style.borderColor = a.border;
                        (e.currentTarget as HTMLButtonElement).style.color = a.color;
                      }
                    }}
                    onMouseLeave={e => {
                      if (report.status !== a.value) {
                        (e.currentTarget as HTMLButtonElement).style.background = 'transparent';
                        (e.currentTarget as HTMLButtonElement).style.borderColor = '#2a2530';
                        (e.currentTarget as HTMLButtonElement).style.color = 'rgba(255,255,255,0.45)';
                      }
                    }}
                  >
                    {statusLoading && report.status !== a.value ? '…' : a.label}
                    {report.status === a.value && ' ✓'}
                  </button>
                ))}
              </div>
            </div>

            {/* ── Delete section ── */}
            <div style={{ borderTop: '1px solid #1e1a24', paddingTop: 16 }}>
              <div style={{ fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'rgba(255,255,255,0.3)', marginBottom: 10 }}>Danger Zone</div>
              {deleteError && (
                <div style={{ padding: '8px 12px', background: 'rgba(220,38,38,0.09)', border: '1px solid rgba(220,38,38,0.2)', borderRadius: 6, color: '#f87171', fontSize: '0.75rem', marginBottom: 10 }}>
                  {deleteError}
                </div>
              )}
              {!deleteConfirm ? (
                <button
                  onClick={() => setDeleteConfirm(true)}
                  style={{
                    padding: '9px 18px',
                    background: 'transparent',
                    border: '1px solid rgba(248,113,113,0.25)',
                    borderRadius: 8,
                    color: 'rgba(248,113,113,0.7)',
                    fontSize: '0.78rem', fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex', alignItems: 'center', gap: 7,
                    transition: 'background 0.15s, border-color 0.15s, color 0.15s',
                  }}
                  onMouseEnter={e => {
                    (e.currentTarget as HTMLButtonElement).style.background = 'rgba(248,113,113,0.09)';
                    (e.currentTarget as HTMLButtonElement).style.borderColor = 'rgba(248,113,113,0.5)';
                    (e.currentTarget as HTMLButtonElement).style.color = '#f87171';
                  }}
                  onMouseLeave={e => {
                    (e.currentTarget as HTMLButtonElement).style.background = 'transparent';
                    (e.currentTarget as HTMLButtonElement).style.borderColor = 'rgba(248,113,113,0.25)';
                    (e.currentTarget as HTMLButtonElement).style.color = 'rgba(248,113,113,0.7)';
                  }}
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14H6L5 6" /><path d="M10 11v6M14 11v6" /><path d="M9 6V4h6v2" />
                  </svg>
                  Delete Report
                </button>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <p style={{ fontSize: '0.78rem', color: '#f87171', margin: 0, lineHeight: 1.5 }}>
                    This will permanently delete the report, all detections, and any map pin. This cannot be undone.
                  </p>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      onClick={handleDelete}
                      disabled={deleteLoading}
                      style={{
                        padding: '8px 18px', background: 'rgba(248,113,113,0.15)',
                        border: '1px solid rgba(248,113,113,0.4)', borderRadius: 8,
                        color: '#f87171', fontSize: '0.78rem', fontWeight: 700,
                        cursor: deleteLoading ? 'not-allowed' : 'pointer',
                        opacity: deleteLoading ? 0.6 : 1,
                      }}
                    >
                      {deleteLoading ? 'Deleting…' : 'Yes, Delete'}
                    </button>
                    <button
                      onClick={() => setDeleteConfirm(false)}
                      style={{
                        padding: '8px 18px', background: 'transparent',
                        border: '1px solid #2a2530', borderRadius: 8,
                        color: 'rgba(255,255,255,0.45)', fontSize: '0.78rem', fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right — Map */}
          <div style={{ position: 'relative', background: '#0a0a0f', display: 'flex', flexDirection: 'column' }}>
            {hasCoords ? (
              <>
                <div style={{
                  position: 'absolute', top: 14, left: 14, zIndex: 10,
                  background: 'rgba(13,11,15,0.9)', border: '1px solid #2a2530', borderRadius: 8,
                  padding: '8px 12px', display: 'flex', alignItems: 'center', gap: 8,
                }}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={sevColor} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/>
                  </svg>
                  <span style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.7)', fontWeight: 600 }}>Report Location</span>
                </div>
                <div style={{ flex: 1, minHeight: 0 }}>
                  <ReportPinMap
                    lat={report.latitude!}
                    lng={report.longitude!}
                    severity={report.severity}
                    label={report.address || report.city || 'Report location'}
                  />
                </div>
              </>
            ) : (
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, color: 'rgba(255,255,255,0.25)' }}>
                <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/>
                </svg>
                <span style={{ fontSize: '0.82rem' }}>No location data</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ──────────── Report Card ──────────── */
function ReportCard({ report, onClick }: { report: Report; onClick: () => void }) {
  const sevColor = SEVERITY_COLOR[report.severity] || '#888';
  const statColor = STATUS_COLOR[report.status] || '#888';
  const date = istFmtDate(report.created_at);
  const [hovered, setHovered] = useState(false);

  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background: hovered ? '#131118' : '#0D0B0F',
        border: `1px solid ${hovered ? '#3a3545' : '#1e1a24'}`,
        borderRadius: 12,
        overflow: 'hidden',
        cursor: 'pointer',
        transition: 'background 0.18s, border-color 0.18s, transform 0.18s, box-shadow 0.18s',
        transform: hovered ? 'translateY(-2px)' : 'none',
        boxShadow: hovered ? '0 12px 40px rgba(0,0,0,0.5)' : 'none',
        display: 'flex', flexDirection: 'column',
      }}
    >
      {/* Thumbnail */}
      <div style={{ position: 'relative', width: '100%', paddingBottom: '56.25%', background: '#0a0810', flexShrink: 0 }}>
        <div style={{ position: 'absolute', inset: 0 }}>
          {report.image_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={report.image_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', transition: 'opacity 0.2s', opacity: hovered ? 1 : 0.85 }} />
          ) : (
            <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255,255,255,0.12)' }}>
              <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" />
              </svg>
            </div>
          )}
          {/* Severity dot */}
          <div style={{
            position: 'absolute', top: 8, right: 8,
            width: 10, height: 10, borderRadius: '50%',
            background: sevColor, boxShadow: `0 0 6px ${sevColor}`,
          }} />
          {/* Status badge */}
          <div style={{
            position: 'absolute', top: 8, left: 8,
            padding: '2px 8px', borderRadius: 12,
            fontSize: '0.6rem', fontWeight: 700, textTransform: 'capitalize',
            background: `${statColor}20`, color: statColor, border: `1px solid ${statColor}35`,
          }}>
            {report.status.replace(/_/g, ' ')}
          </div>
          {hovered && (
            <div style={{
              position: 'absolute', inset: 0, background: 'rgba(201,169,110,0.06)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <div style={{
                background: 'rgba(13,11,15,0.85)', border: '1px solid rgba(201,169,110,0.3)',
                borderRadius: 8, padding: '6px 14px',
                fontSize: '0.72rem', fontWeight: 600, color: '#C9A96E',
                display: 'flex', alignItems: 'center', gap: 6,
              }}>
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>
                </svg>
                View Details
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Body */}
      <div style={{ padding: '14px 16px', flex: 1, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <span style={{
            padding: '2px 9px', borderRadius: 20, fontSize: '0.62rem', fontWeight: 700, textTransform: 'capitalize',
            background: `${sevColor}18`, color: sevColor, border: `1px solid ${sevColor}35`,
          }}>{report.severity}</span>
        </div>
        <div style={{ fontSize: '0.8rem', fontWeight: 500, color: 'rgba(255,255,255,0.75)', lineHeight: 1.4, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 1, WebkitBoxOrient: 'vertical' }}>
          {report.address || report.city || 'Unknown location'}
        </div>
        {report.description && (
          <div style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.38)', lineHeight: 1.4, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
            {report.description}
          </div>
        )}
        <div style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8, borderTop: '1px solid #1e1a24' }}>
          <span style={{ fontSize: '0.66rem', color: 'rgba(255,255,255,0.28)', fontFamily: 'monospace' }}>{date}</span>
          {report.estimated_waste_kg != null && (
            <span style={{ fontSize: '0.66rem', color: 'rgba(255,255,255,0.28)' }}>~{report.estimated_waste_kg} kg</span>
          )}
        </div>
      </div>
    </div>
  );
}

/* ──────────── Status filter tab ──────────── */
const FILTER_TABS = [
  { label: 'All',       value: '' },
  { label: 'Pending',   value: 'pending' },
  { label: 'Approved',  value: 'approved' },
  { label: 'Resolved',  value: 'resolved' },
  { label: 'Rejected',  value: 'rejected' },
];

const LIMIT = 20;

/* ──────────── Page ──────────── */
export default function UserReportsPage() {
  const [reports, setReports]   = useState<Report[]>([]);
  const [count, setCount]       = useState(0);
  const [offset, setOffset]     = useState(0);
  const [filterStatus, setFilterStatus] = useState('');
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState('');
  const [selected, setSelected] = useState<Report | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const qs = new URLSearchParams({ limit: String(LIMIT), offset: String(offset) });
      if (filterStatus) qs.set('status', filterStatus);
      const res = await fetch(`/api/reports/reporter/user-reports?${qs}`, { credentials: 'include' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || `Error ${res.status}`);
      setReports(data.reports || []);
      setCount(data.count ?? 0);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load reports');
    } finally {
      setLoading(false);
    }
  }, [offset, filterStatus]);

  useEffect(() => { void load(); }, [load]);

  // Reset to page 1 when filter changes
  useEffect(() => { setOffset(0); }, [filterStatus]);

  function openDetail(report: Report) {
    setSelected(report);
  }

  function handleStatusChange(id: string, newStatus: string) {
    setReports(rs => rs.map(r => r.id === id ? { ...r, status: newStatus } : r));
  }

  function handleDeleted(id: string) {
    setReports(rs => rs.filter(r => r.id !== id));
    setCount(c => c - 1);
  }

  const pending  = reports.filter(r => r.status === 'pending').length;
  const resolved = reports.filter(r => r.status === 'resolved').length;
  const approved = reports.filter(r => r.status === 'approved').length;

  return (
    <div style={{ width: '100%', padding: 'clamp(24px, 3vw, 40px)', paddingBottom: 60, boxSizing: 'border-box' }}>
      {/* Header */}
      <div style={{ marginBottom: 28, paddingBottom: 24, borderBottom: '1px solid #1e1a24', display: 'flex', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap', justifyContent: 'space-between' }}>
        <div>
          <h1 style={{ fontSize: 'clamp(1.5rem, 2.5vw, 2rem)', fontWeight: 700, color: 'rgba(255,255,255,0.9)', letterSpacing: '-0.02em', margin: '0 0 6px' }}>
            User Reports
          </h1>
          <p style={{ fontSize: '0.88rem', color: 'rgba(255,255,255,0.38)', margin: 0 }}>
            All waste reports submitted by community users. Review, manage status, and dispatch cleanup tasks.
          </p>
        </div>

        {!loading && count > 0 && (
          <div style={{ display: 'flex', gap: 12 }}>
            {[
              { label: 'Total',    value: count,    color: '#C9A96E' },
              { label: 'Pending',  value: pending,  color: '#a78bfa' },
              { label: 'Approved', value: approved, color: '#C9A96E' },
              { label: 'Resolved', value: resolved, color: '#4ade80' },
            ].map(({ label, value, color }) => (
              <div key={label} style={{
                background: 'rgba(255,255,255,0.03)', border: '1px solid #1e1a24', borderRadius: 10,
                padding: '10px 14px', textAlign: 'center', minWidth: 60,
              }}>
                <div style={{ fontSize: '1.3rem', fontWeight: 700, color, lineHeight: 1 }}>{value}</div>
                <div style={{ fontSize: '0.62rem', color: 'rgba(255,255,255,0.3)', marginTop: 4, textTransform: 'uppercase', letterSpacing: '0.08em' }}>{label}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Filter tabs */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 24, flexWrap: 'wrap' }}>
        {FILTER_TABS.map(tab => (
          <button
            key={tab.value}
            onClick={() => setFilterStatus(tab.value)}
            style={{
              padding: '6px 16px',
              borderRadius: 20,
              background: filterStatus === tab.value ? 'rgba(201,169,110,0.15)' : 'transparent',
              border: `1px solid ${filterStatus === tab.value ? 'rgba(201,169,110,0.4)' : '#2a2530'}`,
              color: filterStatus === tab.value ? '#C9A96E' : 'rgba(255,255,255,0.4)',
              fontSize: '0.75rem', fontWeight: 600,
              cursor: 'pointer',
              transition: 'all 0.15s',
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Loading */}
      {loading && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'rgba(255,255,255,0.35)', fontSize: '0.85rem', padding: '40px 0' }}>
          <style>{`@keyframes urPageSpin { to { transform: rotate(360deg); } }`}</style>
          <div style={{ width: 16, height: 16, border: '2px solid rgba(201,169,110,0.15)', borderTopColor: '#C9A96E', borderRadius: '50%', animation: 'urPageSpin 0.7s linear infinite' }} />
          Loading reports…
        </div>
      )}

      {/* Error */}
      {error && (
        <div style={{ padding: '12px 16px', background: 'rgba(220,38,38,0.09)', border: '1px solid rgba(220,38,38,0.18)', borderRadius: 8, color: '#f87171', fontSize: '0.82rem', marginBottom: 16 }}>
          {error}
        </div>
      )}

      {/* Empty */}
      {!loading && !error && reports.length === 0 && (
        <div style={{ textAlign: 'center', padding: '80px 24px', color: 'rgba(255,255,255,0.25)' }}>
          <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round" style={{ margin: '0 auto 16px', display: 'block', opacity: 0.2 }}>
            <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" /><polyline points="14 2 14 8 20 8" />
          </svg>
          <p style={{ fontSize: '0.9rem', fontWeight: 600, color: 'rgba(255,255,255,0.5)', marginBottom: 4 }}>
            {filterStatus ? `No ${filterStatus} reports` : 'No user reports yet'}
          </p>
          <p style={{ fontSize: '0.8rem' }}>
            {filterStatus ? 'Try a different filter.' : 'Reports submitted by users via AI Detect will appear here.'}
          </p>
        </div>
      )}

      {/* Grid */}
      {!loading && reports.length > 0 && (
        <>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(min(260px, 100%), 1fr))',
            gap: 20,
          }}>
            {reports.map(r => (
              <ReportCard key={r.id} report={r} onClick={() => openDetail(r)} />
            ))}
          </div>

          {/* Pagination */}
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            marginTop: 32, paddingTop: 20, borderTop: '1px solid #1e1a24',
            flexWrap: 'wrap', gap: 12,
          }}>
            <span style={{ fontFamily: 'monospace', fontSize: '0.75rem', color: 'rgba(255,255,255,0.3)' }}>
              {offset + 1}–{offset + reports.length} of {count} reports
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                disabled={offset === 0}
                onClick={() => setOffset(Math.max(0, offset - LIMIT))}
                style={{
                  padding: '7px 16px', background: 'transparent',
                  border: '1px solid #2a2530', borderRadius: 8,
                  color: offset === 0 ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.55)',
                  fontSize: '0.78rem', fontWeight: 600,
                  cursor: offset === 0 ? 'not-allowed' : 'pointer',
                }}
              >← Previous</button>
              <button
                disabled={offset + reports.length >= count}
                onClick={() => setOffset(offset + LIMIT)}
                style={{
                  padding: '7px 16px', background: 'transparent',
                  border: '1px solid #2a2530', borderRadius: 8,
                  color: offset + reports.length >= count ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.55)',
                  fontSize: '0.78rem', fontWeight: 600,
                  cursor: offset + reports.length >= count ? 'not-allowed' : 'pointer',
                }}
              >Next →</button>
            </div>
          </div>
        </>
      )}

      {/* Detail modal */}
      {selected && (
        <ReportDetailModal
          report={selected}
          onClose={() => setSelected(null)}
          onStatusChange={handleStatusChange}
          onDeleted={handleDeleted}
        />
      )}
    </div>
  );
}
