'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import dynamic from 'next/dynamic';
import { getCsrfToken } from '@/lib/auth-utils';
import ImageViewer from '@/components/ImageViewer';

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
  confirmed_at: string | null;
  rejected_reason: string | null;
  created_at: string;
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

const STATUS_CFG: Record<string, { label: string; bg: string; text: string; border: string }> = {
  open:             { label: 'Open',             bg: 'rgba(96,165,250,0.1)',  text: '#60a5fa', border: 'rgba(96,165,250,0.25)' },
  proof_submitted:  { label: 'Proof Submitted',  bg: 'rgba(251,191,36,0.1)', text: '#fbbf24', border: 'rgba(251,191,36,0.25)' },
  completed:        { label: 'Completed',         bg: 'rgba(74,222,128,0.1)', text: '#4ade80', border: 'rgba(74,222,128,0.25)' },
  cancelled:        { label: 'Cancelled',         bg: 'rgba(148,163,184,0.1)',text: '#94a3b8', border: 'rgba(148,163,184,0.25)' },
};

const PRIORITY_CLR: Record<string, string> = {
  low: '#4ade80', medium: '#fbbf24', high: '#fb923c', critical: '#f87171',
};

const TABS = [
  { value: 'all',            label: 'All Tasks' },
  { value: 'open',           label: 'Open' },
  { value: 'proof_submitted',label: 'Needs Review' },
  { value: 'completed',      label: 'Completed' },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtDate(s: string | null) {
  if (!s) return '—';
  return new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function timeAgo(s: string | null) {
  if (!s) return '—';
  const diff = Date.now() - new Date(s).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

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
      <span style={{ width: 5, height: 5, borderRadius: '50%', background: c.text, flexShrink: 0 }} />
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
        if (data.display_name) {
          setField('address', data.display_name);
        }
      }
    } catch {
      // silently ignore
    }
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
    const previews = files.map(f => URL.createObjectURL(f));
    setGarbagePreviews(previews);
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

      // Upload garbage photos if any
      let garbageUrls: string[] = [];
      if (garbageFiles.length > 0) {
        setUploading(true);
        const fd = new FormData();
        garbageFiles.forEach(f => fd.append('files', f));
        const upRes = await fetch('/api/cleanup/upload-garbage-images', {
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
        garbageUrls = upData.urls || [];
      }

      const res = await fetch('/api/cleanup', {
        method: 'POST',
        credentials: 'include',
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
        style={{
          background: 'var(--col-card)', border: '1px solid var(--col-border)', borderRadius: 12,
          width: '100%', maxWidth: 560, padding: '28px 28px 24px',
          maxHeight: '90vh', overflowY: 'auto',
        }}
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
          {/* Title */}
          <div>
            <label style={labelStyle}>Title *</label>
            <input style={inputStyle} placeholder="e.g. Clean up plastic waste near riverside" value={form.title} onChange={e => setField('title', e.target.value)} required />
          </div>

          {/* Description */}
          <div>
            <label style={labelStyle}>Description</label>
            <textarea style={{ ...inputStyle, resize: 'vertical', minHeight: 72 }} placeholder="Describe what needs to be done, what to look for..." value={form.description} onChange={e => setField('description', e.target.value)} />
          </div>

          {/* Location Name */}
          <div>
            <label style={labelStyle}>Location Name (optional label)</label>
            <input style={inputStyle} placeholder="e.g. Riverside Park, Gate 3" value={form.location_name} onChange={e => setField('location_name', e.target.value)} />
          </div>

          {/* Map Picker */}
          <div>
            <label style={labelStyle}>Pin Location on Map</label>
            <MapPicker lat={form.latitude} lng={form.longitude} onChange={handleMapChange} />
            <p style={{ fontSize: '0.68rem', color: 'var(--col-text-dim)', marginTop: 5 }}>
              Click on the map to place a marker, or drag the marker to adjust.
            </p>
          </div>

          {/* Use My Location */}
          <button
            type="button"
            onClick={useMyLocation}
            disabled={locating}
            style={{ padding: '7px 14px', borderRadius: 6, border: '1px solid var(--col-border)', background: 'transparent', color: 'var(--col-text-muted)', fontSize: '0.75rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, width: 'fit-content' }}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><circle cx="12" cy="12" r="10" /><circle cx="12" cy="12" r="3" /></svg>
            {locating ? 'Getting location…' : 'Use My Location'}
          </button>

          {/* Address (auto-filled) */}
          <div>
            <label style={labelStyle}>Address</label>
            <input
              style={inputStyle}
              placeholder="Auto-filled when you place a marker — or type manually"
              value={form.address}
              onChange={e => setField('address', e.target.value)}
            />
          </div>

          {/* Coordinates display (read-only info) */}
          {(form.latitude !== null && form.longitude !== null) && (
            <div style={{ fontSize: '0.7rem', color: 'var(--col-text-dim)', padding: '6px 10px', background: 'var(--col-surface)', borderRadius: 6, border: '1px solid var(--col-border)' }}>
              Coordinates: {form.latitude.toFixed(5)}, {form.longitude.toFixed(5)}
            </div>
          )}

          {/* Priority */}
          <div>
            <label style={labelStyle}>Priority</label>
            <select style={inputStyle} value={form.priority} onChange={e => setField('priority', e.target.value as CreateForm['priority'])}>
              {['low', 'medium', 'high', 'critical'].map(p => <option key={p} value={p}>{p.charAt(0).toUpperCase() + p.slice(1)}</option>)}
            </select>
          </div>

          {/* Garbage Site Photos */}
          <div>
            <label style={labelStyle}>Garbage Site Photos (optional)</label>
            <div
              onClick={() => fileInputRef.current?.click()}
              style={{
                border: '1px dashed var(--col-border)', borderRadius: 8, padding: '18px',
                textAlign: 'center', cursor: 'pointer', color: 'var(--col-text-muted)',
                fontSize: '0.78rem', background: 'var(--col-surface)',
              }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} style={{ margin: '0 auto 6px', display: 'block', opacity: 0.5 }}><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" /></svg>
              Click to select up to 5 photos of the garbage site
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              style={{ display: 'none' }}
              onChange={handleGarbageFiles}
            />

            {garbagePreviews.length > 0 && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                {garbagePreviews.map((src, i) => (
                  <div key={i} style={{ position: 'relative', width: 72, height: 72 }}>
                    <img src={src} alt={`Garbage ${i + 1}`} style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 6, border: '1px solid var(--col-border)' }} />
                    <button
                      type="button"
                      onClick={() => removeGarbageFile(i)}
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

// ─── Proof Review Modal ───────────────────────────────────────────────────────

function ProofModal({
  task, onClose, onAction,
}: { task: CleanupTask; onClose: () => void; onAction: () => void }) {
  const [acting, setActing] = useState<'confirm' | 'reject' | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectInput, setShowRejectInput] = useState(false);
  const [err, setErr] = useState('');

  const proofImages: string[] = (() => {
    if (task.proof_photo_urls && task.proof_photo_urls.length > 0) return task.proof_photo_urls;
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
      if (!res.ok) { const b = await res.json().catch(() => ({})); throw new Error(b.detail || 'Failed'); }
      onAction();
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
      if (!res.ok) { const b = await res.json().catch(() => ({})); throw new Error(b.detail || 'Failed'); }
      onAction();
    } catch (e) { setErr(e instanceof Error ? e.message : 'Failed'); }
    finally { setActing(null); }
  }

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <div onClick={e => e.stopPropagation()} style={{ background: 'var(--col-card)', border: '1px solid var(--col-border)', borderRadius: 12, width: '100%', maxWidth: 520, padding: '28px 28px 24px', maxHeight: '90vh', overflowY: 'auto' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 20 }}>
          <div>
            <div style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--col-text)', marginBottom: 3 }}>Review Proof Submission</div>
            <div style={{ fontSize: '0.73rem', color: 'var(--col-text-muted)' }}>Verify the cleanup was completed before confirming</div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--col-text-muted)', padding: 4 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M18 6L6 18M6 6l12 12" /></svg>
          </button>
        </div>

        {/* Task info */}
        <div style={{ padding: '12px 14px', background: 'var(--col-surface)', border: '1px solid var(--col-border)', borderRadius: 8, marginBottom: 16 }}>
          <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--col-text)', marginBottom: 4 }}>{task.title}</div>
          {(task.address || task.location_name) && (
            <div style={{ fontSize: '0.75rem', color: 'var(--col-text-muted)' }}>
              📍 {task.address || task.location_name}
            </div>
          )}
        </div>

        {/* Submitter info */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', background: 'rgba(200,169,110,0.06)', border: '1px solid rgba(200,169,110,0.15)', borderRadius: 8, marginBottom: 16 }}>
          <div style={{ width: 32, height: 32, borderRadius: '50%', background: 'rgba(200,169,110,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.8rem', fontWeight: 700, color: '#c8a96e', flexShrink: 0 }}>
            {(task.submitter_name || '?')[0].toUpperCase()}
          </div>
          <div>
            <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--col-text)' }}>{task.submitter_name || 'Unknown User'}</div>
            <div style={{ fontSize: '0.68rem', color: 'var(--col-text-muted)' }}>Submitted {timeAgo(task.submitted_at)}</div>
          </div>
        </div>

        {/* Proof photos */}
        {proofImages.length > 0 ? (
          <div style={{ marginBottom: 20 }}>
            <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--col-text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 8 }}>
              Proof Photos ({proofImages.length})
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {proofImages.map((url, i) => (
                <div key={i}>
                  <img
                    src={url}
                    alt={`Proof ${i + 1}`}
                    onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
                    style={{ width: '100%', maxHeight: 260, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--col-border)', display: 'block' }}
                  />
                  <a href={url} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-block', marginTop: 4, fontSize: '0.7rem', color: '#60a5fa', textDecoration: 'none' }}>
                    Open image {proofImages.length > 1 ? `${i + 1}` : ''} ↗
                  </a>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div style={{ padding: '20px', textAlign: 'center', color: 'var(--col-text-muted)', fontSize: '0.82rem', border: '1px dashed var(--col-border)', borderRadius: 8, marginBottom: 20 }}>No photos attached</div>
        )}

        {err && <div style={{ padding: '8px 12px', background: 'rgba(220,38,38,0.09)', border: '1px solid rgba(220,38,38,0.18)', borderRadius: 6, color: '#f87171', fontSize: '0.78rem', marginBottom: 14 }}>{err}</div>}

        {/* Reject reason input */}
        {showRejectInput && (
          <div style={{ marginBottom: 14 }}>
            <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 700, color: 'var(--col-text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 6 }}>Reason for Rejection (optional)</label>
            <input
              type="text"
              placeholder="e.g. Photo doesn't show the cleaned area"
              value={rejectReason}
              onChange={e => setRejectReason(e.target.value)}
              style={{ width: '100%', boxSizing: 'border-box', padding: '9px 12px', borderRadius: 6, border: '1px solid var(--col-border)', background: 'var(--col-surface)', color: 'var(--col-text)', fontSize: '0.82rem', outline: 'none', fontFamily: 'Inter, sans-serif' }}
            />
          </div>
        )}

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          {!showRejectInput ? (
            <>
              <button onClick={() => setShowRejectInput(true)} disabled={!!acting} style={{ padding: '8px 18px', borderRadius: 6, border: '1px solid rgba(248,113,113,0.3)', background: 'rgba(248,113,113,0.08)', color: '#f87171', fontSize: '0.82rem', cursor: 'pointer', fontWeight: 700 }}>
                Reject
              </button>
              <button onClick={handleConfirm} disabled={!!acting} style={{ padding: '8px 20px', borderRadius: 6, border: 'none', background: 'rgba(74,222,128,0.15)', color: '#4ade80', fontSize: '0.82rem', cursor: acting ? 'not-allowed' : 'pointer', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 7, opacity: acting ? 0.6 : 1 }}>
                {acting === 'confirm' && <div style={{ width: 12, height: 12, border: '2px solid rgba(74,222,128,0.3)', borderTopColor: '#4ade80', borderRadius: '50%', animation: '_cspin 0.7s linear infinite' }} />}
                Confirm Complete
              </button>
            </>
          ) : (
            <>
              <button onClick={() => { setShowRejectInput(false); setRejectReason(''); }} disabled={!!acting} style={{ padding: '8px 18px', borderRadius: 6, border: '1px solid var(--col-border)', background: 'transparent', color: 'var(--col-text-muted)', fontSize: '0.82rem', cursor: 'pointer', fontWeight: 600 }}>Back</button>
              <button onClick={handleReject} disabled={!!acting} style={{ padding: '8px 20px', borderRadius: 6, border: 'none', background: 'rgba(248,113,113,0.15)', color: '#f87171', fontSize: '0.82rem', cursor: acting ? 'not-allowed' : 'pointer', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 7, opacity: acting ? 0.6 : 1 }}>
                {acting === 'reject' && <div style={{ width: 12, height: 12, border: '2px solid rgba(248,113,113,0.3)', borderTopColor: '#f87171', borderRadius: '50%', animation: '_cspin 0.7s linear infinite' }} />}
                Confirm Rejection
              </button>
            </>
          )}
        </div>
      </div>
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
  const [reviewTask, setReviewTask] = useState<CleanupTask | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [viewer, setViewer] = useState<{ images: string[]; idx: number; title: string } | null>(null);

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

  async function handleCancel(task: CleanupTask) {
    if (!confirm(`Cancel "${task.title}"? This cannot be undone.`)) return;
    setCancellingId(task.id);
    try {
      const csrf = getCsrfToken();
      const res = await fetch(`/api/cleanup/${task.id}/cancel`, {
        method: 'PUT', credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
      });
      if (!res.ok) { const b = await res.json().catch(() => ({})); throw new Error(b.detail || 'Failed'); }
      setTasks(prev => prev.map(t => t.id === task.id ? { ...t, status: 'cancelled' } : t));
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to cancel');
    } finally { setCancellingId(null); }
  }

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <div style={{ padding: '32px 36px', maxWidth: 960, fontFamily: 'Inter, sans-serif' }}>
      <style>{SPIN}</style>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 28, gap: 12 }}>
        <div>
          <h1 style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--col-text)', letterSpacing: '-0.02em', marginBottom: 4 }}>Cleanup Tasks</h1>
          <p style={{ fontSize: '0.82rem', color: 'var(--col-text-muted)' }}>Create cleanup tasks for users to complete — review their proof photos and confirm</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
          <button onClick={load} style={{ padding: '7px 14px', borderRadius: 6, border: '1px solid var(--col-border)', background: 'transparent', color: 'var(--col-text-muted)', fontSize: '0.75rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><polyline points="23 4 23 10 17 10" /><polyline points="1 20 1 14 7 14" /><path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" /></svg>
            Refresh
          </button>
          <button onClick={() => setShowCreate(true)} style={{ padding: '7px 16px', borderRadius: 6, border: 'none', background: 'rgba(200,169,110,0.15)', color: '#c8a96e', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
            New Task
          </button>
        </div>
      </div>

      {/* Stats */}
      {!loading && tasks.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 24 }}>
          {[
            { label: 'Open', value: stats.open, color: '#60a5fa' },
            { label: 'Needs Review', value: stats.proof_submitted, color: '#fbbf24' },
            { label: 'Completed', value: stats.completed, color: '#4ade80' },
            { label: 'Total', value: stats.total, color: 'var(--col-text-muted)' },
          ].map(s => (
            <div key={s.label} style={{ background: 'var(--col-card)', border: '1px solid var(--col-border)', borderRadius: 8, padding: '14px 18px' }}>
              <div style={{ fontSize: '1.5rem', fontWeight: 700, color: s.color, lineHeight: 1, marginBottom: 4 }}>{s.value}</div>
              <div style={{ fontSize: '0.7rem', color: 'var(--col-text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', fontWeight: 600 }}>{s.label}</div>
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
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 20, alignItems: 'start' }}>
          {displayed.map(task => {
            const isReviewable = task.status === 'proof_submitted';
            const isCancellable = task.status === 'open';
            const isCancelling = cancellingId === task.id;
            const locationLabel = task.address || task.location_name;
            const firstGarbagePhoto = task.garbage_photo_urls?.[0];

            return (
              <div
                key={task.id}
                onClick={() => isReviewable && setReviewTask(task)}
                style={{
                  background: 'var(--col-card)', border: `1px solid ${isReviewable ? 'rgba(251,191,36,0.3)' : 'var(--col-border)'}`,
                  borderRadius: 10, overflow: 'hidden', cursor: isReviewable ? 'pointer' : 'default',
                  transition: 'border-color 0.15s', opacity: task.status === 'cancelled' ? 0.55 : 1,
                  display: 'flex', flexDirection: 'column', minHeight: 320,
                }}
              >
                {/* Garbage site photo banner */}
                {firstGarbagePhoto && (
                  <div
                    onClick={e => { e.stopPropagation(); const imgs = (task.garbage_photo_urls ?? []).filter(Boolean); setViewer({ images: imgs, idx: 0, title: task.title }); }}
                    style={{ width: '100%', height: 180, overflow: 'hidden', position: 'relative', flexShrink: 0, cursor: 'zoom-in' }}
                  >
                    <img
                      src={firstGarbagePhoto}
                      alt="Garbage site"
                      onError={e => { (e.target as HTMLImageElement).parentElement!.style.display = 'none'; }}
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', transition: 'transform 0.2s' }}
                      onMouseEnter={e => { (e.target as HTMLImageElement).style.transform = 'scale(1.03)'; }}
                      onMouseLeave={e => { (e.target as HTMLImageElement).style.transform = 'scale(1)'; }}
                    />
                    {(task.garbage_photo_urls?.length ?? 0) > 1 && (
                      <div style={{ position: 'absolute', bottom: 8, right: 8, background: 'rgba(0,0,0,0.65)', color: '#fff', fontSize: '0.65rem', fontWeight: 700, padding: '3px 9px', borderRadius: 20, display: 'flex', alignItems: 'center', gap: 4 }}>
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
                        {task.garbage_photo_urls?.length}
                      </div>
                    )}
                  </div>
                )}

                <div style={{ padding: '16px 18px', flex: 1, display: 'flex', flexDirection: 'column' }}>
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
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: '0.75rem', color: 'var(--col-text-muted)', marginBottom: 2 }}>
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z" /><circle cx="12" cy="10" r="3" /></svg>
                        <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{locationLabel}</span>
                        {task.latitude && task.longitude && (
                          <a
                            href={`https://www.google.com/maps?q=${task.latitude},${task.longitude}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={e => e.stopPropagation()}
                            style={{ color: '#60a5fa', textDecoration: 'none', fontSize: '0.68rem', flexShrink: 0 }}
                          >
                            map ↗
                          </a>
                        )}
                      </div>
                    )}
                    {task.description && <div style={{ fontSize: '0.77rem', color: 'var(--col-text-muted)', marginTop: 4, lineHeight: 1.5 }}>{task.description}</div>}
                  </div>

                  {/* Proof submitted info */}
                  {task.status === 'proof_submitted' && task.submitter_name && (
                    <div style={{ padding: '8px 12px', background: 'rgba(251,191,36,0.06)', border: '1px solid rgba(251,191,36,0.2)', borderRadius: 6, marginBottom: 10, fontSize: '0.78rem', color: '#fbbf24' }}>
                      <strong>{task.submitter_name}</strong> submitted proof {timeAgo(task.submitted_at)} — <strong>tap to review</strong>
                    </div>
                  )}

                  {/* Completed info */}
                  {task.status === 'completed' && task.submitter_name && (
                    <div style={{ padding: '8px 12px', background: 'rgba(74,222,128,0.06)', border: '1px solid rgba(74,222,128,0.2)', borderRadius: 6, marginBottom: 10, fontSize: '0.78rem', color: '#4ade80' }}>
                      ✓ Completed by <strong>{task.submitter_name}</strong> · confirmed {fmtDate(task.confirmed_at)}
                    </div>
                  )}

                  {/* Rejected reason */}
                  {task.status === 'open' && task.rejected_reason && (
                    <div style={{ padding: '8px 12px', background: 'rgba(248,113,113,0.06)', border: '1px solid rgba(248,113,113,0.2)', borderRadius: 6, marginBottom: 10, fontSize: '0.75rem', color: '#f87171' }}>
                      Previous submission rejected: {task.rejected_reason} — task is open again
                    </div>
                  )}

                  {/* Actions */}
                  {(isReviewable || isCancellable) && (
                    <div style={{ display: 'flex', gap: 8, marginTop: 'auto', paddingTop: 12, borderTop: '1px solid var(--col-border)' }}>
                      {isReviewable && (
                        <button
                          onClick={e => { e.stopPropagation(); setReviewTask(task); }}
                          style={{ padding: '6px 16px', borderRadius: 6, border: 'none', background: 'rgba(251,191,36,0.15)', color: '#fbbf24', fontSize: '0.77rem', fontWeight: 700, cursor: 'pointer' }}
                        >
                          Review Proof →
                        </button>
                      )}
                      {isCancellable && (
                        <button
                          onClick={e => { e.stopPropagation(); handleCancel(task); }}
                          disabled={isCancelling}
                          style={{ padding: '6px 14px', borderRadius: 6, border: '1px solid rgba(148,163,184,0.3)', background: 'transparent', color: 'var(--col-text-muted)', fontSize: '0.75rem', cursor: 'pointer', marginLeft: 'auto' }}
                        >
                          {isCancelling ? 'Cancelling…' : 'Cancel Task'}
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

      {/* Modals */}
      {showCreate && (
        <CreateModal
          onClose={() => setShowCreate(false)}
          onCreated={() => { setShowCreate(false); load(); }}
        />
      )}
      {reviewTask && (
        <ProofModal
          task={reviewTask}
          onClose={() => setReviewTask(null)}
          onAction={() => { setReviewTask(null); load(); }}
        />
      )}
      {viewer && (
        <ImageViewer
          images={viewer.images}
          index={viewer.idx}
          title={viewer.title}
          onClose={() => setViewer(null)}
          onPrev={() => setViewer(v => v && { ...v, idx: Math.max(0, v.idx - 1) })}
          onNext={() => setViewer(v => v && { ...v, idx: Math.min(v.images.length - 1, v.idx + 1) })}
        />
      )}
    </div>
  );
}
