'use client';

import { useEffect, useState, useCallback } from 'react';
import { getCsrfToken } from '@/lib/auth-utils';
import ImageViewer from '@/components/ImageViewer';
import { fmtDate, fmtDateTime } from '@/lib/date-utils';
import dynamic from 'next/dynamic';
const MapPicker = dynamic(() => import('@/components/MapPicker'), { ssr: false });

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
  total_participants: number;
  total_reports: number;
  total_waste_kg: number;
  total_cleanups: number;
  created_at: string;
  created_by: string;
  participant_count: number;
  is_joined: boolean;
  is_owner: boolean;
  rejection_reason?: string | null;
  latitude: number | null;
  longitude: number | null;
  address: string | null;
  location_photo_urls: string[] | null;
}

interface CreateForm {
  name: string;
  description: string;
  area_name: string;
  banner_url: string;
  starts_at: string;
  ends_at: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  location_photo_urls: string[];
}

// ─── Constants ────────────────────────────────────────────────────────────────

const SPIN = `@keyframes _cspin { to { transform: rotate(360deg); } }
@keyframes _pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }`;

const STATUS_CFG = {
  upcoming:         { bg: 'rgba(96,165,250,0.1)',   text: '#60a5fa', border: 'rgba(96,165,250,0.25)',   label: 'Upcoming' },
  active:           { bg: 'rgba(200,169,110,0.12)', text: '#c8a96e', border: 'rgba(200,169,110,0.3)',   label: 'Active' },
  completed:        { bg: 'rgba(148,163,184,0.08)', text: '#94a3b8', border: 'rgba(148,163,184,0.2)',   label: 'Completed' },
  cancelled:        { bg: 'rgba(248,113,113,0.08)', text: '#f87171', border: 'rgba(248,113,113,0.2)',   label: 'Cancelled' },
  pending_approval: { bg: 'rgba(251,191,36,0.1)',   text: '#fbbf24', border: 'rgba(251,191,36,0.25)',   label: 'Pending Approval' },
} as const;

