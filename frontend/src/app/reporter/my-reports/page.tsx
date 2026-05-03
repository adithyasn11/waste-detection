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
  severity: string;
  description: string | null;
  status: string;
  estimated_waste_kg: number | null;
  detection_rating: number | null;
  created_at: string;
  latitude: number | null;
  longitude: number | null;
}

const SEVERITY_COLOR: Record<string, string> = {
  low: '#4ade80',
  medium: '#fbbf24',
  high: '#fb923c',
  critical: '#f87171',
};

const STATUS_COLOR: Record<string, string> = {
  pending: '#a78bfa',
  accepted: '#60a5fa',
  in_progress: '#fbbf24',
  resolved: '#4ade80',
  rejected: '#f87171',
};

// Dynamic Leaflet map — must be SSR-disabled
const ReportPinMap = dynamic(() => import('./ReportPinMap'), { ssr: false, loading: () => (
  <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.3)', borderRadius: 10 }}>
    <span style={{ color: 'rgba(255,255,255,0.4)', fontSize: '0.8rem' }}>Loading map…</span>
  </div>
) });

/* ──────────── Detail Modal ──────────── */
function ReportDetailModal({ report, onClose }: { report: Report; onClose: () => void }) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const [mediaMode, setMediaMode] = useState<'thumb' | 'full'>('thumb');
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

  // Check if a cleanup task already exists for this report
  useEffect(() => {
    fetch(`/api/cleanup/by-report/${report.id}`, { credentials: 'include' })
      .then(r => r.json())
      .then(d => setCleanupTask(d.task ?? null))
      .catch(() => setCleanupTask(null));
  }, [report.id]);

  async function handleCreateCleanupTask() {
    setCreatingTask(true);
    setTaskError('');
    try {
      const csrf = await getCsrfToken();
      const severityToPriority: Record<string, string> = {
        low: 'low', medium: 'medium', high: 'high', critical: 'critical',
      };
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

  const isVideo = report.media_type === 'video' || !!report.video_url;
  const thumbUrl = report.image_url;
  const playUrl = isVideo ? report.video_url : report.image_url;
  const sevColor = SEVERITY_COLOR[report.severity] || '#888';
  const statColor = STATUS_COLOR[report.status] || '#888';
  const date = istFmtDate(report.created_at);
  const hasCoords = report.latitude != null && report.longitude != null;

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
        width: '100%', maxWidth: 1060,
        maxHeight: '92vh',
        background: '#0D0B0F',
        border: '1px solid #2a2530',
        borderRadius: 14,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        boxShadow: '0 40px 120px rgba(0,0,0,0.9)',
      }}>
        {/* Modal Header */}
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

        {/* Modal Body — two columns */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))',
          flex: 1,
          overflow: 'hidden',
          minHeight: 0,
        }}>
          {/* Left — Media + Details */}
          <div style={{ overflowY: 'auto', padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: 18, borderRight: '1px solid #1e1a24' }}>
            {/* Media — always rendered, placeholder when no image */}
            <div style={{ borderRadius: 10, overflow: 'hidden', background: '#0a0810', border: '1px solid #2a2530', height: 260, flexShrink: 0, position: 'relative' }}>
              {isVideo && playUrl ? (
                <video src={playUrl} controls style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', background: '#000' }} />
              ) : playUrl ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={mediaMode === 'full' ? playUrl : (thumbUrl || playUrl)}
                    alt="Report"
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', cursor: 'pointer' }}
                    onClick={() => setMediaMode(m => m === 'full' ? 'thumb' : 'full')}
                  />
                  <div style={{
                    position: 'absolute', bottom: 8, right: 8,
                    background: 'rgba(0,0,0,0.65)', borderRadius: 6, padding: '3px 10px',
                    fontSize: '0.62rem', color: 'rgba(255,255,255,0.65)', cursor: 'pointer',
                    backdropFilter: 'blur(4px)',
                  }} onClick={() => setMediaMode(m => m === 'full' ? 'thumb' : 'full')}>
                    {mediaMode === 'full' ? 'Thumbnail' : 'Full image'}
                  </div>
                </>
              ) : (
                <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, color: 'rgba(255,255,255,0.15)' }}>
                  <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1} strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>
                  </svg>
                  <span style={{ fontSize: '0.72rem', letterSpacing: '0.1em', textTransform: 'uppercase' }}>No photo</span>
                </div>
              )}
              {/* Severity stripe */}
              <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 3, background: sevColor, opacity: 0.5 }} />
            </div>

            {/* Stats row */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10 }}>
              {[
                { label: 'Est. Waste', value: report.estimated_waste_kg != null ? `${report.estimated_waste_kg} kg` : '—' },
                { label: 'AI Rating', value: report.detection_rating != null ? `${report.detection_rating}/5` : '—' },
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

            {/* Detection rating stars */}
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

            {/* Location coords */}
            {hasCoords && (
              <div style={{ padding: '10px 14px', background: 'rgba(255,255,255,0.03)', border: '1px solid #1e1a24', borderRadius: 8 }}>
                <div style={{ fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'rgba(255,255,255,0.3)', marginBottom: 4 }}>GPS Coordinates</div>
                <div style={{ fontSize: '0.78rem', fontFamily: 'monospace', color: 'rgba(255,255,255,0.55)' }}>
                  {report.latitude!.toFixed(6)}, {report.longitude!.toFixed(6)}
                </div>
              </div>
            )}

            {/* ── Cleanup task section ── */}
            {report.status !== 'rejected' && (
              <div style={{ borderTop: '1px solid #1e1a24', paddingTop: 16 }}>
                <div style={{ fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'rgba(255,255,255,0.3)', marginBottom: 10 }}>Cleanup Task</div>

                {/* Loading state */}
                {cleanupTask === undefined && (
                  <div style={{ fontSize: '0.78rem', color: 'rgba(255,255,255,0.3)' }}>Checking…</div>
                )}

                {/* Already resolved */}
                {report.status === 'resolved' && cleanupTask === null && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', background: 'rgba(74,222,128,0.07)', border: '1px solid rgba(74,222,128,0.2)', borderRadius: 8 }}>
                    <span style={{ color: '#4ade80', fontSize: '1rem' }}>✓</span>
                    <span style={{ fontSize: '0.8rem', color: '#4ade80', fontWeight: 600 }}>Report resolved</span>
                  </div>
                )}

                {/* Cleanup task exists */}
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

                {/* No cleanup task yet — show create button */}
                {cleanupTask === null && report.status !== 'resolved' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <p style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.38)', margin: 0, lineHeight: 1.5 }}>
                      Create a cleanup task so volunteers can clean this site and submit proof. Once you verify the proof, this report will be marked as resolved.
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
                        fontSize: '0.8rem',
                        fontWeight: 700,
                        cursor: creatingTask ? 'not-allowed' : 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        transition: 'background 0.15s',
                        opacity: creatingTask ? 0.6 : 1,
                      }}
                    >
                      {creatingTask ? (
                        <>
                          <style>{`@keyframes mrSpin { to { transform: rotate(360deg); } }`}</style>
                          <div style={{ width: 12, height: 12, border: '2px solid rgba(201,169,110,0.2)', borderTopColor: '#C9A96E', borderRadius: '50%', animation: 'mrSpin 0.7s linear infinite' }} />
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
  const isVideo = report.media_type === 'video' || !!report.video_url;
  const thumbUrl = report.image_url;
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
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Thumbnail */}
      <div style={{ position: 'relative', width: '100%', paddingBottom: '56.25%', background: '#0a0810', flexShrink: 0 }}>
        <div style={{ position: 'absolute', inset: 0 }}>
          {thumbUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={thumbUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', transition: 'opacity 0.2s', opacity: hovered ? 1 : 0.85 }} />
          ) : (
            <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255,255,255,0.12)' }}>
              <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" />
              </svg>
            </div>
          )}

          {/* Video badge */}
          {isVideo && (
            <div style={{
              position: 'absolute', top: 8, left: 8,
              background: 'rgba(0,0,0,0.75)', borderRadius: 6,
              padding: '3px 8px', fontSize: '0.6rem', fontWeight: 700, color: '#fff',
              letterSpacing: '0.08em', textTransform: 'uppercase',
              display: 'flex', alignItems: 'center', gap: 4,
            }}>
              <svg width="9" height="9" viewBox="0 0 24 24" fill="currentColor"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" fill="currentColor"/></svg>
              Video
            </div>
          )}

          {/* Severity dot */}
          <div style={{
            position: 'absolute', top: 8, right: 8,
            width: 10, height: 10, borderRadius: '50%',
            background: sevColor, boxShadow: `0 0 6px ${sevColor}`,
          }} />

          {/* Hover overlay */}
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

      {/* Card body */}
      <div style={{ padding: '14px 16px', flex: 1, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {/* Badges */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <span style={{
            padding: '2px 9px', borderRadius: 20, fontSize: '0.62rem', fontWeight: 700, textTransform: 'capitalize',
            background: `${sevColor}18`, color: sevColor, border: `1px solid ${sevColor}35`,
          }}>{report.severity}</span>
          <span style={{
            padding: '2px 9px', borderRadius: 20, fontSize: '0.62rem', fontWeight: 600, textTransform: 'capitalize',
            background: `${statColor}12`, color: statColor, border: `1px solid ${statColor}28`,
          }}>{report.status.replace(/_/g, ' ')}</span>
        </div>

        {/* Location */}
        <div style={{ fontSize: '0.8rem', fontWeight: 500, color: 'rgba(255,255,255,0.75)', lineHeight: 1.4, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 1, WebkitBoxOrient: 'vertical' }}>
          {report.address || report.city || 'Unknown location'}
        </div>

        {/* Description */}
        {report.description && (
          <div style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.38)', lineHeight: 1.4, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
            {report.description}
          </div>
        )}

        {/* Footer */}
        <div style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8, borderTop: '1px solid #1e1a24' }}>
          <span style={{ fontSize: '0.66rem', color: 'rgba(255,255,255,0.28)', fontFamily: 'monospace' }}>{date}</span>
          {report.estimated_waste_kg != null && (
            <span style={{ fontSize: '0.66rem', color: 'rgba(255,255,255,0.28)' }}>
              ~{report.estimated_waste_kg} kg
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

/* ──────────── Page ──────────── */
export default function MyReportsPage() {
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<Report | null>(null);

  useEffect(() => {
    fetch('/api/reports/my/list?limit=50', { credentials: 'include' })
      .then(async r => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.detail || `Error ${r.status}`);
        setReports(d.reports || []);
      })
      .catch(e => setError(e instanceof Error ? e.message : 'Failed to load reports.'))
      .finally(() => setLoading(false));
  }, []);

  const closeModal = useCallback(() => setSelected(null), []);

  const totalReports = reports.length;
  const resolvedCount = reports.filter(r => r.status === 'resolved').length;
  const criticalCount = reports.filter(r => r.severity === 'critical' || r.severity === 'high').length;

  return (
    <div style={{ width: '100%', padding: 'clamp(24px, 3vw, 40px)', paddingBottom: 60, boxSizing: 'border-box' }}>
      {/* Header */}
      <div style={{ marginBottom: 32, paddingBottom: 24, borderBottom: '1px solid #1e1a24', display: 'flex', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap', justifyContent: 'space-between' }}>
        <div>
          <h1 style={{ fontSize: 'clamp(1.5rem, 2.5vw, 2rem)', fontWeight: 700, color: 'rgba(255,255,255,0.9)', letterSpacing: '-0.02em', margin: '0 0 6px' }}>
            My Reports
          </h1>
          <p style={{ fontSize: '0.88rem', color: 'rgba(255,255,255,0.38)', margin: 0 }}>
            All field reports you have submitted. Click any report to view full details and location.
          </p>
        </div>

        {/* Stats */}
        {!loading && reports.length > 0 && (
          <div style={{ display: 'flex', gap: 12 }}>
            {[
              { label: 'Total', value: totalReports, color: '#C9A96E' },
              { label: 'Resolved', value: resolvedCount, color: '#4ade80' },
              { label: 'High+', value: criticalCount, color: '#fb923c' },
            ].map(({ label, value, color }) => (
              <div key={label} style={{
                background: 'rgba(255,255,255,0.03)', border: '1px solid #1e1a24', borderRadius: 10,
                padding: '10px 18px', textAlign: 'center', minWidth: 64,
              }}>
                <div style={{ fontSize: '1.3rem', fontWeight: 700, color, lineHeight: 1 }}>{value}</div>
                <div style={{ fontSize: '0.62rem', color: 'rgba(255,255,255,0.3)', marginTop: 4, textTransform: 'uppercase', letterSpacing: '0.08em' }}>{label}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Loading */}
      {loading && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'rgba(255,255,255,0.35)', fontSize: '0.85rem', padding: '40px 0' }}>
          <style>{`@keyframes rSpin { to { transform: rotate(360deg); } }`}</style>
          <div style={{ width: 16, height: 16, border: '2px solid rgba(201,169,110,0.15)', borderTopColor: '#C9A96E', borderRadius: '50%', animation: 'rSpin 0.7s linear infinite' }} />
          Loading reports…
        </div>
      )}

      {/* Error */}
      {error && (
        <div style={{ padding: '12px 16px', background: 'rgba(220,38,38,0.09)', border: '1px solid rgba(220,38,38,0.18)', borderRadius: 8, color: '#f87171', fontSize: '0.82rem' }}>
          {error}
        </div>
      )}

      {/* Empty */}
      {!loading && !error && reports.length === 0 && (
        <div style={{ textAlign: 'center', padding: '80px 24px', color: 'rgba(255,255,255,0.25)' }}>
          <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round" style={{ margin: '0 auto 16px', display: 'block', opacity: 0.2 }}>
            <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" /><polyline points="14 2 14 8 20 8" />
          </svg>
          <p style={{ fontSize: '0.9rem', fontWeight: 600, color: 'rgba(255,255,255,0.5)', marginBottom: 4 }}>No reports yet</p>
          <p style={{ fontSize: '0.8rem' }}>Submit your first field report to see it here.</p>
        </div>
      )}

      {/* Grid */}
      {!loading && reports.length > 0 && (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(min(260px, 100%), 1fr))',
          gap: 20,
        }}>
          {reports.map(r => (
            <ReportCard key={r.id} report={r} onClick={() => setSelected(r)} />
          ))}
        </div>
      )}

      {/* Detail modal */}
      {selected && (
        <ReportDetailModal report={selected} onClose={closeModal} />
      )}
    </div>
  );
}
