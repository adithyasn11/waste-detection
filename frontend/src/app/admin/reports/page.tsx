'use client';

import { useEffect, useState, useCallback, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  getReports, approveReport, rejectReport, flagReport,
  deleteReport, deleteReporterReport,
  type AdminReport, type ReporterProfile,
} from '@/lib/admin-api';
import styles from '../admin.module.css';

const LIMIT = 20;

/* ── Tiny helpers ─────────────────────────────────────────────────── */

function timeAgo(d: string) {
  const ms = Date.now() - new Date(d).getTime();
  const m = Math.floor(ms / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

const SEV: Record<string, string> = { critical: '#ef4444', high: '#f97316', medium: '#f59e0b', low: '#22c55e' };
const STA: Record<string, string> = { approved: '#22c55e', pending: '#f59e0b', rejected: '#ef4444', flagged: '#a855f7', auto_approved: '#06b6d4' };
const TIER: Record<string, string> = { bronze: '#cd7f32', silver: '#94a3b8', gold: '#f59e0b', platinum: '#6366f1' };

function Pill({ label, color }: { label: string; color: string }) {
  return (
    <span style={{
      padding: '2px 9px', borderRadius: 4, fontSize: '0.69rem', fontWeight: 700,
      textTransform: 'capitalize', background: `${color}16`, color, border: `1px solid ${color}30`,
    }}>{label.replace(/_/g, ' ')}</span>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  if (!value && value !== 0) return null;
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', padding: '7px 0', borderBottom: '1px solid var(--col-border)', gap: 12 }}>
      <span style={{ fontSize: '0.75rem', color: 'var(--col-text-muted)', flexShrink: 0, minWidth: 110 }}>{label}</span>
      <span style={{ fontSize: '0.8rem', color: 'var(--col-text)', textAlign: 'right' }}>{value}</span>
    </div>
  );
}

/* ── Profile slide-in panel ─────────────────────────────────────── */

function ProfilePanel({ profile, onClose }: { profile: ReporterProfile; onClose: () => void }) {
  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 1100, display: 'flex',
    }} onClick={onClose}>
      {/* Dim */}
      <div style={{ flex: 1, background: 'rgba(0,0,0,0.5)' }} />
      {/* Panel */}
      <div
        style={{
          width: 340, background: 'var(--col-bg)', borderLeft: '1px solid var(--col-border)',
          display: 'flex', flexDirection: 'column', overflowY: 'auto',
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--col-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--col-text)' }}>Submitter Profile</span>
          <button className={styles.btnIcon} onClick={onClose}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M18 6L6 18M6 6l12 12" /></svg>
          </button>
        </div>

        {/* Avatar + name */}
        <div style={{ padding: '24px 20px 16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, borderBottom: '1px solid var(--col-border)' }}>
          {profile.avatar_url ? (
            <img src={profile.avatar_url} alt="" style={{ width: 72, height: 72, borderRadius: '50%', objectFit: 'cover', border: '2px solid var(--col-border)' }} />
          ) : (
            <div style={{
              width: 72, height: 72, borderRadius: '50%', background: 'var(--col-card)',
              border: '2px solid var(--col-border)', display: 'flex', alignItems: 'center',
              justifyContent: 'center', fontSize: '1.6rem', color: 'var(--col-text-muted)',
            }}>
              {profile.full_name?.[0]?.toUpperCase() || '?'}
            </div>
          )}
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--col-text)' }}>{profile.full_name}</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--col-text-muted)', marginTop: 2 }}>{profile.email}</div>
            <div style={{ marginTop: 8, display: 'flex', gap: 6, justifyContent: 'center', flexWrap: 'wrap' }}>
              <Pill label={profile.role} color={profile.role === 'reporter' ? '#06b6d4' : profile.role === 'admin' ? '#c8a96e' : '#94a3b8'} />
              {profile.reporter_verified && <Pill label="Verified" color="#22c55e" />}
              {profile.trust_tier && <Pill label={profile.trust_tier} color={TIER[profile.trust_tier] || '#94a3b8'} />}
            </div>
          </div>
        </div>

        {/* Details */}
        <div style={{ padding: '8px 20px 20px' }}>
          {profile.bio && (
            <div style={{ padding: '10px 0', borderBottom: '1px solid var(--col-border)', marginBottom: 4 }}>
              <div style={{ fontSize: '0.7rem', color: 'var(--col-text-muted)', marginBottom: 4 }}>Bio</div>
              <div style={{ fontSize: '0.8rem', color: 'var(--col-text)', lineHeight: 1.5 }}>{profile.bio}</div>
            </div>
          )}
          <Row label="Organisation" value={profile.organisation} />
          <Row label="Location" value={profile.location} />
          <Row label="Phone" value={profile.phone} />
          <Row label="Trust Points" value={profile.trust_points != null ? profile.trust_points : undefined} />
          <Row label="Member Since" value={profile.member_since ? new Date(profile.member_since).toLocaleDateString() : undefined} />
          <Row label="User ID" value={<span style={{ fontFamily: 'monospace', fontSize: '0.65rem', opacity: 0.6 }}>{profile.id}</span>} />
        </div>
      </div>
    </div>
  );
}

