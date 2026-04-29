'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import PageLoader from '@/components/PageLoader';
import { getCsrfToken } from '@/lib/auth-utils';
import { useAuth } from '@/context/AuthContext';
import ImageViewer from '@/components/ImageViewer';
import { usePageTransitionLoader } from '@/lib/usePageTransitionLoader';
import { fmtDate, timeAgo as istTimeAgo } from '@/lib/date-utils';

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
  created_at: string;
  rejected_reason: string | null;
  garbage_photo_urls: string[] | null;
  proof_photo_urls: string[] | null;
  proof_photo_url?: string | null;
  submitted_by?: string | null;
  submitted_at?: string | null;
  submitter_name?: string | null;
  confirmed_at?: string | null;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const SPIN = `
  @keyframes _uspin { to { transform: rotate(360deg); } }
  @keyframes _fadeUp { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: translateY(0); } }
  @keyframes _modalIn { from { opacity:0; transform:translateY(18px) scale(0.98); } to { opacity:1; transform:translateY(0) scale(1); } }
`;

const PRIORITY_CLR: Record<string, string> = {
  low: 'var(--col-primary)', medium: 'var(--col-primary)', high: 'var(--col-primary)', critical: 'var(--col-primary)',
};
const PRIORITY_BG: Record<string, string> = {
  low: 'rgba(201,169,110,0.1)', medium: 'rgba(201,169,110,0.1)',
  high: 'rgba(201,169,110,0.1)', critical: 'rgba(201,169,110,0.1)',
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

const timeAgo = istTimeAgo;

// ─── Task Detail Modal ────────────────────────────────────────────────────────

function TaskDetailModal({ task, onClose, onSubmitProof }: { task: CleanupTask; onClose: () => void; onSubmitProof: (t: CleanupTask) => void }) {
  const [viewerIdx, setViewerIdx] = useState<number | null>(null);
  const garbagePhotos = task.garbage_photo_urls?.filter(Boolean) ?? [];
  const proofImages: string[] = (() => {
    if (task.proof_photo_urls && task.proof_photo_urls.length > 0) return task.proof_photo_urls;
    if (task.proof_photo_url) return [task.proof_photo_url];
    return [];
  })();
  const allPhotos = [...garbagePhotos, ...proofImages];

  useEffect(() => {
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') onClose(); }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const locationLabel = task.address || task.location_name;
  const isOpen = task.status === 'open';
  const pColor = PRIORITY_CLR[task.priority] ?? 'var(--col-primary)';

  return (
    <>
      {viewerIdx !== null && (
        <ImageViewer
          images={allPhotos} index={viewerIdx} title={task.title}
          onClose={() => setViewerIdx(null)}
          onPrev={() => setViewerIdx(i => Math.max(0, (i ?? 0) - 1))}
          onNext={() => setViewerIdx(i => Math.min(allPhotos.length - 1, (i ?? 0) + 1))}
        />
      )}
      <div
        onClick={onClose}
        style={{
          position: 'fixed', inset: 0, zIndex: 900,
          background: 'rgba(0,0,0,0.88)',
          backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)',
          display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
          padding: '80px 20px 40px', overflowY: 'auto',
        }}
      >
        <div
          onClick={e => e.stopPropagation()}
          style={{
            width: '100%', maxWidth: 680,
            background: '#0E0D0F',
            border: '1px solid rgba(201,169,110,0.22)',
            borderRadius: 2, overflow: 'hidden',
            animation: '_modalIn 0.32s ease both',
            flexShrink: 0,
          }}
        >
          {/* Gold accent */}
          <div style={{ height: 2, background: 'linear-gradient(90deg, var(--col-primary), rgba(201,169,110,0.3))', opacity: 0.8 }} />

          {/* Header */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '18px 24px 0' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9, letterSpacing: '0.22em', textTransform: 'uppercase', color: 'var(--col-primary)', opacity: 0.75 }}>
              Task Details
            </div>
            <button
              onClick={onClose}
              style={{ background: 'none', border: '1px solid #1E1B21', cursor: 'pointer', color: 'rgba(240,234,226,0.5)', padding: '6px 8px', borderRadius: 1, lineHeight: 0, transition: 'border-color 0.2s, color 0.2s' }}
              onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.borderColor = 'rgba(201,169,110,0.3)'; (e.currentTarget as HTMLButtonElement).style.color = 'var(--col-primary)'; }}
              onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.borderColor = '#1E1B21'; (e.currentTarget as HTMLButtonElement).style.color = 'rgba(240,234,226,0.5)'; }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M18 6L6 18M6 6l12 12" /></svg>
            </button>
          </div>

          <div style={{ padding: '20px 24px 28px', display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Priority + time */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <span style={{
                display: 'inline-flex', alignItems: 'center', gap: 5,
                padding: '5px 12px', borderRadius: 1,
                fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 600, letterSpacing: '0.14em', textTransform: 'uppercase',
                background: 'rgba(201,169,110,0.1)', color: pColor, border: `1px solid rgba(201,169,110,0.2)`,
              }}>
                <span style={{ width: 5, height: 5, borderRadius: '50%', background: pColor, flexShrink: 0 }} />
                {task.priority} priority
              </span>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'rgba(240,234,226,0.4)', letterSpacing: '0.08em' }}>
                {timeAgo(task.created_at)}
              </span>
            </div>

            {/* Title */}
            <h2 style={{ fontFamily: 'var(--font-body)', fontSize: 'clamp(1.1rem, 2.5vw, 1.4rem)', fontWeight: 700, color: '#F0EAE2', letterSpacing: '-0.02em', margin: 0, lineHeight: 1.2 }}>
              {task.title}
            </h2>

            {/* Location */}
            {locationLabel && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontFamily: 'var(--font-body)', fontSize: 13, color: 'rgba(240,234,226,0.65)' }}>
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z" /><circle cx="12" cy="10" r="3" /></svg>
                {locationLabel}
              </div>
            )}

            {/* Map link */}
            {task.latitude != null && task.longitude != null && (
              <a
                href={`https://www.google.com/maps?q=${task.latitude},${task.longitude}`}
                target="_blank" rel="noopener noreferrer"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--col-primary)', textDecoration: 'none', letterSpacing: '0.12em', textTransform: 'uppercase' }}
              >
                View on Map
                <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><path d="M7 17L17 7M17 7H7M17 7v10" /></svg>
              </a>
            )}

            {/* Description */}
            {task.description && (
              <p style={{ fontFamily: 'var(--font-body)', fontSize: 14, color: 'rgba(240,234,226,0.65)', lineHeight: 1.75, margin: 0 }}>
                {task.description}
              </p>
            )}

            {/* Rejection notice */}
            {task.rejected_reason && (
              <div style={{ padding: '12px 16px', borderLeft: '2px solid var(--col-primary)', background: 'rgba(201,169,110,0.05)', fontFamily: 'var(--font-body)', fontSize: 13, color: 'rgba(240,234,226,0.8)', lineHeight: 1.6 }}>
                Previous proof rejected: <em>{task.rejected_reason}</em>
              </div>
            )}

            {/* Garbage site photos */}
            {garbagePhotos.length > 0 && (
              <div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 8, letterSpacing: '0.2em', textTransform: 'uppercase', color: 'var(--col-text-dim)', marginBottom: 10 }}>
                  Site Photos · {garbagePhotos.length}
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {garbagePhotos.map((url, i) => (
                    <div key={i} onClick={() => setViewerIdx(i)} style={{ cursor: 'zoom-in', overflow: 'hidden', border: '1px solid rgba(201,169,110,0.15)', borderRadius: 1, flexShrink: 0 }}>
                      <img src={url} alt={`Site ${i + 1}`}
                        onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
                        style={{ width: garbagePhotos.length === 1 ? 220 : 90, height: garbagePhotos.length === 1 ? 160 : 90, objectFit: 'cover', display: 'block', transition: 'transform 0.2s' }}
                        onMouseEnter={e => { (e.target as HTMLImageElement).style.transform = 'scale(1.05)'; }}
                        onMouseLeave={e => { (e.target as HTMLImageElement).style.transform = 'scale(1)'; }}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Proof photos (for submitted tasks) */}
            {proofImages.length > 0 && (
              <div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 8, letterSpacing: '0.2em', textTransform: 'uppercase', color: 'var(--col-text-dim)', marginBottom: 10 }}>
                  Proof Photos · {proofImages.length}
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {proofImages.map((url, i) => (
                    <div key={i} onClick={() => setViewerIdx(garbagePhotos.length + i)} style={{ cursor: 'zoom-in', overflow: 'hidden', border: '1px solid rgba(201,169,110,0.15)', borderRadius: 1, flexShrink: 0 }}>
                      <img src={url} alt={`Proof ${i + 1}`}
                        onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
                        style={{ width: proofImages.length === 1 ? 220 : 90, height: proofImages.length === 1 ? 160 : 90, objectFit: 'cover', display: 'block' }}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Submission info */}
            {task.submitter_name && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 8 }}>
                {[
                  { label: 'Submitted By', val: task.submitter_name },
                  { label: 'Submitted', val: fmtDate(task.submitted_at) },
                  ...(task.confirmed_at ? [{ label: 'Confirmed', val: fmtDate(task.confirmed_at) }] : []),
                ].map(s => (
                  <div key={s.label} style={{ padding: '12px 14px', border: '1px solid #1E1B21', borderRadius: 1 }}>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: 8, letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--col-text-dim)', marginBottom: 4 }}>{s.label}</div>
                    <div style={{ fontFamily: 'var(--font-body)', fontSize: 13, fontWeight: 500, color: 'rgba(240,234,226,0.8)' }}>{s.val}</div>
                  </div>
                ))}
              </div>
            )}

            {/* CTA */}
            {isOpen && (
              <button
                onClick={() => { onClose(); onSubmitProof(task); }}
                style={{
                  width: '100%', padding: '14px 20px', border: 'none', borderRadius: 1,
                  background: 'var(--col-primary)', color: '#09080A',
                  fontFamily: 'var(--font-body)', fontSize: 12, fontWeight: 700,
                  letterSpacing: '0.12em', textTransform: 'uppercase', cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                  transition: 'background 0.2s',
                }}
                onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.background = '#D4B87A'; }}
                onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.background = 'var(--col-primary)'; }}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
                  <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" />
                </svg>
                Submit Proof →
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

