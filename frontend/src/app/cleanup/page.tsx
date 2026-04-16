'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import { getCsrfToken } from '@/lib/auth-utils';
import { useAuth } from '@/context/AuthContext';
import ImageViewer from '@/components/ImageViewer';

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
  // Legacy single URL
  proof_photo_url?: string | null;
  submitted_by?: string | null;
  submitted_at?: string | null;
  submitter_name?: string | null;
  confirmed_at?: string | null;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const SPIN = `@keyframes _uspin { to { transform: rotate(360deg); } }`;

const PRIORITY_CLR: Record<string, string> = {
  low: '#4ade80', medium: '#fbbf24', high: '#fb923c', critical: '#f87171',
};
const PRIORITY_BG: Record<string, string> = {
  low: 'rgba(74,222,128,0.1)', medium: 'rgba(251,191,36,0.1)',
  high: 'rgba(251,146,60,0.1)', critical: 'rgba(248,113,113,0.1)',
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function timeAgo(s: string | null | undefined) {
  if (!s) return '—';
  const diff = Date.now() - new Date(s).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function fmtDate(s: string | null | undefined) {
  if (!s) return '—';
  return new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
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

      // Upload proof images
      setUploading(true);
      const fd = new FormData();
      proofFiles.forEach(f => fd.append('files', f));
      const upRes = await fetch(`/api/cleanup/${task.id}/upload-proof-images`, {
        method: 'POST',
        credentials: 'include',
        headers: csrf ? { 'X-CSRF-Token': csrf } : {},
        body: fd,
      });
      setUploading(false);
      if (!upRes.ok) {
        const b = await upRes.json().catch(() => ({}));
        throw new Error(b.detail || 'Failed to upload images');
      }
      const upData = await upRes.json();
      const urls: string[] = upData.urls || [];

      // Submit proof
      const res = await fetch(`/api/cleanup/${task.id}/submit-proof`, {
        method: 'PUT',
        credentials: 'include',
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
      setSubmitting(false);
      setUploading(false);
    }
  }

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <form onClick={e => e.stopPropagation()} onSubmit={handleSubmit} style={{ background: 'var(--col-card)', border: '1px solid var(--col-border)', borderRadius: 12, width: '100%', maxWidth: 500, padding: '28px 28px 24px', maxHeight: '90vh', overflowY: 'auto' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 20 }}>
          <div>
            <div style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--col-text)', marginBottom: 3 }}>Submit Proof of Cleanup</div>
            <div style={{ fontSize: '0.73rem', color: 'var(--col-text-muted)' }}>Upload photos showing the area has been cleaned</div>
          </div>
          <button type="button" onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--col-text-muted)', padding: 4 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M18 6L6 18M6 6l12 12" /></svg>
          </button>
        </div>

        {/* Task summary */}
        <div style={{ padding: '12px 14px', background: 'var(--col-surface)', border: '1px solid var(--col-border)', borderRadius: 8, marginBottom: 18 }}>
          <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--col-text)', marginBottom: 3 }}>{task.title}</div>
          {(task.address || task.location_name) && (
            <div style={{ fontSize: '0.73rem', color: 'var(--col-text-muted)' }}>
              📍 {task.address || task.location_name}
            </div>
          )}
          {task.description && <div style={{ fontSize: '0.73rem', color: 'var(--col-text-muted)', marginTop: 4, lineHeight: 1.5 }}>{task.description}</div>}
        </div>

        {/* Previous rejection notice */}
        {task.rejected_reason && (
          <div style={{ padding: '8px 12px', background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.2)', borderRadius: 6, fontSize: '0.76rem', color: '#f87171', marginBottom: 14 }}>
            Previous submission was rejected: <em>{task.rejected_reason}</em> — please submit better proof.
          </div>
        )}

        {err && <div style={{ padding: '8px 12px', background: 'rgba(220,38,38,0.09)', border: '1px solid rgba(220,38,38,0.18)', borderRadius: 6, color: '#f87171', fontSize: '0.78rem', marginBottom: 14 }}>{err}</div>}

        {/* File upload */}
        <div style={{ marginBottom: 18 }}>
          <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 700, color: 'var(--col-text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 6 }}>
            Proof Photos <span style={{ color: '#f87171' }}>*</span>
          </label>
          <div
            onClick={() => fileInputRef.current?.click()}
            style={{
              border: '1px dashed var(--col-border)', borderRadius: 8, padding: '20px',
              textAlign: 'center', cursor: 'pointer', color: 'var(--col-text-muted)',
              fontSize: '0.78rem', background: 'var(--col-surface)',
            }}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} style={{ margin: '0 auto 8px', display: 'block', opacity: 0.5 }}>
              <rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" />
            </svg>
            Click to select photos (up to 5)
            <p style={{ fontSize: '0.68rem', color: 'var(--col-text-dim)', margin: '4px 0 0' }}>
              Show the cleaned area clearly
            </p>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            style={{ display: 'none' }}
            onChange={handleFileChange}
          />

          {proofPreviews.length > 0 && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
              {proofPreviews.map((src, i) => (
                <div key={i} style={{ position: 'relative', width: 80, height: 80 }}>
                  <img src={src} alt={`Proof ${i + 1}`} style={{ width: 80, height: 80, objectFit: 'cover', borderRadius: 6, border: '1px solid var(--col-border)' }} />
                  <button
                    type="button"
                    onClick={() => removeFile(i)}
                    style={{
                      position: 'absolute', top: -6, right: -6, width: 18, height: 18,
                      borderRadius: '50%', border: 'none', background: '#f87171', color: '#fff',
                      fontSize: '0.6rem', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontWeight: 700, lineHeight: 1,
                    }}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button type="button" onClick={onClose} disabled={submitting} style={{ padding: '8px 18px', borderRadius: 6, border: '1px solid var(--col-border)', background: 'transparent', color: 'var(--col-text-muted)', fontSize: '0.82rem', cursor: 'pointer', fontWeight: 600 }}>Cancel</button>
          <button type="submit" disabled={submitting} style={{ padding: '8px 20px', borderRadius: 6, border: 'none', background: 'rgba(74,222,128,0.15)', color: '#4ade80', fontSize: '0.82rem', cursor: submitting ? 'not-allowed' : 'pointer', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 7, opacity: submitting ? 0.6 : 1 }}>
            {submitting && <div style={{ width: 12, height: 12, border: '2px solid rgba(74,222,128,0.3)', borderTopColor: '#4ade80', borderRadius: '50%', animation: '_uspin 0.7s linear infinite' }} />}
            {uploading ? 'Uploading…' : submitting ? 'Submitting…' : 'Submit Proof'}
          </button>
        </div>
      </form>
    </div>
  );
}

// ─── Task Card ────────────────────────────────────────────────────────────────

function TaskCard({
  task, userId, onSubmitProof,
}: { task: CleanupTask; userId: string; onSubmitProof: (t: CleanupTask) => void }) {
  const [viewerIdx, setViewerIdx] = useState<number | null>(null);
  const pColor = PRIORITY_CLR[task.priority] ?? '#888';
  const pBg = PRIORITY_BG[task.priority] ?? 'rgba(136,136,136,0.1)';
  const hasRejection = !!task.rejected_reason;
  const locationLabel = task.address || task.location_name;
  const garbagePhotos = task.garbage_photo_urls?.filter(Boolean) ?? [];
  const firstPhoto = garbagePhotos[0];

  void userId;

  return (
    <>
    {viewerIdx !== null && (
      <ImageViewer
        images={garbagePhotos}
        index={viewerIdx}
        title={task.title}
        onClose={() => setViewerIdx(null)}
        onPrev={() => setViewerIdx(i => Math.max(0, (i ?? 0) - 1))}
        onNext={() => setViewerIdx(i => Math.min(garbagePhotos.length - 1, (i ?? 0) + 1))}
      />
    )}
    <div style={{
      background: 'var(--col-card)', borderRadius: 12,
      border: `1px solid ${hasRejection ? 'rgba(248,113,113,0.2)' : 'var(--col-border)'}`,
      overflow: 'hidden', display: 'flex', flexDirection: 'column', minHeight: 340,
    }}>
      {/* Garbage site photo banner */}
      {firstPhoto && (
        <div
          onClick={() => setViewerIdx(0)}
          style={{ width: '100%', height: 180, overflow: 'hidden', position: 'relative', flexShrink: 0, cursor: 'zoom-in' }}
        >
          <img
            src={firstPhoto}
            alt="Garbage site"
            onError={e => { (e.target as HTMLImageElement).parentElement!.style.display = 'none'; }}
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', transition: 'transform 0.2s' }}
            onMouseEnter={e => { (e.target as HTMLImageElement).style.transform = 'scale(1.03)'; }}
            onMouseLeave={e => { (e.target as HTMLImageElement).style.transform = 'scale(1)'; }}
          />
          {garbagePhotos.length > 1 && (
            <div style={{ position: 'absolute', bottom: 8, right: 8, background: 'rgba(0,0,0,0.65)', color: '#fff', fontSize: '0.65rem', fontWeight: 700, padding: '3px 9px', borderRadius: 20, display: 'flex', alignItems: 'center', gap: 4 }}>
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
              {garbagePhotos.length}
            </div>
          )}
        </div>
      )}

      {/* Priority stripe (if no photo) */}
      {!firstPhoto && <div style={{ height: 3, background: pColor, opacity: 0.6 }} />}

      <div style={{ padding: '16px 18px', flex: 1, display: 'flex', flexDirection: 'column' }}>
        {/* Header row */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 10 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 12px', borderRadius: 20, fontSize: '0.68rem', fontWeight: 800, background: pBg, color: pColor, border: `1px solid ${pColor}33`, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: pColor }} />
            {task.priority}
          </span>
          <span style={{ fontSize: '0.68rem', color: 'var(--col-text-dim)', whiteSpace: 'nowrap' }}>{timeAgo(task.created_at)}</span>
        </div>

        {/* Title */}
        <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--col-text)', marginBottom: 6 }}>{task.title}</div>

        {/* Location */}
        {locationLabel && (
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 5, fontSize: '0.77rem', color: 'var(--col-text-muted)', marginBottom: 6 }}>
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} style={{ flexShrink: 0, marginTop: 2 }}><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z" /><circle cx="12" cy="10" r="3" /></svg>
            <span style={{ flex: 1 }}>{locationLabel}</span>
          </div>
        )}

        {/* Map link */}
        {task.latitude != null && task.longitude != null && (
          <a
            href={`https://www.google.com/maps?q=${task.latitude},${task.longitude}`}
            target="_blank"
            rel="noopener noreferrer"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.7rem', color: '#60a5fa', textDecoration: 'none', marginBottom: 8 }}
          >
            📍 View on Map ↗
          </a>
        )}

        {/* Description */}
        {task.description && (
          <div style={{ fontSize: '0.78rem', color: 'var(--col-text-muted)', lineHeight: 1.55, marginBottom: 10 }}>
            {task.description}
          </div>
        )}

        {/* Rejection notice */}
        {hasRejection && (
          <div style={{ padding: '8px 12px', background: 'rgba(248,113,113,0.07)', border: '1px solid rgba(248,113,113,0.2)', borderRadius: 6, fontSize: '0.75rem', color: '#f87171', marginBottom: 12 }}>
            A previous proof was rejected: <em>{task.rejected_reason}</em>
          </div>
        )}

        {/* CTA — pushed to bottom */}
        <div style={{ marginTop: 'auto', paddingTop: 12, borderTop: '1px solid var(--col-border)' }}>
          <button
            onClick={() => onSubmitProof(task)}
            style={{
              padding: '8px 20px', borderRadius: 6, border: 'none',
              background: 'rgba(74,222,128,0.15)', color: '#4ade80',
              fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer',
              display: 'inline-flex', alignItems: 'center', gap: 7,
            }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" /></svg>
            Submit Proof of Cleanup
          </button>
        </div>
      </div>
    </div>
    </>
  );
}