/* ── Mini modal (reject / flag / delete) ────────────────────────── */

function ActionModal({
  title, description, placeholder, danger = true,
  submitLabel, reason, setReason, onClose, onSubmit, loading,
}: {
  title: string; description?: string; placeholder: string; danger?: boolean;
  submitLabel: string; reason: string; setReason: (v: string) => void;
  onClose: () => void; onSubmit: () => void; loading: boolean;
}) {
  return (
    <div className={styles.modalOverlay} onClick={onClose}
      style={{ alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 1050 }}>
      <div className={styles.modal} onClick={e => e.stopPropagation()} style={{ maxWidth: 460, width: '100%' }}>
        <div className={styles.modalHeader}>
          <h3 className={styles.modalTitle}>{title}</h3>
          <button className={styles.btnIcon} onClick={onClose}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M18 6L6 18M6 6l12 12" /></svg>
          </button>
        </div>
        <div className={styles.modalBody}>
          {description && (
            <p style={{ fontSize: '0.8rem', color: 'var(--col-text-muted)', marginBottom: 12 }}>{description}</p>
          )}
          <div className={styles.formGroup}>
            <label className={styles.formLabel}>
              Reason <span style={{ color: '#ef4444' }}>*</span>
            </label>
            <textarea className={styles.textarea} placeholder={placeholder}
              value={reason} onChange={e => setReason(e.target.value)} autoFocus rows={4} />
          </div>
        </div>
        <div className={styles.modalFooter}>
          <button className={`${styles.btn} ${styles.btnGhost}`} onClick={onClose}>Cancel</button>
          <button
            className={`${styles.btn} ${danger ? styles.btnDanger : styles.btnWarning}`}
            disabled={!reason.trim() || loading}
            onClick={onSubmit}
          >
            {loading ? 'Processing...' : submitLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ── Detail Modal ───────────────────────────────────────────────── */

interface DetailModalProps {
  report: AdminReport;
  section: 'user' | 'reporter';
  actionLoading: string | null;
  onClose: () => void;
  onApprove: (id: string) => void;
  onOpenReject: (id: string) => void;
  onOpenFlag: (id: string) => void;
  onOpenDelete: (id: string) => void;
}

function DetailModal({ report, section, actionLoading, onClose, onApprove, onOpenReject, onOpenFlag, onOpenDelete }: DetailModalProps) {
  const [profileOpen, setProfileOpen] = useState(false);
  const profile = report.reporter_profile;
  const lat = report.latitude;
  const lng = report.longitude;
  const hasCoords = lat != null && lng != null;

  return (
    <>
      <div className={styles.modalOverlay} onClick={onClose}
        style={{ alignItems: 'flex-start', justifyContent: 'center', padding: '20px 16px', overflowY: 'auto', zIndex: 1000 }}>
        <div className={styles.modal} onClick={e => e.stopPropagation()}
          style={{ maxWidth: 600, width: '100%', maxHeight: 'calc(100vh - 40px)', display: 'flex', flexDirection: 'column' }}>

          {/* Header */}
          <div className={styles.modalHeader} style={{ flexShrink: 0 }}>
            <h3 className={styles.modalTitle}>
              {section === 'reporter' && (
                <span style={{
                  fontSize: '0.58rem', padding: '2px 6px', borderRadius: 3, fontWeight: 700,
                  background: 'rgba(6,182,212,0.12)', color: '#06b6d4',
                  border: '1px solid rgba(6,182,212,0.2)', letterSpacing: '0.05em', marginRight: 8,
                }}>REPORTER</span>
              )}
              Report Details
            </h3>
            <button className={styles.btnIcon} onClick={onClose}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M18 6L6 18M6 6l12 12" /></svg>
            </button>
          </div>

          {/* Scrollable body */}
          <div className={styles.modalBody} style={{ overflowY: 'auto', flex: 1 }}>

            {/* Media — video player or image */}
            {report.media_type === 'video' && report.media_url ? (
              <div style={{ marginBottom: 16, borderRadius: 8, overflow: 'hidden', background: '#000', position: 'relative' }}>
                <video
                  src={report.media_url}
                  poster={report.thumbnail_url || undefined}
                  controls
                  preload="metadata"
                  style={{ width: '100%', maxHeight: 280, display: 'block', borderRadius: 8 }}
                />
              </div>
            ) : (report.thumbnail_url || report.media_url) ? (
              <img
                src={report.thumbnail_url || report.media_url || ''}
                alt="Report"
                style={{ width: '100%', height: 210, objectFit: 'cover', borderRadius: 8, marginBottom: 16, display: 'block' }}
              />
            ) : null}

            {/* Map iframe via OpenStreetMap */}
            {hasCoords && (
              <div style={{ marginBottom: 16 }}>
                <div style={{ fontSize: '0.72rem', color: 'var(--col-text-muted)', marginBottom: 6, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.07em' }}>Location</div>
                <iframe
                  title="Report Location"
                  src={`https://www.openstreetmap.org/export/embed.html?bbox=${lng - 0.01}%2C${lat - 0.01}%2C${lng + 0.01}%2C${lat + 0.01}&layer=mapnik&marker=${lat}%2C${lng}`}
                  style={{ width: '100%', height: 180, borderRadius: 8, border: '1px solid var(--col-border)' }}
                  loading="lazy"
                />
                <div style={{ fontSize: '0.7rem', color: 'var(--col-text-muted)', marginTop: 4 }}>
                  {report.address || `${lat.toFixed(5)}, ${lng.toFixed(5)}`}
                  {(report.city || report.state) && ` — ${[report.city, report.state, report.country].filter(Boolean).join(', ')}`}
                </div>
              </div>
            )}

            {/* Core fields grid */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 20px' }}>
              <Row label="Status" value={<Pill label={report.status} color={STA[report.status] || '#94a3b8'} />} />
              <Row label="Severity" value={<Pill label={report.severity} color={SEV[report.severity] || '#94a3b8'} />} />
              <Row label="Primary Class" value={report.primary_class?.replace(/_/g, ' ') || '—'} />
              <Row label="AI Objects" value={report.total_objects === 0
                ? <span style={{ color: 'var(--col-text-muted)', fontStyle: 'italic' }}>None detected (empty DB)</span>
                : report.total_objects} />
              <Row label="Avg Confidence" value={report.avg_confidence ? `${(report.avg_confidence * 100).toFixed(1)}%` : '—'} />
              <Row label="Est. Waste" value={
                report.estimated_waste_kg != null
                  ? `${report.estimated_waste_kg} kg`
                  : <span style={{ color: 'var(--col-text-muted)', fontStyle: 'italic', fontSize: '0.75rem' }}>Not computed</span>
              } />
              <Row label="Media Type" value={
                report.media_type === 'video'
                  ? <Pill label="Video" color="#818cf8" />
                  : <Pill label="Image" color="#38bdf8" />
              } />
              <Row label="Source" value={
                report.source_type
                  ? report.source_type.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
                  : <span style={{ color: 'var(--col-text-muted)', fontStyle: 'italic', fontSize: '0.75rem' }}>Unknown</span>
              } />
              <Row label="Submitted" value={new Date(report.created_at).toLocaleString()} />
            </div>

            {/* Detections breakdown */}
            {report.detections && report.detections.length > 0 && (
              <div style={{ marginTop: 4 }}>
                <div style={{ fontSize: '0.72rem', color: 'var(--col-text-muted)', marginBottom: 8, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                  Detected Objects ({report.detections.length})
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {report.detections.map((d, i) => (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', padding: '5px 10px', background: 'rgba(255,255,255,0.04)', borderRadius: 6 }}>
                      <span style={{ textTransform: 'capitalize' }}>{d.class_name.replace(/_/g, ' ')}</span>
                      <span style={{ color: 'var(--col-text-muted)' }}>{(d.confidence * 100).toFixed(0)}%</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Description */}
            {report.description && (
              <div style={{ marginTop: 10, marginBottom: 4 }}>
                <div style={{ fontSize: '0.72rem', color: 'var(--col-text-muted)', marginBottom: 4, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.07em' }}>Description</div>
                <div style={{ fontSize: '0.82rem', color: 'var(--col-text)', lineHeight: 1.6, padding: '8px 12px', background: 'rgba(255,255,255,0.03)', borderRadius: 6 }}>
                  {report.description}
                </div>
              </div>
            )}

            {/* Flag reason */}
            {report.flag_reason && (
              <div style={{ marginTop: 10, padding: '8px 12px', borderRadius: 6, background: 'rgba(168,85,247,0.08)', border: '1px solid rgba(168,85,247,0.2)' }}>
                <div style={{ fontSize: '0.72rem', color: '#a855f7', fontWeight: 600, marginBottom: 2 }}>Flag Reason</div>
                <div style={{ fontSize: '0.8rem', color: '#a855f7' }}>{report.flag_reason}</div>
              </div>
            )}

            {/* Submitted by */}
            <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--col-border)' }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--col-text-muted)', marginBottom: 8, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                Submitted By
              </div>
              <div
                style={{
                  display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px',
                  background: 'rgba(255,255,255,0.04)', borderRadius: 8,
                  border: '1px solid var(--col-border)', cursor: 'pointer',
                  transition: 'background 0.15s',
                }}
                onClick={() => setProfileOpen(true)}
              >
                {profile?.avatar_url ? (
                  <img src={profile.avatar_url} alt="" style={{ width: 36, height: 36, borderRadius: '50%', objectFit: 'cover' }} />
                ) : (
                  <div style={{
                    width: 36, height: 36, borderRadius: '50%', background: 'var(--col-card)',
                    border: '1px solid var(--col-border)', display: 'flex', alignItems: 'center',
                    justifyContent: 'center', fontSize: '0.9rem', color: 'var(--col-text-muted)',
                  }}>
                    {profile?.full_name?.[0]?.toUpperCase() || '?'}
                  </div>
                )}
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, fontSize: '0.85rem', color: 'var(--col-text)' }}>
                    {profile?.full_name || 'Unknown'}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--col-text-muted)' }}>{profile?.email || report.reporter_id}</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  {profile && <Pill label={profile.role} color={profile.role === 'reporter' ? '#06b6d4' : '#94a3b8'} />}
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ color: 'var(--col-text-muted)' }}>
                    <path d="M9 18l6-6-6-6" />
                  </svg>
                </div>
              </div>
              <div style={{ fontSize: '0.68rem', color: 'var(--col-text-muted)', marginTop: 5, paddingLeft: 2 }}>
                Click to view full profile
              </div>
            </div>

            {/* Reporter notice */}
            {section === 'reporter' && (
              <div style={{ marginTop: 12, padding: '10px 14px', borderRadius: 8, background: 'rgba(6,182,212,0.07)', border: '1px solid rgba(6,182,212,0.18)', fontSize: '0.77rem', color: '#06b6d4', lineHeight: 1.5 }}>
                This report is from a verified reporter and is auto-approved. You can delete it if there is a serious issue — the reporter will be notified.
              </div>
            )}
          </div>

          {/* Footer actions */}
          <div className={styles.modalFooter} style={{ flexShrink: 0, flexWrap: 'wrap', gap: 6 }}>
            {section === 'user' && report.status === 'pending' && (
              <>
                <button className={`${styles.btn} ${styles.btnSuccess}`} disabled={!!actionLoading}
                  onClick={() => { onApprove(report.id); onClose(); }}>
                  {actionLoading === report.id ? 'Approving...' : 'Approve'}
                </button>
                <button className={`${styles.btn} ${styles.btnDanger}`} disabled={!!actionLoading}
                  onClick={() => { onClose(); onOpenReject(report.id); }}>
                  Reject
                </button>
              </>
            )}
            {!report.is_flagged && report.status !== 'flagged' && (
              <button className={`${styles.btn} ${styles.btnWarning}`} disabled={!!actionLoading}
                onClick={() => { onClose(); onOpenFlag(report.id); }}>
                Flag
              </button>
            )}
            <button className={`${styles.btn} ${styles.btnDanger}`} disabled={!!actionLoading}
              onClick={() => { onClose(); onOpenDelete(report.id); }}>
              Delete
            </button>
            <button className={`${styles.btn} ${styles.btnGhost}`} onClick={onClose}>Close</button>
          </div>
        </div>
      </div>

      {/* Profile slide-in */}
      {profileOpen && profile && (
        <ProfilePanel profile={profile} onClose={() => setProfileOpen(false)} />
      )}
    </>
  );
}

/* ── Shared report table ─────────────────────────────────────────── */

function ReportTable({
  reports, section, actionLoading, onSelect, onApprove, onReject, onFlag, onDelete,
}: {
  reports: AdminReport[]; section: 'user' | 'reporter'; actionLoading: string | null;
  onSelect: (r: AdminReport) => void;
  onApprove: (id: string) => void; onReject: (id: string) => void;
  onFlag: (id: string) => void; onDelete: (id: string) => void;
}) {
  return (
    <table className={styles.table}>
      <thead>
        <tr>
          <th>Media</th>
          <th>Location</th>
          <th>Class</th>
          <th>Severity</th>
          <th>Status</th>
          <th>Submitted</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        {reports.map(r => (
          <tr key={r.id} style={{ cursor: 'pointer' }} onClick={() => onSelect(r)}>
            <td onClick={e => e.stopPropagation()}>
              {r.thumbnail_url || r.media_url ? (
                <div
                  className={styles.thumbnail}
                  onClick={() => onSelect(r)}
                  style={{ cursor: 'pointer', position: 'relative', overflow: 'hidden', padding: 0 }}
                >
                  <img
                    src={r.thumbnail_url || r.media_url || ''}
                    alt=""
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                  {r.media_type === 'video' && (
                    <div style={{
                      position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
                      background: 'rgba(0,0,0,0.35)',
                    }}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="white" stroke="none">
                        <polygon points="5,3 19,12 5,21" />
                      </svg>
                    </div>
                  )}
                </div>
              ) : (
                <div className={styles.thumbnail} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.65rem', color: 'var(--col-text-dim)' }}>N/A</div>
              )}
            </td>
            <td style={{ maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '0.8rem' }}>
              {r.address || (r.latitude && r.longitude ? `${r.latitude.toFixed(4)}, ${r.longitude.toFixed(4)}` : '—')}
            </td>
            <td style={{ textTransform: 'capitalize', fontSize: '0.8rem' }}>{r.primary_class?.replace(/_/g, ' ') || '—'}</td>
            <td><Pill label={r.severity} color={SEV[r.severity] || '#94a3b8'} /></td>
            <td><Pill label={r.status} color={STA[r.status] || '#94a3b8'} /></td>
            <td style={{ fontSize: '0.72rem', color: 'var(--col-text-muted)', whiteSpace: 'nowrap' }}>{timeAgo(r.created_at)}</td>
            <td onClick={e => e.stopPropagation()}>
              <div style={{ display: 'flex', gap: 3, flexWrap: 'nowrap' }}>
                {section === 'user' && r.status === 'pending' && (
                  <>
                    <button className={`${styles.btn} ${styles.btnSmall} ${styles.btnSuccess}`}
                      disabled={actionLoading === r.id} onClick={() => onApprove(r.id)}>
                      {actionLoading === r.id ? '...' : 'Approve'}
                    </button>
                    <button className={`${styles.btn} ${styles.btnSmall} ${styles.btnDanger}`}
                      disabled={actionLoading === r.id} onClick={() => onReject(r.id)}>
                      Reject
                    </button>
                  </>
                )}
                {!r.is_flagged && r.status !== 'flagged' && (
                  <button className={`${styles.btn} ${styles.btnSmall} ${styles.btnWarning}`}
                    disabled={actionLoading === r.id} onClick={() => onFlag(r.id)}>
                    Flag
                  </button>
                )}
                <button className={`${styles.btn} ${styles.btnSmall} ${styles.btnDanger}`}
                  disabled={actionLoading === r.id} onClick={() => onDelete(r.id)}>
                  Del
                </button>
                <button className={`${styles.btn} ${styles.btnSmall} ${styles.btnGhost}`}
                  onClick={() => onSelect(r)}>
                  View
                </button>
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* ── Pagination ──────────────────────────────────────────────────── */

function Pagination({ offset, count, limit, onChange }: { offset: number; count: number; limit: number; onChange: (o: number) => void }) {
  return (
    <div className={styles.pagination}>
      <span className={styles.paginationInfo}>Showing {offset + 1}–{offset + count}</span>
      <div className={styles.paginationBtns}>
        <button className={`${styles.btn} ${styles.btnSmall} ${styles.btnGhost}`}
          disabled={offset === 0} onClick={() => onChange(Math.max(0, offset - limit))}>Previous</button>
        <button className={`${styles.btn} ${styles.btnSmall} ${styles.btnGhost}`}
          disabled={count < limit} onClick={() => onChange(offset + limit)}>Next</button>
      </div>
    </div>
  );
}

/* ── User Reports Section ───────────────────────────────────────── */

function UserReportsSection() {
  const searchParams = useSearchParams();
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || '');
  const [offset, setOffset] = useState(0);
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [selected, setSelected] = useState<AdminReport | null>(null);
  const [modal, setModal] = useState<{ type: 'reject' | 'flag' | 'delete'; id: string } | null>(null);
  const [reason, setReason] = useState('');

  const STATUS_TABS = [
    { value: '', label: 'All' }, { value: 'pending', label: 'Pending' },
    { value: 'approved', label: 'Approved' }, { value: 'rejected', label: 'Rejected' },
    { value: 'flagged', label: 'Flagged' },
  ];

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await getReports({ limit: LIMIT, offset, status: statusFilter || undefined, submitted_by_role: 'user' });
      setReports(res.reports);
    } catch (e) { setError(e instanceof Error ? e.message : 'Failed to load'); }
    finally { setLoading(false); }
  }, [offset, statusFilter]);

  useEffect(() => { load(); }, [load]);

  const withAction = async (id: string, fn: () => Promise<void>) => {
    setActionLoading(id);
    try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : 'Action failed'); }
    finally { setActionLoading(null); }
  };

  const handleApprove = (id: string) => withAction(id, async () => {
    await approveReport(id);
    setReports(prev => prev.map(r => r.id === id ? { ...r, status: 'approved' } : r));
    setSelected(prev => prev?.id === id ? { ...prev, status: 'approved' } : prev);
  });

  const handleSubmit = async () => {
    if (!modal || !reason.trim()) return;
    const { type, id } = modal;
    await withAction(id, async () => {
      if (type === 'reject') {
        await rejectReport(id, reason);
        setReports(prev => prev.map(r => r.id === id ? { ...r, status: 'rejected' } : r));
      } else if (type === 'flag') {
        await flagReport(id, reason);
        setReports(prev => prev.map(r => r.id === id ? { ...r, status: 'flagged', is_flagged: true, flag_reason: reason } : r));
      } else if (type === 'delete') {
        await deleteReport(id);
        setReports(prev => prev.filter(r => r.id !== id));
      }
      setModal(null); setReason('');
    });
  };

  const openModal = (type: 'reject' | 'flag' | 'delete', id: string) => { setModal({ type, id }); setReason(''); };

  const MODAL_META: Record<string, { title: string; description?: string; placeholder: string; submitLabel: string; danger: boolean }> = {
    reject: { title: 'Reject Report', description: 'The user will be notified with this reason.', placeholder: 'Why is this report being rejected?', submitLabel: 'Reject & Notify User', danger: true },
    flag: { title: 'Flag Report', placeholder: 'Reason for flagging this report...', submitLabel: 'Flag Report', danger: false },
    delete: { title: 'Delete Report', description: 'This will permanently delete the report and cannot be undone.', placeholder: 'Reason for deletion (optional note)...', submitLabel: 'Delete Permanently', danger: true },
  };

  return (
    <div>
      <div style={{ padding: '12px 16px', borderRadius: 8, marginBottom: 14, background: 'rgba(245,158,11,0.05)', border: '1px solid rgba(245,158,11,0.18)' }}>
        <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--col-text)', marginBottom: 2 }}>User Report Review Queue</div>
        <div style={{ fontSize: '0.74rem', color: 'var(--col-text-muted)' }}>Reports from regular users — require admin approval or rejection before going live</div>
      </div>
      {error && <div className={styles.error}>{error}</div>}
      <div className={styles.filterTabs} style={{ marginBottom: 12 }}>
        {STATUS_TABS.map(t => (
          <button key={t.value} className={`${styles.filterTab} ${statusFilter === t.value ? styles.filterTabActive : ''}`}
            onClick={() => { setStatusFilter(t.value); setOffset(0); }}>
            {t.label}
          </button>
        ))}
      </div>
      {loading ? (
        <div className={styles.loading}><div className={styles.spinner} /><span>Loading...</span></div>
      ) : reports.length === 0 ? (
        <div className={styles.empty}>
          <div className={styles.emptyTitle}>No user reports found</div>
          <div className={styles.emptyText}>{statusFilter === 'pending' ? 'All caught up — no reports awaiting review.' : 'Nothing to show for this filter.'}</div>
        </div>
      ) : (
        <div className={styles.tableWrap}>
          <ReportTable reports={reports} section="user" actionLoading={actionLoading} onSelect={setSelected}
            onApprove={id => handleApprove(id)} onReject={id => openModal('reject', id)}
            onFlag={id => openModal('flag', id)} onDelete={id => openModal('delete', id)} />
          <Pagination offset={offset} count={reports.length} limit={LIMIT} onChange={setOffset} />
        </div>
      )}
      {selected && (
        <DetailModal report={selected} section="user" actionLoading={actionLoading}
          onClose={() => setSelected(null)} onApprove={id => handleApprove(id)}
          onOpenReject={id => openModal('reject', id)} onOpenFlag={id => openModal('flag', id)} onOpenDelete={id => openModal('delete', id)} />
      )}
      {modal && (
        <ActionModal {...MODAL_META[modal.type]} reason={reason} setReason={setReason}
          onClose={() => setModal(null)} onSubmit={handleSubmit} loading={!!actionLoading} />
      )}
    </div>
  );
}

/* ── Reporter Reports Section ───────────────────────────────────── */

function ReporterReportsSection() {
  const [offset, setOffset] = useState(0);
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [selected, setSelected] = useState<AdminReport | null>(null);
  const [modal, setModal] = useState<{ type: 'flag' | 'delete'; id: string } | null>(null);
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await getReports({ limit: LIMIT, offset, submitted_by_role: 'reporter' });
      setReports(res.reports);
    } catch (e) { setError(e instanceof Error ? e.message : 'Failed to load'); }
    finally { setLoading(false); }
  }, [offset]);

  useEffect(() => { load(); }, [load]);

  const withAction = async (id: string, fn: () => Promise<void>) => {
    setActionLoading(id);
    try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : 'Action failed'); }
    finally { setActionLoading(null); }
  };

  const handleSubmit = async () => {
    if (!modal || !reason.trim()) return;
    const { type, id } = modal;
    await withAction(id, async () => {
      if (type === 'flag') {
        await flagReport(id, reason);
        setReports(prev => prev.map(r => r.id === id ? { ...r, status: 'flagged', is_flagged: true, flag_reason: reason } : r));
      } else {
        await deleteReporterReport(id, reason);
        setReports(prev => prev.filter(r => r.id !== id));
      }
      setModal(null); setReason('');
    });
  };

  const openModal = (type: 'flag' | 'delete', id: string) => { setModal({ type, id }); setReason(''); };

  const MODAL_META: Record<string, { title: string; description?: string; placeholder: string; submitLabel: string; danger: boolean }> = {
    flag: { title: 'Flag Report', placeholder: 'Reason for flagging this reporter report...', submitLabel: 'Flag Report', danger: false },
    delete: { title: 'Delete Reporter Report', description: 'This will permanently delete the report and notify the reporter.', placeholder: 'Explain why this report is being removed...', submitLabel: 'Delete & Notify Reporter', danger: true },
  };

  return (
    <div>
      <div style={{ padding: '12px 16px', borderRadius: 8, marginBottom: 14, background: 'rgba(6,182,212,0.05)', border: '1px solid rgba(6,182,212,0.18)' }}>
        <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--col-text)', marginBottom: 2 }}>Reporter Submissions</div>
        <div style={{ fontSize: '0.74rem', color: 'var(--col-text-muted)' }}>Reports from verified reporters — auto-approved. Admin can flag or delete with a reason; the reporter is notified on deletion.</div>
      </div>
      {error && <div className={styles.error}>{error}</div>}
      {loading ? (
        <div className={styles.loading}><div className={styles.spinner} /><span>Loading...</span></div>
      ) : reports.length === 0 ? (
        <div className={styles.empty}>
          <div className={styles.emptyTitle}>No reporter submissions yet</div>
          <div className={styles.emptyText}>Reporter-submitted reports will appear here.</div>
        </div>
      ) : (
        <div className={styles.tableWrap}>
          <ReportTable reports={reports} section="reporter" actionLoading={actionLoading} onSelect={setSelected}
            onApprove={async () => {}} onReject={() => {}}
            onFlag={id => openModal('flag', id)} onDelete={id => openModal('delete', id)} />
          <Pagination offset={offset} count={reports.length} limit={LIMIT} onChange={setOffset} />
        </div>
      )}
      {selected && (
        <DetailModal report={selected} section="reporter" actionLoading={actionLoading}
          onClose={() => setSelected(null)} onApprove={async () => {}} onOpenReject={() => {}}
          onOpenFlag={id => openModal('flag', id)} onOpenDelete={id => openModal('delete', id)} />
      )}
      {modal && (
        <ActionModal {...MODAL_META[modal.type]} reason={reason} setReason={setReason}
          onClose={() => setModal(null)} onSubmit={handleSubmit} loading={!!actionLoading} />
      )}
    </div>
  );
}