// ─── Proof Submit Modal ───────────────────────────────────────────────────────

function ProofModal({
  task, onClose, onSubmitted,
}: { task: CleanupTask; onClose: () => void; onSubmitted: () => void }) {
  const [proofFiles, setProofFiles] = useState<File[]>([]);
  const [proofPreviews, setProofPreviews] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState('');
  const [dropHover, setDropHover] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []).slice(0, 5);
    setProofFiles(files);
    const previews = files.map(f => URL.createObjectURL(f));
    setProofPreviews(prev => { prev.forEach(URL.revokeObjectURL); return previews; });
  }

  function removeFile(idx: number) {
    setProofFiles(prev => prev.filter((_, i) => i !== idx));
    setProofPreviews(prev => {
      URL.revokeObjectURL(prev[idx]);
      return prev.filter((_, i) => i !== idx);
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (proofFiles.length === 0) { setErr('Please select at least one photo'); return; }
    setSubmitting(true); setErr('');
    try {
      const csrf = getCsrfToken();
      setUploading(true);
      const fd = new FormData();
      proofFiles.forEach(f => fd.append('files', f));
      const upRes = await fetch(`/api/cleanup/${task.id}/upload-proof-images`, {
        method: 'POST', credentials: 'include',
        headers: csrf ? { 'X-CSRF-Token': csrf } : {}, body: fd,
      });
      setUploading(false);
      if (!upRes.ok) {
        const b = await upRes.json().catch(() => ({}));
        throw new Error(b.detail || 'Failed to upload images');
      }
      const upData = await upRes.json();
      const urls: string[] = upData.urls || [];
      const res = await fetch(`/api/cleanup/${task.id}/submit-proof`, {
        method: 'PUT', credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
        body: JSON.stringify({ proof_photo_urls: urls }),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new Error(b.detail || 'Failed to submit proof');
      }
      onSubmitted();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to submit');
    } finally {
      setSubmitting(false); setUploading(false);
    }
  }

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.88)',
        backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        zIndex: 1000, padding: 24,
      }}
    >
      <form
        onClick={e => e.stopPropagation()}
        onSubmit={handleSubmit}
        style={{
          background: '#0E0D0F', border: '1px solid rgba(201,169,110,0.22)',
          borderRadius: 2, width: '100%', maxWidth: 500,
          maxHeight: '90vh', overflowY: 'auto',
          animation: '_fadeUp 0.3s ease both',
        }}
      >
        {/* Gold top accent */}
        <div style={{ height: 2, background: 'var(--col-primary)', opacity: 0.7 }} />

        <div style={{ padding: '28px 28px 24px' }}>
          {/* Header */}
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 24 }}>
            <div>
              <div style={{
                fontFamily: 'var(--font-mono)', fontSize: 9, fontWeight: 500,
                letterSpacing: '0.22em', textTransform: 'uppercase', color: 'var(--col-primary)',
                opacity: 0.75, marginBottom: 6,
              }}>
                Proof Submission
              </div>
              <div style={{
                fontFamily: 'var(--font-body)', fontSize: 16, fontWeight: 600,
                color: '#F0EAE2', letterSpacing: '-0.01em',
              }}>
                Submit Cleanup Evidence
              </div>
            </div>
            <button
              type="button" onClick={onClose}
              style={{
                background: 'none', border: '1px solid #1E1B21', cursor: 'pointer',
                color: 'var(--col-text-muted)', padding: '6px 8px', borderRadius: 1,
                lineHeight: 0, transition: 'border-color 0.2s',
              }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M18 6L6 18M6 6l12 12" /></svg>
            </button>
          </div>

          {/* Task summary */}
          <div style={{
            padding: '14px 16px', background: 'rgba(201,169,110,0.04)',
            borderTop: '1px solid rgba(201,169,110,0.15)', borderRight: '1px solid rgba(201,169,110,0.15)', borderBottom: '1px solid rgba(201,169,110,0.15)', borderLeft: '2px solid var(--col-primary)',
            marginBottom: 20,
          }}>
            <div style={{
              fontFamily: 'var(--font-body)', fontSize: 15, fontWeight: 600, color: '#F0EAE2', marginBottom: 4,
            }}>{task.title}</div>
            {(task.address || task.location_name) && (
              <div style={{
                fontFamily: 'var(--font-mono)', fontSize: 9, letterSpacing: '0.1em',
                textTransform: 'uppercase', color: 'var(--col-text-dim)',
              }}>
                {task.address || task.location_name}
              </div>
            )}
          </div>

          {task.rejected_reason && (
            <div style={{
              padding: '10px 14px', background: 'rgba(201,169,110,0.06)',
              borderLeft: '2px solid var(--col-primary)',
              fontFamily: 'var(--font-body)', fontSize: 12,
              color: 'rgba(240,234,226,0.8)', marginBottom: 18, lineHeight: 1.6,
            }}>
              Previous submission rejected: <em>{task.rejected_reason}</em>
            </div>
          )}

          {err && (
            <div style={{
              padding: '10px 14px', background: 'rgba(201,169,110,0.06)',
              borderLeft: '2px solid var(--col-primary)',
              fontFamily: 'var(--font-body)', fontSize: 12,
              color: 'var(--col-primary)', marginBottom: 18,
            }}>{err}</div>
          )}

          {/* Upload zone */}
          <div style={{ marginBottom: 20 }}>
            <div style={{
              fontFamily: 'var(--font-mono)', fontSize: 8, fontWeight: 500,
              letterSpacing: '0.2em', textTransform: 'uppercase',
              color: 'var(--col-text-dim)', marginBottom: 8,
            }}>
              Proof Photos <span style={{ color: 'var(--col-primary)' }}>*</span>
            </div>
            <div
              onClick={() => fileInputRef.current?.click()}
              onMouseEnter={() => setDropHover(true)}
              onMouseLeave={() => setDropHover(false)}
              style={{
                border: `1px dashed ${dropHover ? 'rgba(201,169,110,0.6)' : 'rgba(201,169,110,0.2)'}`,
                borderRadius: 1, padding: '28px 20px', textAlign: 'center',
                cursor: 'pointer', background: dropHover ? 'rgba(201,169,110,0.04)' : 'transparent',
                transition: 'all 0.2s',
              }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--col-primary)" strokeWidth={1.5} style={{ margin: '0 auto 10px', display: 'block', opacity: 0.6 }}>
                <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" />
              </svg>
              <div style={{ fontFamily: 'var(--font-body)', fontSize: 13, color: 'var(--col-text-muted)', marginBottom: 4 }}>
                Click to select photos
              </div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 8, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--col-text-dim)' }}>
                Up to 5 photos · Show the cleaned area clearly
              </div>
            </div>
            <input ref={fileInputRef} type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={handleFileChange} />

            {proofPreviews.length > 0 && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
                {proofPreviews.map((src, i) => (
                  <div key={i} style={{ position: 'relative', width: 76, height: 76 }}>
                    <img src={src} alt={`Proof ${i + 1}`} style={{ width: 76, height: 76, objectFit: 'cover', display: 'block', border: '1px solid rgba(201,169,110,0.2)' }} />
                    <button
                      type="button" onClick={() => removeFile(i)}
                      style={{
                        position: 'absolute', top: -6, right: -6, width: 18, height: 18,
                        borderRadius: '50%', border: 'none', background: 'var(--col-primary)',
                        color: '#09080A', fontSize: '0.6rem', cursor: 'pointer',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontWeight: 700, lineHeight: 1,
                      }}
                    >×</button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Actions */}
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button" onClick={onClose} disabled={submitting}
              style={{
                padding: '12px 20px', border: '1px solid #2E2933', background: 'transparent',
                color: 'var(--col-text-muted)', fontFamily: 'var(--font-body)',
                fontSize: 11, fontWeight: 600, letterSpacing: '0.08em',
                textTransform: 'uppercase', cursor: 'pointer', borderRadius: 1,
              }}
            >
              Cancel
            </button>
            <button
              type="submit" disabled={submitting}
              style={{
                flex: 1, padding: '12px 20px', border: 'none',
                background: submitting ? 'rgba(201,169,110,0.5)' : 'var(--col-primary)',
                color: '#09080A', fontFamily: 'var(--font-body)',
                fontSize: 11, fontWeight: 700, letterSpacing: '0.1em',
                textTransform: 'uppercase', cursor: submitting ? 'not-allowed' : 'pointer',
                borderRadius: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
              }}
            >
              {submitting && (
                <div style={{ width: 11, height: 11, border: '2px solid rgba(9,8,10,0.3)', borderTopColor: '#09080A', borderRadius: '50%', animation: '_uspin 0.7s linear infinite' }} />
              )}
              {uploading ? 'Uploading…' : submitting ? 'Submitting…' : 'Submit Proof →'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

// ─── Task Card ────────────────────────────────────────────────────────────────

function TaskCard({
  task, userId, onSubmitProof, onDetails,
}: { task: CleanupTask; userId: string; onSubmitProof: (t: CleanupTask) => void; onDetails: (t: CleanupTask) => void }) {
  const [viewerIdx, setViewerIdx] = useState<number | null>(null);
  const [hovered, setHovered] = useState(false);
  const pColor = PRIORITY_CLR[task.priority] ?? 'var(--col-primary)';
  const pBg = PRIORITY_BG[task.priority] ?? 'rgba(201,169,110,0.1)';
  const hasRejection = !!task.rejected_reason;
  const locationLabel = task.address || task.location_name;
  const garbagePhotos = task.garbage_photo_urls?.filter(Boolean) ?? [];
  const firstPhoto = garbagePhotos[0];

  void userId; void pBg;

  return (
    <>
      {viewerIdx !== null && (
        <ImageViewer
          images={garbagePhotos} index={viewerIdx} title={task.title}
          onClose={() => setViewerIdx(null)}
          onPrev={() => setViewerIdx(i => Math.max(0, (i ?? 0) - 1))}
          onNext={() => setViewerIdx(i => Math.min(garbagePhotos.length - 1, (i ?? 0) + 1))}
        />
      )}
      <div
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          background: hovered ? '#141217' : 'var(--col-card)',
          borderRadius: 2,
          borderTop: `1px solid ${hovered ? 'rgba(201,169,110,0.22)' : '#1E1B21'}`,
          borderRight: `1px solid ${hovered ? 'rgba(201,169,110,0.22)' : '#1E1B21'}`,
          borderBottom: `1px solid ${hovered ? 'rgba(201,169,110,0.22)' : '#1E1B21'}`,
          borderLeft: `2px solid ${pColor}`,
          overflow: 'hidden', display: 'flex', flexDirection: 'column',
          transition: 'background 0.25s, border-color 0.25s',
          animation: '_fadeUp 0.35s ease both',
        }}
      >
        {/* Photo banner */}
        {firstPhoto ? (
          <div
            onClick={() => setViewerIdx(0)}
            style={{ width: '100%', height: 168, overflow: 'hidden', position: 'relative', flexShrink: 0, cursor: 'zoom-in' }}
          >
            <img
              src={firstPhoto} alt="Garbage site"
              onError={e => { (e.target as HTMLImageElement).parentElement!.style.display = 'none'; }}
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', transform: hovered ? 'scale(1.03)' : 'scale(1)', transition: 'transform 0.4s ease' }}
            />
            {/* Gradient overlay */}
            <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(9,8,10,0.75) 0%, transparent 55%)', pointerEvents: 'none' }} />
            {garbagePhotos.length > 1 && (
              <div style={{
                position: 'absolute', bottom: 10, right: 10,
                background: 'rgba(9,8,10,0.8)', backdropFilter: 'blur(4px)',
                color: 'var(--col-text-muted)', fontFamily: 'var(--font-mono)',
                fontSize: 8, letterSpacing: '0.14em', padding: '4px 9px', borderRadius: 1,
                display: 'flex', alignItems: 'center', gap: 5,
              }}>
                <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><rect x="3" y="3" width="18" height="18" rx="1" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" /></svg>
                {garbagePhotos.length}
              </div>
            )}
          </div>
        ) : (
          <div style={{ height: 3, background: 'var(--col-primary)', opacity: 0.45, flexShrink: 0 }} />
        )}

        <div style={{ padding: '18px 20px 0', flex: 1, display: 'flex', flexDirection: 'column' }}>
          {/* Meta row */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: 5,
              padding: '4px 10px', borderRadius: 1,
              fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 600, letterSpacing: '0.14em', textTransform: 'uppercase', background: 'rgba(201,169,110,0.1)', color: pColor,
              border: `1px solid rgba(201,169,110,0.2)`,
            }}>
              <span style={{ width: 5, height: 5, borderRadius: '50%', background: pColor, flexShrink: 0 }} />
              {task.priority}
            </span>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'rgba(240,234,226,0.45)', letterSpacing: '0.08em' }}>
              {timeAgo(task.created_at)}
            </span>
          </div>

          {/* Title */}
          <div style={{
            fontFamily: 'var(--font-body)', fontSize: 17, fontWeight: 600, color: '#F0EAE2', marginBottom: 10, lineHeight: 1.35, letterSpacing: '-0.01em',
          }}>{task.title}</div>

          {/* Location */}
          {locationLabel && (
            <div style={{
              display: 'flex', alignItems: 'flex-start', gap: 6,
              fontFamily: 'var(--font-body)', fontSize: 13, color: 'rgba(240,234,226,0.72)', marginBottom: 6, lineHeight: 1.4,
            }}>
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} style={{ flexShrink: 0, marginTop: 1 }}>
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z" /><circle cx="12" cy="10" r="3" />
              </svg>
              <span style={{ flex: 1 }}>{locationLabel}</span>
            </div>
          )}

          {/* Map link */}
          {task.latitude != null && task.longitude != null && (
            <a
              href={`https://www.google.com/maps?q=${task.latitude},${task.longitude}`}
              target="_blank" rel="noopener noreferrer"
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 5,
                fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--col-primary)',
                textDecoration: 'none', letterSpacing: '0.12em', textTransform: 'uppercase',
                marginBottom: 10,
              }}
            >
              View on Map
              <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><path d="M7 17L17 7M17 7H7M17 7v10" /></svg>
            </a>
          )}

          {/* Description */}
          {task.description && (
            <div style={{
              fontFamily: 'var(--font-body)', fontSize: 13, color: 'rgba(240,234,226,0.72)', lineHeight: 1.7, marginBottom: 12,
            }}>{task.description}</div>
          )}

          {/* Rejection notice */}
          {hasRejection && (
            <div style={{
              padding: '10px 14px',
              background: 'rgba(201,169,110,0.05)',
              borderLeft: '2px solid var(--col-primary)',
              fontFamily: 'var(--font-body)', fontSize: 12,
              color: 'rgba(240,234,226,0.8)', lineHeight: 1.6, marginBottom: 12,
            }}>
              Previous proof rejected: <em>{task.rejected_reason}</em>
            </div>
          )}

          <div style={{ flex: 1 }} />
        </div>

        {/* CTAs — flush bottom */}
        <div style={{ display: 'flex', gap: 0, marginTop: 18 }}>
          <button
            onClick={() => onDetails(task)}
            style={{
              flex: 'none', padding: '13px 18px',
              border: 'none', borderRight: '1px solid rgba(9,8,10,0.3)', borderRadius: 0,
              background: hovered ? 'rgba(201,169,110,0.85)' : 'rgba(201,169,110,0.7)',
              color: '#09080A', fontFamily: 'var(--font-body)',
              fontSize: 10, fontWeight: 600, letterSpacing: '0.1em',
              textTransform: 'uppercase', cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: 6,
              transition: 'background 0.2s',
            }}
          >
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></svg>
            Info
          </button>
          <button
            onClick={() => onSubmitProof(task)}
            style={{
              flex: 1, padding: '13px 20px',
              border: 'none', borderRadius: 0,
              background: hovered ? '#D4B87A' : 'var(--col-primary)',
              color: '#09080A', fontFamily: 'var(--font-body)',
              fontSize: 11, fontWeight: 700, letterSpacing: '0.12em',
              textTransform: 'uppercase', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
              transition: 'background 0.2s',
            }}
          >
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
              <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" />
            </svg>
            Submit Proof →
          </button>
        </div>
      </div>
    </>
  );
}