// ─── My Submission Card ───────────────────────────────────────────────────────

function MySubmissionCard({ task }: { task: CleanupTask }) {
  const [viewerIdx, setViewerIdx] = useState<number | null>(null);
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
    <div style={{
      background: 'var(--col-card)', borderRadius: 12,
      border: `1px solid ${isCompleted ? 'rgba(74,222,128,0.25)' : isPending ? 'rgba(251,191,36,0.25)' : 'var(--col-border)'}`,
      overflow: 'hidden', display: 'flex', flexDirection: 'column', minHeight: 300,
    }}>
      <div style={{ height: 3, background: isCompleted ? '#4ade80' : isPending ? '#fbbf24' : '#94a3b8', opacity: 0.6, flexShrink: 0 }} />
      <div style={{ padding: '16px 18px', flex: 1, display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 10 }}>
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 10px', borderRadius: 20,
            fontSize: '0.67rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em',
            ...(isCompleted
              ? { background: 'rgba(74,222,128,0.1)', color: '#4ade80', border: '1px solid rgba(74,222,128,0.25)' }
              : { background: 'rgba(251,191,36,0.1)', color: '#fbbf24', border: '1px solid rgba(251,191,36,0.25)' }),
          }}>
            <span style={{ width: 5, height: 5, borderRadius: '50%', background: isCompleted ? '#4ade80' : '#fbbf24' }} />
            {isCompleted ? 'Confirmed Complete' : 'Under Review'}
          </span>
          <span style={{ fontSize: '0.68rem', color: 'var(--col-text-dim)' }}>{timeAgo(task.submitted_at)}</span>
        </div>

        <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--col-text)', marginBottom: 4 }}>{task.title}</div>
        {locationLabel && <div style={{ fontSize: '0.75rem', color: 'var(--col-text-muted)', marginBottom: 8 }}>📍 {locationLabel}</div>}

        {isPending && (
          <div style={{ padding: '10px 14px', background: 'rgba(251,191,36,0.06)', border: '1px solid rgba(251,191,36,0.18)', borderRadius: 8, fontSize: '0.78rem', color: '#fbbf24' }}>
            Your proof photo is under review by the reporter. You'll be notified when it's confirmed.
          </div>
        )}

        {isCompleted && (
          <div style={{ padding: '10px 14px', background: 'rgba(74,222,128,0.06)', border: '1px solid rgba(74,222,128,0.18)', borderRadius: 8, fontSize: '0.78rem', color: '#4ade80' }}>
            ✓ Your cleanup has been verified and confirmed on {fmtDate(task.confirmed_at)}. Thank you for contributing!
          </div>
        )}

        {proofImages.length > 0 && (
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--col-text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 6 }}>
              Your Proof ({proofImages.length} photo{proofImages.length > 1 ? 's' : ''})
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {proofImages.map((url, i) => (
                <div
                  key={i}
                  onClick={() => setViewerIdx(i)}
                  style={{ cursor: 'zoom-in', borderRadius: 7, overflow: 'hidden', border: '1px solid var(--col-border)', flexShrink: 0 }}
                >
                  <img
                    src={url}
                    alt={`Proof ${i + 1}`}
                    onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
                    style={{
                      width: proofImages.length === 1 ? 200 : 80,
                      height: proofImages.length === 1 ? 140 : 80,
                      objectFit: 'cover', display: 'block',
                      transition: 'transform 0.2s',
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
    {viewerIdx !== null && (
      <ImageViewer
        images={proofImages}
        index={viewerIdx}
        title="Proof Photos"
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
  const [tab, setTab] = useState<'open' | 'mine'>('open');
  const [filterPriority, setFilterPriority] = useState('all');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const openRes = await fetch('/api/cleanup?limit=100', { credentials: 'include' });
      if (!openRes.ok) throw new Error('Failed to load open tasks');
      const openData = await openRes.json();
      setOpenTasks(openData.tasks || []);

      if (user?.id) {
        const myRes = await fetch(`/api/cleanup/submitted?limit=50`, { credentials: 'include' });
        if (myRes.ok) {
          const myData = await myRes.json();
          setMyTasks(myData.tasks || []);
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally { setLoading(false); }
  }, [user?.id]);

  useEffect(() => { load(); }, [load]);

  const filtered = filterPriority === 'all'
    ? openTasks
    : openTasks.filter(t => t.priority === filterPriority);

  return (
    <main style={{ paddingTop: 80, paddingBottom: 60, minHeight: '100vh', fontFamily: 'Inter, sans-serif' }}>
      <style>{SPIN}</style>
      <div style={{ maxWidth: 900, margin: '0 auto', padding: '0 24px' }}>

        {/* Header */}
        <div style={{ marginBottom: 32 }}>
          <h1 style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--col-text)', letterSpacing: '-0.03em', marginBottom: 8 }}>
            Community Cleanups
          </h1>
          <p style={{ fontSize: '0.9rem', color: 'var(--col-text-muted)', lineHeight: 1.6 }}>
            Help clean up waste in your area. Choose a task, do the cleanup, and submit a photo as proof. The reporter who created the task will verify your work.
          </p>
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: 4, marginBottom: 24, borderBottom: '1px solid var(--col-border)', paddingBottom: 0 }}>
          {[
            { value: 'open', label: `Open Tasks (${openTasks.length})` },
            { value: 'mine', label: `My Submissions${myTasks.length > 0 ? ` (${myTasks.length})` : ''}` },
          ].map(t => (
            <button
              key={t.value}
              onClick={() => setTab(t.value as 'open' | 'mine')}
              style={{
                padding: '9px 18px', borderRadius: '6px 6px 0 0',
                border: '1px solid', borderBottom: 'none',
                fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer',
                borderColor: tab === t.value ? 'var(--col-border)' : 'transparent',
                background: tab === t.value ? 'var(--col-card)' : 'transparent',
                color: tab === t.value ? 'var(--col-text)' : 'var(--col-text-muted)',
                marginBottom: tab === t.value ? -1 : 0,
              }}
            >
              {t.label}
            </button>
          ))}
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center' }}>
            <button onClick={load} style={{ padding: '6px 12px', borderRadius: 6, border: '1px solid var(--col-border)', background: 'transparent', color: 'var(--col-text-muted)', fontSize: '0.72rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5 }}>
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><polyline points="23 4 23 10 17 10" /><polyline points="1 20 1 14 7 14" /><path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" /></svg>
              Refresh
            </button>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div style={{ padding: '12px 16px', background: 'rgba(220,38,38,0.09)', border: '1px solid rgba(220,38,38,0.18)', borderRadius: 8, color: '#f87171', fontSize: '0.83rem', marginBottom: 20 }}>{error}</div>
        )}

        {/* Loading */}
        {loading && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--col-text-muted)', padding: '40px 0', fontSize: '0.85rem' }}>
            <div style={{ width: 16, height: 16, border: '2px solid var(--col-border)', borderTopColor: '#4ade80', borderRadius: '50%', animation: '_uspin 0.7s linear infinite' }} />
            Loading cleanup tasks…
          </div>
        )}

        {/* Open Tasks Tab */}
        {!loading && tab === 'open' && (
          <>
            {openTasks.length > 0 && (
              <div style={{ display: 'flex', gap: 6, marginBottom: 20, flexWrap: 'wrap' }}>
                {['all', 'critical', 'high', 'medium', 'low'].map(p => (
                  <button
                    key={p}
                    onClick={() => setFilterPriority(p)}
                    style={{
                      padding: '4px 12px', borderRadius: 20, fontSize: '0.72rem', fontWeight: 600,
                      border: `1px solid ${filterPriority === p ? (PRIORITY_CLR[p] || 'var(--col-text)') : 'var(--col-border)'}`,
                      background: filterPriority === p ? (PRIORITY_BG[p] || 'rgba(255,255,255,0.05)') : 'transparent',
                      color: filterPriority === p ? (PRIORITY_CLR[p] || 'var(--col-text)') : 'var(--col-text-muted)',
                      cursor: 'pointer',
                    }}
                  >
                    {p === 'all' ? 'All Priorities' : p.charAt(0).toUpperCase() + p.slice(1)}
                  </button>
                ))}
              </div>
            )}

            {filtered.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '60px 24px', color: 'var(--col-text-muted)' }}>
                <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.15, margin: '0 auto 16px', display: 'block' }}>
                  <polyline points="9 11 12 14 22 4" /><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11" />
                </svg>
                <p style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--col-text)', marginBottom: 6 }}>No open cleanup tasks</p>
                <p style={{ fontSize: '0.82rem' }}>Check back soon — reporters post new tasks regularly.</p>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 20, alignItems: 'start' }}>
                {filtered.map(task => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    userId={user?.id || ''}
                    onSubmitProof={setProofTarget}
                  />
                ))}
              </div>
            )}
          </>
        )}

        {/* My Submissions Tab */}
        {!loading && tab === 'mine' && (
          <>
            {myTasks.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '60px 24px', color: 'var(--col-text-muted)' }}>
                <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.15, margin: '0 auto 16px', display: 'block' }}>
                  <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" />
                </svg>
                <p style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--col-text)', marginBottom: 6 }}>No submissions yet</p>
                <p style={{ fontSize: '0.82rem' }}>
                  Go to Open Tasks, find a cleanup near you, and submit your proof photo.
                </p>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 20, alignItems: 'start' }}>
                {myTasks.map(task => (
                  <MySubmissionCard key={task.id} task={task} />
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* Proof modal */}
      {proofTarget && (
        <ProofModal
          task={proofTarget}
          onClose={() => setProofTarget(null)}
          onSubmitted={() => { setProofTarget(null); load(); setTab('mine'); }}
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