/* ── Main Page ──────────────────────────────────────────────────── */

export default function AdminReportsPage() {
  return (
    <Suspense fallback={<div className={styles.loading}><div className={styles.spinner} /><span>Loading...</span></div>}>
      <AdminReportsContent />
    </Suspense>
  );
}

function AdminReportsContent() {
  const [activeTab, setActiveTab] = useState<'user' | 'reporter'>('user');
  const TABS = [
    { value: 'user' as const, label: 'User Reports', hint: 'Require approval', accent: '#f59e0b' },
    { value: 'reporter' as const, label: 'Reporter Reports', hint: 'Auto-approved', accent: '#06b6d4' },
  ];
  return (
    <div>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Report Management</h1>
        <p className={styles.pageSubtitle}>User reports require review &middot; Reporter submissions are auto-approved</p>
      </div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
        {TABS.map(tab => {
          const active = activeTab === tab.value;
          return (
            <button key={tab.value} onClick={() => setActiveTab(tab.value)} style={{
              padding: '9px 18px', borderRadius: 7, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8,
              fontWeight: active ? 700 : 500, fontSize: '0.84rem',
              background: active ? `${tab.accent}12` : 'var(--col-card)',
              color: active ? tab.accent : 'var(--col-text-muted)',
              border: `1px solid ${active ? `${tab.accent}38` : 'var(--col-border)'}`, transition: 'all 0.15s',
            }}>
              <span>{tab.label}</span>
              <span style={{ fontSize: '0.63rem', opacity: 0.7, padding: '1px 5px', borderRadius: 3, background: active ? `${tab.accent}18` : 'transparent' }}>{tab.hint}</span>
            </button>
          );
        })}
      </div>
      {activeTab === 'user' ? <UserReportsSection /> : <ReporterReportsSection />}
    </div>
  );
}