// ─── My Submission Card ───────────────────────────────────────────────────────

function MySubmissionCard({ task, onDetails }: { task: CleanupTask; onDetails: (t: CleanupTask) => void }) {
  const [viewerIdx, setViewerIdx] = useState<number | null>(null);
  const [hovered, setHovered] = useState(false);
  const isPending = task.status === 'proof_submitted';
  const isCompleted = task.status === 'completed';
  const locationLabel = task.address || task.location_name;

  const proofImages: string[] = (() => {
    if (task.proof_photo_urls && task.proof_photo_urls.length > 0) return task.proof_photo_urls;
    if (task.proof_photo_url) return [task.proof_photo_url];
    return [];
  })();

  return (
    <>
      <div
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          background: hovered ? '#141217' : 'var(--col-card)',
          borderRadius: 2,
          borderTop: `1px solid ${hovered ? 'rgba(201,169,110,0.22)' : '#1E1B21'}`,
          borderRight: `1px solid ${hovered ? 'rgba(201,169,110,0.22)' : '#1E1B21'}`,
          borderBottom: `1px solid ${hovered ? 'rgba(201,169,110,0.22)' : '#1E1B21'}`,
          borderLeft: '2px solid var(--col-primary)',
          overflow: 'hidden', display: 'flex', flexDirection: 'column',
          transition: 'background 0.25s, border-color 0.25s',
          animation: '_fadeUp 0.35s ease both',
        }}
      >
        {/* Gold top rule */}
        <div style={{ height: 1, background: 'linear-gradient(90deg, var(--col-primary), transparent)', opacity: 0.3, flexShrink: 0 }} />

        <div style={{ padding: '18px 20px', flex: 1, display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* Status + time */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: 5,
              padding: '4px 10px', borderRadius: 1,
              fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '0.14em', textTransform: 'uppercase', background: 'rgba(201,169,110,0.1)', color: 'var(--col-primary)',
              border: '1px solid rgba(201,169,110,0.2)',
            }}>
              <span style={{ width: 5, height: 5, borderRadius: '50%', background: 'var(--col-primary)', animation: isPending ? '_uspin 3s linear infinite' : 'none', flexShrink: 0 }} />
              {isCompleted ? 'Confirmed' : 'Under Review'}
            </span>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'rgba(240,234,226,0.45)', letterSpacing: '0.08em' }}>
              {timeAgo(task.submitted_at)}
            </span>
          </div>

          {/* Title */}
          <div style={{
            fontFamily: 'var(--font-body)', fontSize: 17, fontWeight: 600, color: '#F0EAE2', lineHeight: 1.35, letterSpacing: '-0.01em',
          }}>{task.title}</div>

          {locationLabel && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 6,
              fontFamily: 'var(--font-body)', fontSize: 13, color: 'rgba(240,234,226,0.72)', }}>
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z" /><circle cx="12" cy="10" r="3" /></svg>
              {locationLabel}
            </div>
          )}

          {/* Status message */}
          {isPending && (
            <div style={{
              padding: '10px 14px', borderLeft: '2px solid var(--col-primary)',
              background: 'rgba(201,169,110,0.05)',
              fontFamily: 'var(--font-body)', fontWeight: 400, fontSize: 13, color: 'rgba(240,234,226,0.78)', lineHeight: 1.65,
            }}>
              Your proof is under review. The reporter will verify and confirm your cleanup.
            </div>
          )}

          {isCompleted && (
            <div style={{
              padding: '10px 14px', borderLeft: '2px solid var(--col-primary)',
              background: 'rgba(201,169,110,0.05)',
              fontFamily: 'var(--font-body)', fontWeight: 500, fontSize: 13, color: 'var(--col-primary)', lineHeight: 1.65,
            }}>
              Verified and confirmed on {fmtDate(task.confirmed_at)}. Thank you for contributing.
            </div>
          )}

          {/* Proof photos */}
          {proofImages.length > 0 && (
            <div>
              <div style={{
                fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '0.16em',
                textTransform: 'uppercase', color: 'var(--col-text-dim)', marginBottom: 8,
              }}>
                Proof · {proofImages.length} photo{proofImages.length > 1 ? 's' : ''}
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {proofImages.map((url, i) => (
                  <div
                    key={i} onClick={() => setViewerIdx(i)}
                    style={{ cursor: 'zoom-in', overflow: 'hidden', border: '1px solid rgba(201,169,110,0.15)', flexShrink: 0, borderRadius: 1 }}
                  >
                    <img
                      src={url} alt={`Proof ${i + 1}`}
                      onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
                      style={{
                        width: proofImages.length === 1 ? 180 : 72,
                        height: proofImages.length === 1 ? 120 : 72,
                        objectFit: 'cover', display: 'block', transition: 'transform 0.2s',
                      }}
                      onMouseEnter={e => { (e.target as HTMLImageElement).style.transform = 'scale(1.05)'; }}
                      onMouseLeave={e => { (e.target as HTMLImageElement).style.transform = 'scale(1)'; }}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
      {/* View Details button */}
      <button
        onClick={() => onDetails(task)}
        style={{
          width: '100%', padding: '11px 20px', border: 'none', borderTop: '1px solid #1E1B21',
          background: hovered ? 'rgba(201,169,110,0.07)' : 'transparent',
          color: 'rgba(240,234,226,0.55)', fontFamily: 'var(--font-body)',
          fontSize: 10, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase',
          cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
          transition: 'background 0.2s, color 0.2s',
        }}
        onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.color = 'var(--col-primary)'; }}
        onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.color = 'rgba(240,234,226,0.55)'; }}
      >
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></svg>
        View Details
      </button>
      {viewerIdx !== null && (
        <ImageViewer
          images={proofImages} index={viewerIdx} title="Proof Photos"
          onClose={() => setViewerIdx(null)}
          onPrev={() => setViewerIdx(i => Math.max(0, (i ?? 0) - 1))}
          onNext={() => setViewerIdx(i => Math.min(proofImages.length - 1, (i ?? 0) + 1))}
        />
      )}
    </>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

function CleanupContent() {
  const { user } = useAuth();
  const [openTasks, setOpenTasks] = useState<CleanupTask[]>([]);
  const [myTasks, setMyTasks] = useState<CleanupTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [proofTarget, setProofTarget] = useState<CleanupTask | null>(null);
  const [detailTarget, setDetailTarget] = useState<CleanupTask | null>(null);
  const [tab, setTab] = useState<'open' | 'mine'>('open');
  const [filterPriority, setFilterPriority] = useState('all');
  const [refreshing, setRefreshing] = useState(false);
  const loaderVisible = usePageTransitionLoader(loading);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    setError('');
    try {
      const openRes = await fetch('/api/cleanup?limit=100', { credentials: 'include' });
      if (!openRes.ok) throw new Error('Failed to load open tasks');
      const openData = await openRes.json();
      setOpenTasks(openData.tasks || []);

      if (user?.id) {
        const myRes = await fetch('/api/cleanup/submitted?limit=50', { credentials: 'include' });
        if (myRes.ok) {
          const myData = await myRes.json();
          setMyTasks(myData.tasks || []);
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.id]);

  useEffect(() => { load(); }, [load]);

  const filtered = filterPriority === 'all'
    ? openTasks
    : openTasks.filter(t => t.priority === filterPriority);

  return (
    <main style={{
      paddingTop: 80, paddingBottom: 80, minHeight: '100vh',
      background: 'radial-gradient(ellipse 860px 460px at 50% 0%, rgba(201,169,110,0.07), transparent 70%), var(--col-bg)',
    }}>
      <style>{SPIN}</style>
      <div style={{ maxWidth: 1100, margin: '0 auto', padding: '0 24px' }}>

        {/* ── Page header ── */}
        <div style={{ marginBottom: 40 }}>
          <div style={{
            fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '0.16em',
            textTransform: 'uppercase', color: 'var(--col-primary)', opacity: 0.7,
            marginBottom: 10,
          }}>
            Field Operations
          </div>
          <h1 style={{
            fontFamily: 'var(--font-display)', fontSize: 'clamp(2.4rem, 4.5vw, 3.6rem)',
            fontWeight: 300, color: 'var(--col-text)', letterSpacing: '-0.04em',
            lineHeight: 1.05, margin: 0,
          }}>
            Community Cleanups<span style={{ color: 'var(--col-primary)' }}>.</span>
          </h1>
        </div>

        {/* ── Tab switcher ── */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 36, alignItems: 'stretch' }}>
          {/* Open Tasks tab */}
          <button
            onClick={() => setTab('open')}
            style={{
              flex: 1, padding: '20px 24px', cursor: 'pointer', textAlign: 'left',
              border: `1px solid ${tab === 'open' ? 'rgba(201,169,110,0.38)' : '#1E1B21'}`,
              background: tab === 'open' ? 'rgba(201,169,110,0.05)' : 'transparent',
              borderRadius: 2, transition: 'all 0.22s', position: 'relative', overflow: 'hidden',
            }}
          >
            {tab === 'open' && (
              <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 1, background: 'var(--col-primary)', opacity: 0.6 }} />
            )}
            <div style={{
              fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '0.16em',
              textTransform: 'uppercase',
              color: tab === 'open' ? 'var(--col-primary)' : 'var(--col-text-dim)',
              marginBottom: 8, transition: 'color 0.2s',
            }}>Open Tasks</div>
            <div style={{
              fontFamily: 'var(--font-display)', fontWeight: 300,
              fontSize: 52, lineHeight: 1, letterSpacing: '-0.04em',
              color: tab === 'open' ? '#F0EAE2' : 'rgba(240,234,226,0.4)',
              transition: 'color 0.2s',
            }}>
              {loading ? '—' : openTasks.length}
            </div>
          </button>

          {/* My Submissions tab */}
          <button
            onClick={() => setTab('mine')}
            style={{
              flex: 1, padding: '20px 24px', cursor: 'pointer', textAlign: 'left',
              border: `1px solid ${tab === 'mine' ? 'rgba(201,169,110,0.38)' : '#1E1B21'}`,
              background: tab === 'mine' ? 'rgba(201,169,110,0.05)' : 'transparent',
              borderRadius: 2, transition: 'all 0.22s', position: 'relative', overflow: 'hidden',
            }}
          >
            {tab === 'mine' && (
              <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 1, background: 'var(--col-primary)', opacity: 0.6 }} />
            )}
            <div style={{
              fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '0.16em',
              textTransform: 'uppercase',
              color: tab === 'mine' ? 'var(--col-primary)' : 'var(--col-text-dim)',
              marginBottom: 8, transition: 'color 0.2s',
            }}>My Submissions</div>
            <div style={{
              fontFamily: 'var(--font-display)', fontWeight: 300,
              fontSize: 52, lineHeight: 1, letterSpacing: '-0.04em',
              color: tab === 'mine' ? '#F0EAE2' : 'rgba(240,234,226,0.4)',
              transition: 'color 0.2s',
            }}>
              {loading ? '—' : myTasks.length}
            </div>
          </button>

          {/* Refresh */}
          <button
            onClick={() => load(true)}
            disabled={refreshing || loading}
            style={{
              padding: '16px 18px', cursor: 'pointer',
              border: '1px solid #1E1B21', background: 'transparent',
              borderRadius: 2, display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center', gap: 6,
              transition: 'border-color 0.2s', opacity: refreshing ? 0.5 : 1,
              minWidth: 72,
            }}
            onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.borderColor = 'rgba(201,169,110,0.3)'; }}
            onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.borderColor = '#1E1B21'; }}
          >
            <svg
              width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--col-text-dim)" strokeWidth={2}
              style={{ animation: refreshing ? '_uspin 0.8s linear infinite' : 'none' }}
            >
              <polyline points="23 4 23 10 17 10" /><polyline points="1 20 1 14 7 14" />
              <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
            </svg>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 7, letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--col-text-dim)' }}>
              Refresh
            </span>
          </button>
        </div>

        {/* ── Error ── */}
        {error && (
          <div style={{
            padding: '12px 16px', borderLeft: '2px solid var(--col-primary)',
            background: 'rgba(201,169,110,0.06)',
            fontFamily: 'var(--font-body)', fontSize: 14, color: 'rgba(240,234,226,0.9)', marginBottom: 24,
          }}>{error}</div>
        )}

        <PageLoader visible={loaderVisible} />

        {/* ── Loading ── */}
        {loading && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, color: 'var(--col-text-dim)', padding: '48px 0' }}>
            <div style={{ width: 16, height: 16, border: '1.5px solid #2E2933', borderTopColor: 'var(--col-primary)', borderRadius: '50%', animation: '_uspin 0.8s linear infinite' }} />
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '0.16em', textTransform: 'uppercase' }}>
              Loading cleanup tasks…
            </span>
          </div>
        )}

        {/* ── Open Tasks Tab ── */}
        {!loading && tab === 'open' && (
          <>
            {/* Priority filters */}
            {openTasks.length > 0 && (
              <div style={{ display: 'flex', gap: 6, marginBottom: 24, flexWrap: 'wrap' }}>
                {['all', 'critical', 'high', 'medium', 'low'].map(p => (
                  <button
                    key={p}
                    onClick={() => setFilterPriority(p)}
                    style={{
                      padding: '5px 14px', borderRadius: 1,
                      fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 600, letterSpacing: '0.14em', textTransform: 'uppercase',
                      cursor: 'pointer', transition: 'all 0.18s',
                      border: `1px solid ${filterPriority === p ? 'rgba(201,169,110,0.5)' : '#2E2933'}`,
                      background: filterPriority === p ? 'rgba(201,169,110,0.08)' : 'transparent',
                      color: filterPriority === p ? 'var(--col-primary)' : 'var(--col-text-dim)',
                    }}
                  >
                    {p === 'all' ? 'All' : p}
                  </button>
                ))}
              </div>
            )}

            {/* Empty state */}
            {filtered.length === 0 ? (
              <div style={{ padding: '80px 0' }}>
                <div style={{ width: '100%', height: 1, background: 'var(--col-primary)', opacity: 0.12, marginBottom: 48 }} />
                <div style={{ textAlign: 'center' }}>
                  <div style={{
                    fontFamily: 'var(--font-display)', fontStyle: 'italic', fontWeight: 300,
                    fontSize: 'clamp(2rem, 4vw, 3rem)', letterSpacing: '-0.03em',
                    color: 'rgba(240,234,226,0.22)', marginBottom: 16,
                  }}>
                    No open tasks.
                  </div>
                  <div style={{
                    fontFamily: 'var(--font-mono)', fontSize: 9, letterSpacing: '0.22em',
                    textTransform: 'uppercase', color: 'var(--col-primary)', opacity: 0.45,
                  }}>
                    Reporters post new tasks regularly
                  </div>
                </div>
                <div style={{ width: '100%', height: 1, background: 'var(--col-primary)', opacity: 0.12, marginTop: 48 }} />
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16, alignItems: 'start' }}>
                {filtered.map((task, i) => (
                  <div key={task.id} style={{ animationDelay: `${i * 50}ms` }}>
                    <TaskCard task={task} userId={user?.id || ''} onSubmitProof={setProofTarget} onDetails={setDetailTarget} />
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* ── My Submissions Tab ── */}
        {!loading && tab === 'mine' && (
          <>
            {myTasks.length === 0 ? (
              <div style={{ padding: '80px 0' }}>
                <div style={{ width: '100%', height: 1, background: 'var(--col-primary)', opacity: 0.12, marginBottom: 48 }} />
                <div style={{ textAlign: 'center' }}>
                  <div style={{
                    fontFamily: 'var(--font-display)', fontStyle: 'italic', fontWeight: 300,
                    fontSize: 'clamp(2rem, 4vw, 3rem)', letterSpacing: '-0.03em',
                    color: 'rgba(240,234,226,0.22)', marginBottom: 16,
                  }}>
                    No submissions yet.
                  </div>
                  <div style={{
                    fontFamily: 'var(--font-mono)', fontSize: 9, letterSpacing: '0.22em',
                    textTransform: 'uppercase', color: 'var(--col-primary)', opacity: 0.45,
                  }}>
                    Pick a task from Open Tasks and submit proof
                  </div>
                </div>
                <div style={{ width: '100%', height: 1, background: 'var(--col-primary)', opacity: 0.12, marginTop: 48 }} />
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16, alignItems: 'start' }}>
                {myTasks.map((task, i) => (
                  <div key={task.id} style={{ animationDelay: `${i * 50}ms` }}>
                    <MySubmissionCard task={task} onDetails={setDetailTarget} />
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* ── Task Detail Modal ── */}
      {detailTarget && (
        <TaskDetailModal
          task={detailTarget}
          onClose={() => setDetailTarget(null)}
          onSubmitProof={t => { setDetailTarget(null); setProofTarget(t); }}
        />
      )}

      {/* ── Proof modal ── */}
      {proofTarget && (
        <ProofModal
          task={proofTarget}
          onClose={() => setProofTarget(null)}
          onSubmitted={() => { setProofTarget(null); load(true); setTab('mine'); }}
        />
      )}
    </main>
  );
}

export default function CleanupPage() {
  return (
    <ProtectedRoute roles={['user', 'reporter', 'admin']}>
      <CleanupContent />
    </ProtectedRoute>
  );
}