const TABS = [
  { value: 'all',      label: 'All Campaigns' },
  { value: 'active',   label: 'Active' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'mine',     label: 'My Campaigns' },
  { value: 'past',     label: 'Past' },
  { value: 'pending',  label: 'Pending Approval' },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

// fmtDate and fmtDateTime imported from @/lib/date-utils

function countdown(target: string): string {
  const diff = new Date(target).getTime() - Date.now();
  if (diff <= 0) return 'Now';
  const d = Math.floor(diff / 86400000);
  const h = Math.floor((diff % 86400000) / 3600000);
  if (d > 0) return `${d}d ${h}h`;
  const m = Math.floor((diff % 3600000) / 60000);
  return `${h}h ${m}m`;
}

function toLocalDatetimeInput(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function localInputToISO(val: string) {
  return new Date(val).toISOString();
}

// ─── Small components ─────────────────────────────────────────────────────────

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

function Spinner({ color = '#c8a96e' }: { color?: string }) {
  return (
    <div style={{
      width: 13, height: 13,
      border: `2px solid ${color}33`,
      borderTopColor: color,
      borderRadius: '50%',
      animation: '_cspin 0.7s linear infinite',
    }} />
  );
}

// ─── Create / Edit modal ──────────────────────────────────────────────────────

function CampaignFormModal({
  initial,
  onClose,
  onSave,
}: {
  initial?: Campaign;
  onClose: () => void;
  onSave: (campaign: Campaign) => void;
}) {
  const isEdit = !!initial;
  const [form, setForm] = useState<CreateForm>({
    name:               initial?.name ?? '',
    description:        initial?.description ?? '',
    area_name:          initial?.area_name ?? '',
    banner_url:         initial?.banner_url ?? '',
    starts_at:          initial ? toLocalDatetimeInput(initial.starts_at) : '',
    ends_at:            initial ? toLocalDatetimeInput(initial.ends_at)   : '',
    address:            initial?.address ?? '',
    latitude:           initial?.latitude ?? null,
    longitude:          initial?.longitude ?? null,
    location_photo_urls: initial?.location_photo_urls ?? [],
  });
  const [saving, setSaving]         = useState(false);
  const [error, setError]           = useState('');
  const [photoFiles, setPhotoFiles] = useState<File[]>([]);
  const [photoPreviews, setPhotoPreviews] = useState<string[]>(initial?.location_photo_urls ?? []);
  const [locating, setLocating]     = useState(false);
  const [uploading, setUploading]   = useState(false);
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [bannerPreview, setBannerPreview] = useState<string>(initial?.banner_url ?? '');

  const set = (key: keyof CreateForm, val: string) =>
    setForm(prev => ({ ...prev, [key]: val }));

  async function reverseGeocode(lat: number, lng: number) {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`,
        { headers: { 'Accept-Language': 'en' } }
      );
      if (res.ok) {
        const data = await res.json();
        if (data.display_name) setForm(f => ({ ...f, address: data.display_name }));
      }
    } catch { /* silent */ }
  }

  function useMyLocation() {
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      pos => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setForm(f => ({ ...f, latitude: lat, longitude: lng }));
        reverseGeocode(lat, lng);
        setLocating(false);
      },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  function handlePhotoFilesChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    const combined = [...photoFiles, ...files].slice(0, 5);
    setPhotoFiles(combined);
    const previews = combined.map(f => URL.createObjectURL(f));
    setPhotoPreviews(previews);
    e.target.value = '';
  }

  function removePhoto(idx: number) {
    const newFiles    = photoFiles.filter((_, i) => i !== idx);
    const newPreviews = photoPreviews.filter((_, i) => i !== idx);
    setPhotoFiles(newFiles);
    setPhotoPreviews(newPreviews);
    setForm(f => ({ ...f, location_photo_urls: f.location_photo_urls.filter((_, i) => i !== idx) }));
  }

  const handleSubmit = async () => {
    if (!form.name.trim())      return setError('Campaign name is required');
    if (!form.starts_at)        return setError('Start date is required');
    if (!form.ends_at)          return setError('End date is required');
    if (new Date(form.ends_at) <= new Date(form.starts_at))
      return setError('End date must be after start date');

    setSaving(true);
    setError('');
    try {
      const csrf = getCsrfToken();

      let uploadedPhotoUrls: string[] = form.location_photo_urls;
      if (photoFiles.length > 0) {
        setUploading(true);
        const fd = new FormData();
        photoFiles.forEach(f => fd.append('files', f));
        const uploadHeaders: Record<string, string> = {};
        if (csrf) uploadHeaders['X-CSRF-Token'] = csrf;
        const upRes = await fetch('/api/campaigns/upload-location-photos', {
          method: 'POST', credentials: 'include',
          headers: uploadHeaders,
          body: fd,
        });
        setUploading(false);
        if (!upRes.ok) {
          const j = await upRes.json().catch(() => ({ detail: 'Photo upload failed' }));
          throw new Error(j.detail || 'Photo upload failed');
        }
        const upData = await upRes.json();
        uploadedPhotoUrls = upData.urls || [];
      }

      let finalBannerUrl: string | null = form.banner_url.trim() || null;
      if (bannerFile) {
        setUploading(true);
        const fd = new FormData();
        fd.append('files', bannerFile);
        const uploadHeaders: Record<string, string> = {};
        if (csrf) uploadHeaders['X-CSRF-Token'] = csrf;
        const upRes = await fetch('/api/campaigns/upload-location-photos', {
          method: 'POST', credentials: 'include',
          headers: uploadHeaders,
          body: fd,
        });
        setUploading(false);
        if (!upRes.ok) {
          const j = await upRes.json().catch(() => ({ detail: 'Banner upload failed' }));
          throw new Error(j.detail || 'Banner upload failed');
        }
        const upData = await upRes.json();
        finalBannerUrl = upData.urls?.[0] ?? null;
      }

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (csrf) headers['X-CSRF-Token'] = csrf;

      const body = {
        name:               form.name.trim(),
        description:        form.description.trim() || null,
        area_name:          form.area_name.trim()   || null,
        banner_url:         finalBannerUrl,
        starts_at:          localInputToISO(form.starts_at),
        ends_at:            localInputToISO(form.ends_at),
        latitude:           form.latitude,
        longitude:          form.longitude,
        address:            form.address.trim() || null,
        location_photo_urls: uploadedPhotoUrls,
      };

      const url    = isEdit ? `/api/campaigns/${initial!.id}` : '/api/campaigns';
      const method = isEdit ? 'PUT' : 'POST';

      const res = await fetch(url, { method, credentials: 'include', headers, body: JSON.stringify(body) });
      if (!res.ok) {
        const j = await res.json().catch(() => ({ detail: 'Save failed' }));
        throw new Error(j.detail || 'Save failed');
      }
      const data = await res.json();
      onSave(data.campaign);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
      setUploading(false);
    }
  };

  const inputStyle: React.CSSProperties = {
    width: '100%', boxSizing: 'border-box',
    padding: '9px 12px', borderRadius: 7,
    border: '1px solid var(--col-border)', background: 'var(--col-surface)',
    color: 'var(--col-text)', fontSize: '0.83rem', outline: 'none',
    fontFamily: 'Inter, sans-serif',
  };
  const labelStyle: React.CSSProperties = {
    display: 'block', fontSize: '0.7rem', fontWeight: 700,
    color: 'var(--col-text-muted)', marginBottom: 6,
    textTransform: 'uppercase', letterSpacing: '0.06em',
  };

  return (
    <div
      onClick={() => !saving && onClose()}
      style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.72)',
        backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center',
        justifyContent: 'center', zIndex: 1000, padding: 20,
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background: 'var(--col-card)', border: '1px solid var(--col-border)',
          borderRadius: 14, width: '100%', maxWidth: 600,
          maxHeight: '92vh', overflowY: 'auto', padding: '28px 28px 24px',
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
          <div>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--col-text)', marginBottom: 3 }}>
              {isEdit ? 'Edit Campaign' : 'Create Campaign'}
            </h3>
            <p style={{ fontSize: '0.75rem', color: 'var(--col-text-muted)' }}>
              {isEdit ? 'Update your campaign details' : 'Organise a community cleanup event'}
            </p>
          </div>
          <button onClick={onClose} disabled={saving}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--col-text-muted)', padding: 4 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M18 6L6 18M6 6l12 12" /></svg>
          </button>
        </div>

        {/* Fields */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <label style={labelStyle}>Campaign Name *</label>
            <input style={inputStyle} placeholder="e.g. River Cleanup Drive 2026"
              value={form.name} onChange={e => set('name', e.target.value)} />
          </div>

          <div>
            <label style={labelStyle}>Description</label>
            <textarea
              rows={3}
              style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.5 }}
              placeholder="What is this campaign about? What will participants do?"
              value={form.description}
              onChange={e => set('description', e.target.value)}
            />
          </div>

          {/* Campaign Location */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <label style={labelStyle}>Campaign Location</label>
              <button
                type="button"
                onClick={useMyLocation}
                disabled={locating}
                style={{
                  padding: '4px 12px', borderRadius: 6, border: '1px solid rgba(200,169,110,0.3)',
                  background: 'rgba(200,169,110,0.08)', color: '#c8a96e',
                  fontSize: '0.72rem', fontWeight: 600, cursor: locating ? 'not-allowed' : 'pointer',
                  display: 'flex', alignItems: 'center', gap: 5, opacity: locating ? 0.6 : 1,
                }}
              >
                {locating ? <Spinner color="#c8a96e" /> : (
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
                    <circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
                  </svg>
                )}
                {locating ? 'Locating…' : 'Use My Location'}
              </button>
            </div>
            <div style={{ height: 220, borderRadius: 8, overflow: 'hidden', border: '1px solid var(--col-border)', marginBottom: 8 }}>
              <MapPicker
                lat={form.latitude}
                lng={form.longitude}
                onChange={(lat, lng) => {
                  setForm(f => ({ ...f, latitude: lat, longitude: lng }));
                  reverseGeocode(lat, lng);
                }}
              />
            </div>
            <input
              style={{ ...inputStyle, color: 'var(--col-text-muted)', cursor: 'default' }}
              readOnly
              placeholder="Address auto-filled when you pick a location"
              value={form.address}
            />
          </div>

          <div>
            <label style={labelStyle}>Location Label <span style={{ fontWeight: 400, textTransform: 'none' }}>(optional short name)</span></label>
            <input style={inputStyle} placeholder="e.g. Versova Beach, Mumbai"
              value={form.area_name} onChange={e => set('area_name', e.target.value)} />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12 }}>
            <div>
              <label style={labelStyle}>Start Date & Time *</label>
              <input type="datetime-local" style={inputStyle}
                value={form.starts_at} onChange={e => set('starts_at', e.target.value)} />
            </div>
            <div>
              <label style={labelStyle}>End Date & Time *</label>
              <input type="datetime-local" style={inputStyle}
                value={form.ends_at} onChange={e => set('ends_at', e.target.value)} />
            </div>
          </div>

          <div>
            <label style={labelStyle}>Banner Image <span style={{ fontWeight: 400, textTransform: 'none' }}>(optional)</span></label>
            <label style={{
              display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer',
              padding: '9px 14px', borderRadius: 8,
              border: '1px dashed var(--col-border)',
              background: 'var(--col-input)',
              fontSize: '0.82rem', color: 'var(--col-text-muted)',
            }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="17 8 12 3 7 8" />
                <line x1="12" y1="3" x2="12" y2="15" />
              </svg>
              {bannerFile ? bannerFile.name : 'Choose banner image'}
              <input type="file" accept="image/*" style={{ display: 'none' }}
                onChange={e => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  setBannerFile(f);
                  setBannerPreview(URL.createObjectURL(f));
                  set('banner_url', '');
                }} />
            </label>
            {bannerPreview && (
              <div style={{ marginTop: 8, position: 'relative', display: 'inline-block', width: '100%' }}>
                <img
                  src={bannerPreview} alt="Banner preview"
                  style={{ width: '100%', height: 100, objectFit: 'cover', borderRadius: 7, border: '1px solid var(--col-border)', display: 'block' }}
                />
                <button
                  type="button"
                  onClick={() => { setBannerFile(null); setBannerPreview(''); set('banner_url', ''); }}
                  style={{
                    position: 'absolute', top: 5, right: 5,
                    background: 'rgba(0,0,0,0.6)', border: 'none', borderRadius: '50%',
                    width: 22, height: 22, cursor: 'pointer', color: '#fff',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}
                >
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3}>
                    <path d="M18 6L6 18M6 6l12 12" />
                  </svg>
                </button>
              </div>
            )}
          </div>

          {/* Site Photos */}
          <div>
            <label style={labelStyle}>Site Photos <span style={{ fontWeight: 400, textTransform: 'none' }}>(up to 5)</span></label>
            {photoPreviews.length > 0 && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                {photoPreviews.map((src, i) => (
                  <div key={i} style={{ position: 'relative', width: 72, height: 72 }}>
                    <img src={src} alt={`photo ${i + 1}`}
                      style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 6, border: '1px solid var(--col-border)' }} />
                    <button
                      type="button"
                      onClick={() => removePhoto(i)}
                      style={{
                        position: 'absolute', top: -6, right: -6, width: 18, height: 18,
                        borderRadius: '50%', border: 'none', background: '#ef4444',
                        color: '#fff', fontSize: '0.65rem', cursor: 'pointer',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1,
                      }}
                    >✕</button>
                  </div>
                ))}
              </div>
            )}
            {photoPreviews.length < 5 && (
              <label style={{
                display: 'flex', alignItems: 'center', gap: 8, padding: '9px 14px',
                borderRadius: 7, border: '1px dashed var(--col-border)',
                color: 'var(--col-text-muted)', fontSize: '0.78rem', cursor: 'pointer',
                background: 'var(--col-surface)',
              }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
                  <rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" />
                  <polyline points="21 15 16 10 5 21" />
                </svg>
                Add site photos
                <input type="file" multiple accept="image/*" style={{ display: 'none' }} onChange={handlePhotoFilesChange} />
              </label>
            )}
          </div>
        </div>

        {/* Error */}
        {error && (
          <div style={{ marginTop: 16, padding: '10px 14px', background: 'rgba(220,38,38,0.09)', border: '1px solid rgba(220,38,38,0.2)', borderRadius: 7, color: '#f87171', fontSize: '0.8rem' }}>
            {error}
          </div>
        )}

        {/* Actions */}
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 24 }}>
          <button onClick={onClose} disabled={saving}
            style={{
              padding: '8px 20px', borderRadius: 7, border: '1px solid var(--col-border)',
              background: 'transparent', color: 'var(--col-text-muted)',
              fontSize: '0.82rem', fontWeight: 600, cursor: saving ? 'not-allowed' : 'pointer',
            }}>
            Cancel
          </button>
          <button onClick={handleSubmit} disabled={saving}
            style={{
              padding: '8px 22px', borderRadius: 7, border: 'none',
              background: saving ? 'rgba(200,169,110,0.15)' : 'rgba(200,169,110,0.2)',
              color: '#c8a96e', fontSize: '0.82rem', fontWeight: 700,
              cursor: saving ? 'not-allowed' : 'pointer',
              display: 'flex', alignItems: 'center', gap: 8, opacity: saving ? 0.7 : 1,
            }}>
            {saving ? <Spinner /> : (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
                <polyline points="20 6 9 17 4 12" />
              </svg>
            )}
            {uploading ? 'Uploading photos…' : saving ? 'Saving…' : isEdit ? 'Save Changes' : 'Create Campaign'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Participants modal ────────────────────────────────────────────────────────

function ParticipantsModal({ campaign, onClose }: { campaign: Campaign; onClose: () => void }) {
  const [participants, setParticipants] = useState<{user_id:string;joined_at:string;reports_submitted:number;users:{full_name:string|null;email:string|null}}[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState('');

  useEffect(() => {
    fetch(`/api/campaigns/${campaign.id}/participants`, { credentials: 'include' })
      .then(r => r.ok ? r.json() : r.json().then(j => { throw new Error(j.detail); }))
      .then(d => setParticipants(d.participants || []))
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, [campaign.id]);

  return (
    <div onClick={onClose}
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <div onClick={e => e.stopPropagation()}
        style={{ background: 'var(--col-card)', border: '1px solid var(--col-border)', borderRadius: 14, width: '100%', maxWidth: 480, maxHeight: '80vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div style={{ padding: '20px 24px 16px', borderBottom: '1px solid var(--col-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontWeight: 700, color: 'var(--col-text)', fontSize: '0.95rem' }}>Participants</div>
            <div style={{ fontSize: '0.72rem', color: 'var(--col-text-muted)', marginTop: 2 }}>{campaign.name}</div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--col-text-muted)' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M18 6L6 18M6 6l12 12" /></svg>
          </button>
        </div>
        <div style={{ overflowY: 'auto', flex: 1, padding: '12px 24px 20px' }}>
          {loading && <div style={{ textAlign: 'center', padding: '24px', color: 'var(--col-text-muted)', fontSize: '0.83rem' }}>Loading…</div>}
          {error   && <div style={{ color: '#f87171', fontSize: '0.8rem', padding: '12px 0' }}>{error}</div>}
          {!loading && !error && participants.length === 0 && (
            <div style={{ textAlign: 'center', padding: '32px 0', color: 'var(--col-text-muted)', fontSize: '0.83rem' }}>No participants yet.</div>
          )}
          {participants.map((p, i) => (
            <div key={p.user_id} style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              padding: '10px 0', borderBottom: i < participants.length - 1 ? '1px solid var(--col-border)' : 'none',
            }}>
              <div>
                <div style={{ fontSize: '0.83rem', fontWeight: 600, color: 'var(--col-text)' }}>
                  {p.users?.full_name || 'Anonymous'}
                </div>
                <div style={{ fontSize: '0.7rem', color: 'var(--col-text-muted)' }}>
                  Joined {fmtDate(p.joined_at)}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#c8a96e' }}>{p.reports_submitted}</div>
                <div style={{ fontSize: '0.63rem', color: 'var(--col-text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>reports</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function CampaignInfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', gap: 12, padding: '9px 0', borderBottom: '1px solid var(--col-border)' }}>
      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--col-text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', minWidth: 108, flexShrink: 0, paddingTop: 1 }}>
        {label}
      </div>
      <div style={{ fontSize: '0.82rem', color: 'var(--col-text)', flex: 1, lineHeight: 1.5 }}>
        {value}
      </div>
    </div>
  );
}

function CampaignDetailModal({
  campaign,
  onClose,
  onEdit,
  onViewParticipants,
}: {
  campaign: Campaign;
  onClose: () => void;
  onEdit: (campaign: Campaign) => void;
  onViewParticipants: (campaign: Campaign) => void;
}) {
  const [viewerState, setViewerState] = useState<{ images: string[]; idx: number } | null>(null);
  const canEdit = campaign.is_owner && campaign.status !== 'completed' && campaign.status !== 'cancelled';
  const canViewParticipants = campaign.is_owner;
  const locationPhotos = (campaign.location_photo_urls ?? []).filter(Boolean);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape' && !viewerState) onClose(); };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onClose, viewerState]);

  return (
    <>
      {viewerState && (
        <ImageViewer
          images={viewerState.images}
          index={viewerState.idx}
          title={campaign.name}
          onClose={() => setViewerState(null)}
          onPrev={() => setViewerState(v => v && v.idx > 0 ? { ...v, idx: v.idx - 1 } : v)}
          onNext={() => setViewerState(v => v && v.idx < v.images.length - 1 ? { ...v, idx: v.idx + 1 } : v)}
        />
      )}

      <div
        onClick={onClose}
        style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(5px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}
      >
        <div
          onClick={e => e.stopPropagation()}
          style={{ background: '#0D0B0F', border: '1px solid #2a2530', borderRadius: 14, width: '100%', maxWidth: 800, maxHeight: '92vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', boxShadow: '0 40px 120px rgba(0,0,0,0.9)' }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', padding: '22px 24px 16px', borderBottom: '1px solid #1e1a24', gap: 14, position: 'sticky', top: 0, background: '#0D0B0F', zIndex: 1, borderRadius: '14px 14px 0 0' }}>
            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                <StatusBadge status={campaign.status} />
                {campaign.is_owner && (
                  <span style={{ padding: '3px 10px', borderRadius: 20, background: 'rgba(200,169,110,0.1)', color: '#c8a96e', border: '1px solid rgba(200,169,110,0.25)', fontSize: '0.63rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                    Your Campaign
                  </span>
                )}
              </div>
              <h2 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--col-text)', margin: 0, lineHeight: 1.3 }}>{campaign.name}</h2>
            </div>
            <button
              onClick={onClose}
              style={{ background: 'var(--col-surface)', border: '1px solid var(--col-border)', borderRadius: 8, width: 34, height: 34, cursor: 'pointer', color: 'var(--col-text-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><path d="M18 6L6 18M6 6l12 12" /></svg>
            </button>
          </div>

          <div style={{ padding: '20px 24px', flex: 1 }}>
            {campaign.banner_url && (
              <div style={{ marginBottom: 18 }}>
                <img
                  src={campaign.banner_url}
                  alt={campaign.name}
                  onClick={() => setViewerState({ images: [campaign.banner_url!], idx: 0 })}
                  style={{ width: '100%', maxHeight: 260, objectFit: 'cover', borderRadius: 10, border: '1px solid var(--col-border)', cursor: 'zoom-in' }}
                />
              </div>
            )}

            {campaign.description && (
              <p style={{ margin: '0 0 18px', fontSize: '0.82rem', color: 'var(--col-text-muted)', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                {campaign.description}
              </p>
            )}

            <div style={{ marginBottom: 18 }}>
              <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--col-text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 4 }}>
                Campaign Details
              </div>
              {campaign.area_name && <CampaignInfoRow label="Area" value={campaign.area_name} />}
              {campaign.address && <CampaignInfoRow label="Address" value={campaign.address} />}
              <CampaignInfoRow label="Start" value={fmtDateTime(campaign.starts_at)} />
              <CampaignInfoRow label="End" value={fmtDateTime(campaign.ends_at)} />
              {campaign.latitude != null && campaign.longitude != null && (
                <CampaignInfoRow
                  label="Coordinates"
                  value={
                    <span style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <code style={{ fontSize: '0.78rem', background: 'var(--col-surface)', padding: '2px 8px', borderRadius: 4, border: '1px solid var(--col-border)' }}>
                        {campaign.latitude.toFixed(6)}, {campaign.longitude.toFixed(6)}
                      </code>
                      <a
                        href={`https://www.google.com/maps?q=${campaign.latitude},${campaign.longitude}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ fontSize: '0.75rem', color: '#60a5fa', textDecoration: 'none' }}
                      >
                        Open in Maps ↗
                      </a>
                    </span>
                  }
                />
              )}
            </div>

            {campaign.latitude != null && campaign.longitude != null && (
              <div style={{ marginBottom: 18 }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--col-text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 8 }}>
                  Map Preview
                </div>
                <MapPicker lat={campaign.latitude} lng={campaign.longitude} onChange={() => {}} readOnly height={280} />
              </div>
            )}

            {locationPhotos.length > 0 && (
              <div style={{ marginBottom: 18 }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--col-text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 10 }}>
                  Location Photos ({locationPhotos.length})
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(112px, 1fr))', gap: 8 }}>
                  {locationPhotos.map((url, i) => (
                    <img
                      key={i}
                      src={url}
                      alt={`Location ${i + 1}`}
                      onClick={() => setViewerState({ images: locationPhotos, idx: i })}
                      style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 8, border: '1px solid var(--col-border)', cursor: 'zoom-in' }}
                    />
                  ))}
                </div>
              </div>
            )}

            {(campaign.status === 'cancelled' && campaign.rejection_reason) && (
              <div style={{ padding: '10px 12px', background: 'rgba(220,38,38,0.07)', border: '1px solid rgba(220,38,38,0.2)', borderRadius: 7, fontSize: '0.78rem', color: '#f87171', marginBottom: 18 }}>
                <strong>Rejection reason:</strong> {campaign.rejection_reason}
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(100px, 1fr))', gap: 8, padding: '10px 12px', background: 'rgba(255,255,255,0.03)', border: '1px solid #1e1a24', borderRadius: 8 }}>
              {[
                { label: 'Participants', value: campaign.participant_count },
                { label: 'Reports', value: campaign.total_reports },
                { label: 'Cleanups', value: campaign.total_cleanups },
                { label: 'Waste (kg)', value: Number.isFinite(campaign.total_waste_kg) ? campaign.total_waste_kg.toFixed(1) : '0.0' },
              ].map(s => (
                <div key={s.label} style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--col-text)', lineHeight: 1 }}>{s.value}</div>
                  <div style={{ fontSize: '0.6rem', color: 'var(--col-text-dim)', textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 600, marginTop: 3 }}>{s.label}</div>
                </div>
              ))}
            </div>
          </div>

          <div style={{ padding: '14px 24px', borderTop: '1px solid #1e1a24', display: 'flex', justifyContent: 'flex-end', gap: 10, flexWrap: 'wrap', background: '#0D0B0F', position: 'sticky', bottom: 0, borderRadius: '0 0 14px 14px' }}>
            {canViewParticipants && (
              <button
                onClick={() => onViewParticipants(campaign)}
                style={{ padding: '8px 14px', borderRadius: 7, border: '1px solid rgba(96,165,250,0.2)', background: 'rgba(96,165,250,0.07)', color: '#60a5fa', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}
              >
                View Participants
              </button>
            )}
            {canEdit && (
              <button
                onClick={() => onEdit(campaign)}
                style={{ padding: '8px 14px', borderRadius: 7, border: '1px solid rgba(200,169,110,0.2)', background: 'rgba(200,169,110,0.07)', color: '#c8a96e', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}
              >
                Edit Campaign
              </button>
            )}
            <button
              onClick={onClose}
              style={{ padding: '8px 16px', borderRadius: 7, border: '1px solid var(--col-border)', background: 'transparent', color: 'var(--col-text-muted)', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

// ─── Campaign Card ────────────────────────────────────────────────────────────

function CampaignCard({
  campaign,
  onOpen,
  onJoin,
  onLeave,
  onEdit,
  onClose: onCloseCampaign,
  onViewParticipants,
  actionLoading,
}: {
  campaign: Campaign;
  onOpen: (c: Campaign) => void;
  onJoin: (id: string) => void;
  onLeave: (id: string) => void;
  onEdit: (c: Campaign) => void;
  onClose: (id: string) => void;
  onViewParticipants: (c: Campaign) => void;
  actionLoading: string | null;
}) {
  const [viewerState, setViewerState] = useState<{ images: string[]; idx: number } | null>(null);
  const isLoading   = actionLoading === campaign.id;
  const isOwner     = campaign.is_owner;
  const isActive    = campaign.status === 'active';
  const isCompleted = campaign.status === 'completed';
  const isCancelled = campaign.status === 'cancelled';
  const canJoin     = !campaign.is_joined && !isOwner && !isCompleted && !isCancelled;
  const canLeave    = campaign.is_joined && campaign.status === 'upcoming';
  const canEdit     = isOwner && !isCompleted && !isCancelled;
  const canClose    = isOwner && (campaign.status === 'upcoming' || isActive);

  return (
    <>
    {viewerState && (
      <ImageViewer
        images={viewerState.images}
        index={viewerState.idx}
        title={campaign.name}
        onClose={() => setViewerState(null)}
        onPrev={() => setViewerState(v => v && v.idx > 0 ? { ...v, idx: v.idx - 1 } : v)}
        onNext={() => setViewerState(v => v && v.idx < v.images.length - 1 ? { ...v, idx: v.idx + 1 } : v)}
      />
    )}
    <div
      onClick={() => onOpen(campaign)}
      onMouseEnter={e => {
        (e.currentTarget as HTMLDivElement).style.background = '#131118';
        (e.currentTarget as HTMLDivElement).style.transform = 'translateY(-2px)';
        (e.currentTarget as HTMLDivElement).style.boxShadow = '0 12px 40px rgba(0,0,0,0.5)';
      }}
      onMouseLeave={e => {
        (e.currentTarget as HTMLDivElement).style.background = '#0D0B0F';
        (e.currentTarget as HTMLDivElement).style.transform = 'translateY(0)';
        (e.currentTarget as HTMLDivElement).style.boxShadow = 'none';
      }}
      style={{
      background: '#0D0B0F',
      border: `1px solid ${isActive && campaign.is_joined ? 'rgba(200,169,110,0.3)' : isOwner ? 'rgba(200,169,110,0.25)' : '#1e1a24'}`,
      borderRadius: 12, overflow: 'hidden', display: 'flex', flexDirection: 'column', minHeight: 420,
      cursor: 'pointer',
      transition: 'background 0.18s, border-color 0.18s, transform 0.18s, box-shadow 0.18s',
    }}>
      {/* Banner */}
      {campaign.banner_url ? (
        <div
          onClick={(e) => { e.stopPropagation(); setViewerState({ images: [campaign.banner_url!], idx: 0 }); }}
          style={{ height: 200, overflow: 'hidden', position: 'relative', flexShrink: 0, cursor: 'zoom-in' }}
        >
          <img src={campaign.banner_url} alt={campaign.name}
            style={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform 0.2s' }}
            onMouseEnter={e => { (e.target as HTMLImageElement).style.transform = 'scale(1.03)'; }}
            onMouseLeave={e => { (e.target as HTMLImageElement).style.transform = 'scale(1)'; }}
            onError={e => { (e.target as HTMLImageElement).parentElement!.style.display = 'none'; }} />
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to bottom,transparent 40%,rgba(0,0,0,0.6))', pointerEvents: 'none' }} />
          {isOwner && (
            <span style={{
              position: 'absolute', top: 10, right: 10,
              padding: '3px 10px', borderRadius: 12,
              background: 'rgba(200,169,110,0.92)', color: '#000',
              fontSize: '0.6rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase',
            }}>Your Campaign</span>
          )}
        </div>
      ) : (
        <div style={{
          height: 110, display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: '0 20px', flexShrink: 0, position: 'relative', overflow: 'hidden',
          background: isOwner
            ? 'linear-gradient(135deg,rgba(200,169,110,0.1) 0%,rgba(200,169,110,0.03) 100%)'
            : isActive
              ? 'linear-gradient(135deg,rgba(200,169,110,0.07) 0%,transparent 100%)'
              : 'linear-gradient(135deg,rgba(255,255,255,0.03) 0%,transparent 100%)',
          borderBottom: '1px solid #1e1a24',
        }}>
          {/* Background pattern */}
          <div style={{ position: 'absolute', inset: 0, opacity: 0.04, backgroundImage: 'radial-gradient(circle at 20% 50%, #c8a96e 0%, transparent 50%), radial-gradient(circle at 80% 50%, #c8a96e 0%, transparent 50%)' }} />
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, position: 'relative' }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#c8a96e" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.4 }}>
              <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/>
              <path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/>
            </svg>
            {isOwner && (
              <span style={{ fontSize: '0.6rem', fontWeight: 700, color: 'rgba(200,169,110,0.55)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Your Campaign</span>
            )}
          </div>
        </div>
      )}

      <div style={{ padding: '16px 18px', flex: 1, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {/* Title row */}
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, justifyContent: 'space-between' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--col-text)', lineHeight: 1.3, marginBottom: 3 }}>
              {campaign.name}
            </div>
            {(campaign.address || campaign.area_name) && (
              <div style={{ fontSize: '0.7rem', color: 'var(--col-text-muted)', display: 'flex', alignItems: 'center', gap: 4, marginTop: 2 }}>
                <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
                  <path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0118 0z" /><circle cx="12" cy="10" r="3" />
                </svg>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 200 }}>
                  {campaign.address || campaign.area_name}
                </span>
              </div>
            )}
            {campaign.latitude != null && campaign.longitude != null && (
              <a
                href={`https://www.google.com/maps?q=${campaign.latitude},${campaign.longitude}`}
                target="_blank" rel="noopener noreferrer"
                style={{ fontSize: '0.68rem', color: '#60a5fa', display: 'inline-flex', alignItems: 'center', gap: 3, marginTop: 2 }}
                onClick={e => e.stopPropagation()}
              >
                <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
                  <path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6M15 3h6v6M10 14L21 3" />
                </svg>
                View on Map
              </a>
            )}
          </div>
          <StatusBadge status={campaign.status} />
        </div>

        {/* Location photos strip */}
        {campaign.location_photo_urls && campaign.location_photo_urls.length > 0 && (
          <div style={{ display: 'flex', gap: 6 }}>
            {campaign.location_photo_urls.slice(0, 3).map((url, i) => (
              <img
                key={i}
                src={url}
                alt={`site photo ${i + 1}`}
                onClick={(e) => { e.stopPropagation(); setViewerState({ images: campaign.location_photo_urls!, idx: i }); }}
                style={{ width: 60, height: 60, objectFit: 'cover', borderRadius: 6, border: '1px solid var(--col-border)', cursor: 'zoom-in', flexShrink: 0 }}
              />
            ))}
          </div>
        )}

        {/* Description */}
        {campaign.description && (
          <p style={{
            fontSize: '0.76rem', color: 'var(--col-text-muted)', lineHeight: 1.55, margin: 0,
            display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
          }}>
            {campaign.description}
          </p>
        )}

        {/* Pending approval banner */}
        {campaign.status === 'pending_approval' && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: 7, padding: '7px 10px',
            background: 'rgba(251,191,36,0.07)', border: '1px solid rgba(251,191,36,0.2)',
            borderRadius: 6, fontSize: '0.7rem', color: '#fbbf24', fontWeight: 600,
          }}>
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
              <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            Awaiting admin approval — not yet visible to users
          </div>
        )}

        {/* Rejection reason */}
        {campaign.status === 'cancelled' && campaign.rejection_reason && (
          <div style={{
            padding: '7px 10px', background: 'rgba(220,38,38,0.07)', border: '1px solid rgba(220,38,38,0.2)',
            borderRadius: 6, fontSize: '0.7rem', color: '#f87171',
          }}>
            <span style={{ fontWeight: 700 }}>Rejected: </span>{campaign.rejection_reason}
          </div>
        )}

        {/* Dates */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          {[
            { label: 'Start', value: fmtDate(campaign.starts_at) },
            { label: 'End',   value: fmtDate(campaign.ends_at) },
          ].map(({ label, value }) => (
            <div key={label} style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid #1e1a24', borderRadius: 6, padding: '8px 10px' }}>
              <div style={{ fontSize: '0.58rem', color: 'rgba(255,255,255,0.28)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 3 }}>{label}</div>
              <div style={{ fontSize: '0.74rem', color: 'rgba(255,255,255,0.7)', fontWeight: 500 }}>{value}</div>
            </div>
          ))}
        </div>
        {/* Countdown pill */}
        {(campaign.status === 'upcoming' || isActive) && (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '5px 12px', borderRadius: 20, background: 'rgba(200,169,110,0.08)', border: '1px solid rgba(200,169,110,0.2)', alignSelf: 'flex-start' }}>
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#c8a96e" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
            </svg>
            <span style={{ fontSize: '0.7rem', color: '#c8a96e', fontWeight: 700 }}>
              {campaign.status === 'upcoming' ? `Starts in ${countdown(campaign.starts_at)}` : `Ends in ${countdown(campaign.ends_at)}`}
            </span>
          </div>
        )}

        {/* Stats */}
        <div style={{
          display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(90px, 1fr))', gap: 6,
          padding: '9px 10px', background: 'rgba(255,255,255,0.03)',
          borderRadius: 8, border: '1px solid #1e1a24',
        }}>
          {[
            { label: 'Joined',    value: campaign.participant_count },
            { label: 'Reports',   value: campaign.total_reports },
            { label: 'Cleanups',  value: campaign.total_cleanups },
          ].map(s => (
            <div key={s.label} style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--col-text)', lineHeight: 1 }}>{s.value}</div>
              <div style={{ fontSize: '0.58rem', color: 'var(--col-text-dim)', textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 600, marginTop: 2 }}>{s.label}</div>
            </div>
          ))}
        </div>

        {/* You're registered */}
        {campaign.is_joined && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: 6, padding: '6px 10px',
            background: 'rgba(200,169,110,0.07)', border: '1px solid rgba(200,169,110,0.18)',
            borderRadius: 6, fontSize: '0.7rem', color: '#c8a96e', fontWeight: 600,
          }}>
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
              <polyline points="20 6 9 17 4 12" />
            </svg>
            You&apos;re registered
          </div>
        )}

        {/* Actions */}
        <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginTop: 'auto', paddingTop: 10, borderTop: '1px solid #1e1a24' }}>
          {/* Join */}
          {canJoin && (
            <button disabled={isLoading} onClick={(e) => { e.stopPropagation(); onJoin(campaign.id); }} style={{
              flex: 1, minWidth: 80, padding: '7px 14px', borderRadius: 7, border: 'none',
              background: isActive ? 'rgba(200,169,110,0.15)' : 'rgba(200,169,110,0.15)',
              color: isActive ? '#c8a96e' : '#c8a96e',
              fontSize: '0.78rem', fontWeight: 700, cursor: isLoading ? 'not-allowed' : 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
              opacity: isLoading ? 0.6 : 1,
            }}>
              {isLoading ? <Spinner color={isActive ? '#c8a96e' : '#c8a96e'} /> : (
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
                  <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" /><circle cx="9" cy="7" r="4" />
                  <line x1="19" y1="8" x2="19" y2="14" /><line x1="16" y1="11" x2="22" y2="11" />
                </svg>
              )}
              {isActive ? 'Join Now' : 'Register'}
            </button>
          )}

          {/* Participating badge */}
          {campaign.is_joined && isActive && (
            <div style={{
              flex: 1, minWidth: 80, padding: '7px 14px', borderRadius: 7,
              background: 'rgba(200,169,110,0.08)', border: '1px solid rgba(200,169,110,0.2)',
              color: '#c8a96e', fontSize: '0.75rem', fontWeight: 600,
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
            }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#c8a96e', animation: '_pulse 2s infinite' }} />
              Participating
            </div>
          )}

          {/* Leave */}
          {canLeave && (
            <button disabled={isLoading} onClick={(e) => { e.stopPropagation(); onLeave(campaign.id); }} style={{
              padding: '7px 12px', borderRadius: 7,
              border: '1px solid rgba(148,163,184,0.2)', background: 'transparent',
              color: 'var(--col-text-muted)', fontSize: '0.75rem', fontWeight: 600,
              cursor: isLoading ? 'not-allowed' : 'pointer', opacity: isLoading ? 0.6 : 1,
            }}>
              Leave
            </button>
          )}

          {/* Owner actions */}
          {isOwner && (
            <>
              <button onClick={(e) => { e.stopPropagation(); onViewParticipants(campaign); }} style={{
                padding: '7px 12px', borderRadius: 7,
                border: '1px solid rgba(96,165,250,0.2)', background: 'rgba(96,165,250,0.07)',
                color: '#60a5fa', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer',
                display: 'flex', alignItems: 'center', gap: 5,
              }}>
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
                  <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" /><circle cx="9" cy="7" r="4" />
                </svg>
                {campaign.participant_count}
              </button>

              {canEdit && (
                <button onClick={(e) => { e.stopPropagation(); onEdit(campaign); }} style={{
                  padding: '7px 12px', borderRadius: 7,
                  border: '1px solid rgba(200,169,110,0.2)', background: 'rgba(200,169,110,0.07)',
                  color: '#c8a96e', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer',
                }}>
                  Edit
                </button>
              )}

              {canClose && (
                <button disabled={isLoading} onClick={(e) => { e.stopPropagation(); onCloseCampaign(campaign.id); }} style={{
                  padding: '7px 12px', borderRadius: 7,
                  border: '1px solid rgba(148,163,184,0.2)', background: 'transparent',
                  color: 'var(--col-text-muted)', fontSize: '0.75rem', fontWeight: 600,
                  cursor: isLoading ? 'not-allowed' : 'pointer', opacity: isLoading ? 0.6 : 1,
                }}>
                  {isLoading ? <Spinner /> : 'Close'}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
    </>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function CampaignsPage() {
  const [campaigns, setCampaigns]         = useState<Campaign[]>([]);
  const [tab, setTab]                     = useState('all');
  const [loading, setLoading]             = useState(true);
  const [error, setError]                 = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [actionError, setActionError]     = useState<Record<string, string>>({});
  const [actionSuccess, setActionSuccess] = useState<Record<string, string>>({});
  const [showCreate, setShowCreate]       = useState(false);
  const [editTarget, setEditTarget]       = useState<Campaign | null>(null);
  const [viewParticipants, setViewParticipants] = useState<Campaign | null>(null);
  const [detailTarget, setDetailTarget] = useState<Campaign | null>(null);

  const fetchCampaigns = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      let url: string;
      if (tab === 'mine') {
        url = '/api/campaigns/mine';
      } else if (tab === 'past') {
        url = '/api/campaigns?status=completed&limit=50';
      } else if (tab === 'all') {
        url = '/api/campaigns?limit=50';
      } else if (tab === 'pending') {
        url = '/api/campaigns?status=pending_approval&limit=50';
      } else {
        url = `/api/campaigns?status=${tab}&limit=50`;
      }
      const res = await fetch(url, { credentials: 'include' });
      if (!res.ok) throw new Error(await res.text());
      const data = await res.json();
      setCampaigns(data.campaigns || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load campaigns');
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => { fetchCampaigns(); }, [fetchCampaigns]);

  // ── Action helpers ────────────────────────────────────────────────────────

  const doAction = async (id: string, fn: () => Promise<void>) => {
    setActionLoading(id);
    setActionError(prev  => { const n = { ...prev }; delete n[id]; return n; });
    setActionSuccess(prev => { const n = { ...prev }; delete n[id]; return n; });
    try { await fn(); }
    catch (e) { setActionError(prev => ({ ...prev, [id]: e instanceof Error ? e.message : 'Failed' })); }
    finally   { setActionLoading(null); }
  };

  const handleJoin = (id: string) => doAction(id, async () => {
    const csrf = getCsrfToken();
    const res  = await fetch(`/api/campaigns/${id}/join`, {
      method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || 'Failed to join');
    setCampaigns(prev => prev.map(c => c.id === id ? { ...c, is_joined: true, participant_count: c.participant_count + 1 } : c));
    setActionSuccess(prev => ({ ...prev, [id]: 'Joined successfully!' }));
    setTimeout(() => setActionSuccess(prev => { const n = { ...prev }; delete n[id]; return n; }), 3000);
  });

  const handleLeave = (id: string) => doAction(id, async () => {
    const csrf = getCsrfToken();
    const res  = await fetch(`/api/campaigns/${id}/leave`, {
      method: 'DELETE', credentials: 'include',
      headers: csrf ? { 'X-CSRF-Token': csrf } : {},
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || 'Failed to leave');
    setCampaigns(prev => prev.map(c => c.id === id ? { ...c, is_joined: false, participant_count: Math.max(0, c.participant_count - 1) } : c));
  });

  const handleClose = (id: string) => {
    if (!confirm('Mark this campaign as completed? This cannot be undone.')) return;
    doAction(id, async () => {
      const csrf = getCsrfToken();
      const res  = await fetch(`/api/campaigns/${id}/close`, {
        method: 'PUT', credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || 'Failed to close');
      const data = await res.json();
      setCampaigns(prev => prev.map(c => c.id === id ? { ...c, ...data.campaign, is_owner: true } : c));
    });
  };

  const handleSaved = (_saved: Campaign) => {
    setShowCreate(false);
    setEditTarget(null);
    setDetailTarget(null);
    // Reload to get enriched data
    fetchCampaigns();
  };

  const openEdit = (campaign: Campaign) => {
    setDetailTarget(null);
    setEditTarget(campaign);
  };

  const openParticipants = (campaign: Campaign) => {
    setDetailTarget(null);
    setViewParticipants(campaign);
  };

  // Stats
  const stats = {
    active:   campaigns.filter(c => c.status === 'active').length,
    upcoming: campaigns.filter(c => c.status === 'upcoming').length,
    joined:   campaigns.filter(c => c.is_joined).length,
    mine:     campaigns.filter(c => c.is_owner).length,
  };

  return (
    <div style={{ width: '100%', padding: 'clamp(24px,3vw,40px)', paddingBottom: 60, boxSizing: 'border-box', fontFamily: 'Inter, sans-serif' }}>
      <style>{SPIN}</style>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 32, paddingBottom: 24, borderBottom: '1px solid #1e1a24', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: 'clamp(1.5rem,2.5vw,2rem)', fontWeight: 700, color: 'rgba(255,255,255,0.9)', letterSpacing: '-0.02em', margin: '0 0 6px' }}>
            Cleanup Campaigns
          </h1>
          <p style={{ fontSize: '0.88rem', color: 'rgba(255,255,255,0.38)', margin: 0 }}>
            Organise and join community cleanup events — track collective impact together
          </p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          style={{
            padding: '9px 20px', borderRadius: 8, border: 'none',
            background: 'rgba(200,169,110,0.15)', color: '#c8a96e',
            fontSize: '0.82rem', fontWeight: 700, cursor: 'pointer',
            display: 'flex', alignItems: 'center', gap: 8, whiteSpace: 'nowrap', alignSelf: 'flex-start',
          }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
            <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          Create Campaign
        </button>
      </div>

      {/* Stats */}
      {!loading && campaigns.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(140px,1fr))', gap: 14, marginBottom: 28 }}>
          {[
            { label: 'Active',   value: stats.active,   color: '#c8a96e' },
            { label: 'Upcoming', value: stats.upcoming, color: '#60a5fa' },
            { label: 'Joined',   value: stats.joined,   color: '#fbbf24' },
            { label: 'Created',  value: stats.mine,     color: '#a78bfa' },
          ].map(s => (
            <div key={s.label} style={{ background: '#0D0B0F', border: '1px solid #1e1a24', borderRadius: 10, padding: '16px 20px' }}>
              <div style={{ fontSize: '1.6rem', fontWeight: 700, color: s.color, lineHeight: 1, marginBottom: 4 }}>{s.value}</div>
              <div style={{ fontSize: '0.65rem', color: 'rgba(255,255,255,0.3)', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 600 }}>{s.label}</div>
            </div>
          ))}
        </div>
      )}

      {/* Error */}
      {error && (
        <div style={{ padding: '12px 16px', background: 'rgba(220,38,38,0.09)', border: '1px solid rgba(220,38,38,0.18)', borderRadius: 6, color: '#f87171', fontSize: '0.82rem', marginBottom: 20 }}>
          {error}
        </div>
      )}

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 20, alignItems: 'center', flexWrap: 'wrap' }}>
        {TABS.map(t => (
          <button key={t.value} onClick={() => setTab(t.value)} style={{
            padding: '5px 16px', borderRadius: 6, border: '1px solid',
            fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s',
            borderColor: tab === t.value ? 'rgba(200,169,110,0.5)' : 'var(--col-border)',
            background: tab === t.value ? 'rgba(200,169,110,0.1)' : 'transparent',
            color: tab === t.value ? '#c8a96e' : 'var(--col-text-muted)',
          }}>
            {t.label}
          </button>
        ))}
        <button onClick={fetchCampaigns} style={{
          marginLeft: 'auto', padding: '5px 14px', borderRadius: 6,
          border: '1px solid var(--col-border)', background: 'transparent',
          color: 'var(--col-text-muted)', fontSize: '0.78rem', cursor: 'pointer',
          display: 'flex', alignItems: 'center', gap: 6,
        }}>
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
          <Spinner /> Loading campaigns…
        </div>
      )}

      {/* Empty */}
      {!loading && !error && campaigns.length === 0 && (
        <div style={{ textAlign: 'center', padding: '60px 24px', color: 'var(--col-text-muted)' }}>
          <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.2}
            strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.18, margin: '0 auto 16px', display: 'block' }}>
            <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" /><circle cx="9" cy="7" r="4" />
            <path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" />
          </svg>
          <p style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--col-text)', marginBottom: 6 }}>
            {tab === 'mine' ? 'No campaigns created yet' : 'No campaigns found'}
          </p>
          <p style={{ fontSize: '0.8rem', marginBottom: 20 }}>
            {tab === 'mine'
              ? 'Create your first campaign to organise a community cleanup.'
              : tab === 'all'
                ? 'No campaigns have been created yet.'
                : `No ${tab} campaigns right now.`}
          </p>
          {(tab === 'mine' || tab === 'all') && (
            <button onClick={() => setShowCreate(true)} style={{
              padding: '8px 20px', borderRadius: 7, border: 'none',
              background: 'rgba(200,169,110,0.18)', color: '#c8a96e',
              fontSize: '0.82rem', fontWeight: 700, cursor: 'pointer',
            }}>
              Create Campaign
            </button>
          )}
        </div>
      )}

      {/* Campaign grid */}
      {!loading && campaigns.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(310px,1fr))', gap: 20 }}>
          {campaigns.map(c => (
            <div key={c.id}>
              {(actionError[c.id] || actionSuccess[c.id]) && (
                <div style={{
                  marginBottom: 6, padding: '7px 12px', borderRadius: 6, fontSize: '0.75rem', fontWeight: 600,
                  background: actionError[c.id] ? 'rgba(248,113,113,0.08)' : 'rgba(200,169,110,0.08)',
                  border: `1px solid ${actionError[c.id] ? 'rgba(248,113,113,0.2)' : 'rgba(200,169,110,0.2)'}`,
                  color: actionError[c.id] ? '#f87171' : '#c8a96e',
                }}>
                  {actionError[c.id] || actionSuccess[c.id]}
                </div>
              )}
              <CampaignCard
                campaign={c}
                onOpen={setDetailTarget}
                onJoin={handleJoin}
                onLeave={handleLeave}
                onEdit={openEdit}
                onClose={handleClose}
                onViewParticipants={openParticipants}
                actionLoading={actionLoading}
              />
            </div>
          ))}
        </div>
      )}

      {/* Create modal */}
      {showCreate && (
        <CampaignFormModal onClose={() => setShowCreate(false)} onSave={handleSaved} />
      )}

      {/* Edit modal */}
      {editTarget && (
        <CampaignFormModal initial={editTarget} onClose={() => setEditTarget(null)} onSave={handleSaved} />
      )}

      {/* Participants modal */}
      {viewParticipants && (
        <ParticipantsModal campaign={viewParticipants} onClose={() => setViewParticipants(null)} />
      )}

      {/* Detail modal */}
      {detailTarget && (
        <CampaignDetailModal
          campaign={detailTarget}
          onClose={() => setDetailTarget(null)}
          onEdit={openEdit}
          onViewParticipants={openParticipants}
        />
      )}
    </div>
  );
}
