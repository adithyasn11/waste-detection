'use client';

import { useState, useEffect, useCallback } from 'react';
import { getCsrfToken } from '@/lib/auth-utils';

const API_URL = '/api';

interface WatchZone {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  radius_meters: number;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  report_count: number;
}

function formatDate(d: string) {
  return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function radiusLabel(m: number) {
  return m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`;
}

// ── Create / Edit form ────────────────────────────────────────────────────────

interface FormState {
  name: string;
  latitude: string;
  longitude: string;
  radius_meters: string;
  notes: string;
}

function ZoneForm({
  initial,
  onSave,
  onCancel,
  saving,
  error,
  useMyLocation,
}: {
  initial?: Partial<FormState>;
  onSave: (data: FormState) => void;
  onCancel: () => void;
  saving: boolean;
  error: string;
  useMyLocation: () => void;
}) {
  const [form, setForm] = useState<FormState>({
    name: initial?.name ?? '',
    latitude: initial?.latitude ?? '',
    longitude: initial?.longitude ?? '',
    radius_meters: initial?.radius_meters ?? '500',
    notes: initial?.notes ?? '',
  });

  const set = (k: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div style={formWrap}>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 260px' }}>
          <label style={label}>Zone Name</label>
          <input style={input} value={form.name} onChange={set('name')} placeholder="e.g. North Park Dump Site" required />
        </div>
      </div>

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div style={{ flex: '1 1 120px' }}>
          <label style={label}>Latitude</label>
          <input style={input} type="number" step="any" value={form.latitude} onChange={set('latitude')} placeholder="e.g. 12.9716" required />
        </div>
        <div style={{ flex: '1 1 120px' }}>
          <label style={label}>Longitude</label>
          <input style={input} type="number" step="any" value={form.longitude} onChange={set('longitude')} placeholder="e.g. 77.5946" required />
        </div>
        <button
          type="button"
          style={{ ...btnGhost, alignSelf: 'flex-end', whiteSpace: 'nowrap' }}
          onClick={useMyLocation}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
            <circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/>
            <line x1="12" y1="2" x2="12" y2="5"/><line x1="12" y1="19" x2="12" y2="22"/>
            <line x1="2" y1="12" x2="5" y2="12"/><line x1="19" y1="12" x2="22" y2="12"/>
          </svg>
          Use My Location
        </button>
      </div>

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 180px' }}>
          <label style={label}>Watch Radius</label>
          <select style={input} value={form.radius_meters} onChange={set('radius_meters')}>
            <option value="200">200 m</option>
            <option value="500">500 m</option>
            <option value="1000">1 km</option>
            <option value="2000">2 km</option>
            <option value="5000">5 km</option>
            <option value="10000">10 km</option>
          </select>
        </div>
      </div>

      <div>
        <label style={label}>Notes (optional)</label>
        <textarea
          style={{ ...input, height: 70, resize: 'vertical' as const }}
          value={form.notes}
          onChange={set('notes')}
          placeholder="Any context about this zone…"
        />
      </div>

      {error && (
        <div style={{ padding: '8px 12px', borderRadius: 6, background: 'rgba(220,38,38,0.09)', border: '1px solid rgba(220,38,38,0.2)', color: '#f87171', fontSize: '0.78rem' }}>
          {error}
        </div>
      )}

      <div style={{ display: 'flex', gap: 10 }}>
        <button style={btnGhost} onClick={onCancel} disabled={saving} type="button">Cancel</button>
        <button style={btnPrimary} onClick={() => onSave(form)} disabled={saving} type="button">
          {saving ? 'Saving…' : 'Save Zone'}
        </button>
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function WatchZonesPage() {
  const [zones, setZones] = useState<WatchZone[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [myLocation, setMyLocation] = useState<{ lat: string; lng: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${API_URL}/watch-zones`, { credentials: 'include' });
      if (res.status === 404) {
        // Table doesn't exist yet — show setup notice
        setError('watch_zones table not yet created in Supabase. Run the migration SQL first.');
        return;
      }
      if (!res.ok) throw new Error(`Failed to load: ${res.status}`);
      const data = await res.json();
      setZones(data.zones || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load watch zones');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Pre-fetch user location for the "Use My Location" button
  useEffect(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => setMyLocation({ lat: String(pos.coords.latitude), lng: String(pos.coords.longitude) }),
      () => { /* ignore — user can still type coords */ },
      { timeout: 8000, maximumAge: 60000 },
    );
  }, []);

  const handleCreate = async (form: FormState) => {
    setSaving(true);
    setFormError('');
    try {
      const res = await fetch(`${API_URL}/watch-zones`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': getCsrfToken() || '' },
        credentials: 'include',
        body: JSON.stringify({
          name: form.name.trim(),
          latitude: parseFloat(form.latitude),
          longitude: parseFloat(form.longitude),
          radius_meters: parseFloat(form.radius_meters),
          notes: form.notes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Create failed');
      setShowCreate(false);
      await load();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Failed to create');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async (form: FormState) => {
    if (!editId) return;
    setSaving(true);
    setFormError('');
    try {
      const res = await fetch(`${API_URL}/watch-zones/${editId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': getCsrfToken() || '' },
        credentials: 'include',
        body: JSON.stringify({
          name: form.name.trim(),
          radius_meters: parseFloat(form.radius_meters),
          notes: form.notes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Update failed');
      setEditId(null);
      await load();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Failed to update');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (zone: WatchZone) => {
    try {
      await fetch(`${API_URL}/watch-zones/${zone.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': getCsrfToken() || '' },
        credentials: 'include',
        body: JSON.stringify({ is_active: !zone.is_active }),
      });
      await load();
    } catch { /* non-fatal */ }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      const res = await fetch(`${API_URL}/watch-zones/${id}`, {
        method: 'DELETE',
        headers: { 'X-CSRF-Token': getCsrfToken() || '' },
        credentials: 'include',
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.detail || 'Delete failed');
      }
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Delete failed');
    } finally {
      setDeletingId(null);
    }
  };

  const editZone = zones.find((z) => z.id === editId);

  return (
    <div style={{ padding: '32px 36px', maxWidth: 900 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 28, gap: 16, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--col-text)', letterSpacing: '-0.02em', margin: 0, marginBottom: 4 }}>
            Watch Zones
          </h1>
          <p style={{ fontSize: '0.8rem', color: 'var(--col-text-muted)', margin: 0 }}>
            Monitor specific geographic areas for new waste reports within your chosen radius.
          </p>
        </div>
        {!showCreate && !editId && (
          <button style={btnPrimary} onClick={() => { setShowCreate(true); setFormError(''); }}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
            </svg>
            New Watch Zone
          </button>
        )}
      </div>

      {/* Create form */}
      {showCreate && (
        <div style={{ marginBottom: 24 }}>
          <div style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--col-text-muted)', marginBottom: 12 }}>
            New Watch Zone
          </div>
          <ZoneForm
            onSave={handleCreate}
            onCancel={() => setShowCreate(false)}
            saving={saving}
            error={formError}
            useMyLocation={() => {
              if (myLocation) {
                // Trigger a re-render with pre-filled location by passing initial
                setShowCreate(false);
                setTimeout(() => setShowCreate(true), 0);
              }
            }}
          />
        </div>
      )}

      {/* Edit form */}
      {editId && editZone && (
        <div style={{ marginBottom: 24 }}>
          <div style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--col-text-muted)', marginBottom: 12 }}>
            Editing: {editZone.name}
          </div>
          <ZoneForm
            initial={{
              name: editZone.name,
              latitude: String(editZone.latitude),
              longitude: String(editZone.longitude),
              radius_meters: String(editZone.radius_meters),
              notes: editZone.notes ?? '',
            }}
            onSave={handleUpdate}
            onCancel={() => setEditId(null)}
            saving={saving}
            error={formError}
            useMyLocation={() => {/* coords already filled */}}
          />
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '40px 0', color: 'var(--col-text-muted)', fontSize: '0.85rem' }}>
          <div style={spinnerStyle} />
          Loading watch zones…
        </div>
      )}

      {/* Error */}
      {!loading && error && (
        <div style={{ padding: '12px 16px', borderRadius: 6, background: 'rgba(220,38,38,0.09)', border: '1px solid rgba(220,38,38,0.2)', color: '#f87171', fontSize: '0.82rem', marginBottom: 20 }}>
          {error}
        </div>
      )}

      {/* Empty state */}
      {!loading && !error && zones.length === 0 && !showCreate && (
        <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--col-text-muted)' }}>
          <div style={{ marginBottom: 16, opacity: 0.4 }}>
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
              <circle cx="12" cy="12" r="3"/>
            </svg>
          </div>
          <p style={{ fontWeight: 600, color: 'var(--col-text)', marginBottom: 6 }}>No watch zones yet</p>
          <p style={{ fontSize: '0.82rem', marginBottom: 20 }}>
            Create a watch zone to monitor a specific area for waste reports.
          </p>
          <button style={btnPrimary} onClick={() => setShowCreate(true)}>
            Create your first Watch Zone
          </button>
        </div>
      )}

      {/* Zone list */}
      {!loading && !error && zones.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {zones.map((zone) => (
            <div
              key={zone.id}
              style={{
                background: 'var(--col-card)',
                border: `1px solid ${zone.is_active ? 'var(--col-border)' : 'rgba(255,255,255,0.06)'}`,
                borderRadius: 8,
                padding: '16px 18px',
                display: 'flex',
                gap: 16,
                alignItems: 'flex-start',
                opacity: zone.is_active ? 1 : 0.5,
                transition: 'opacity 0.2s',
              }}
            >
              {/* Status dot */}
              <div style={{
                width: 10, height: 10, borderRadius: '50%', flexShrink: 0,
                marginTop: 5,
                background: zone.is_active ? '#22c55e' : '#6b7280',
                boxShadow: zone.is_active ? '0 0 6px #22c55e88' : 'none',
              }} />

              {/* Content */}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
                  <span style={{ fontWeight: 700, color: 'var(--col-text)', fontSize: '0.9rem' }}>{zone.name}</span>
                  {!zone.is_active && (
                    <span style={{ fontSize: '0.68rem', padding: '2px 8px', borderRadius: 100, background: 'rgba(107,114,128,0.15)', color: '#9ca3af', fontWeight: 600 }}>
                      Paused
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: '0.78rem', color: 'var(--col-text-muted)', marginBottom: zone.notes ? 8 : 0 }}>
                  <span>
                    <span style={{ opacity: 0.6 }}>Coords </span>
                    {zone.latitude.toFixed(5)}, {zone.longitude.toFixed(5)}
                  </span>
                  <span>
                    <span style={{ opacity: 0.6 }}>Radius </span>
                    {radiusLabel(zone.radius_meters)}
                  </span>
                  <span style={{ color: zone.report_count > 0 ? '#f59e0b' : 'var(--col-text-muted)' }}>
                    <span style={{ opacity: 0.6 }}>Reports in zone </span>
                    <strong style={{ color: zone.report_count > 0 ? '#f59e0b' : 'var(--col-text)' }}>{zone.report_count}</strong>
                  </span>
                  <span>
                    <span style={{ opacity: 0.6 }}>Created </span>
                    {formatDate(zone.created_at)}
                  </span>
                </div>

                {zone.notes && (
                  <p style={{ fontSize: '0.78rem', color: 'var(--col-text-muted)', margin: 0, fontStyle: 'italic' }}>
                    {zone.notes}
                  </p>
                )}
              </div>

              {/* Actions */}
              <div style={{ display: 'flex', gap: 6, flexShrink: 0, alignItems: 'center' }}>
                <button
                  style={{ ...btnIconGhost, color: zone.is_active ? '#f59e0b' : '#22c55e' }}
                  title={zone.is_active ? 'Pause zone' : 'Activate zone'}
                  onClick={() => handleToggleActive(zone)}
                >
                  {zone.is_active ? (
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                      <rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>
                    </svg>
                  ) : (
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                      <polygon points="5 3 19 12 5 21 5 3"/>
                    </svg>
                  )}
                </button>
                <button
                  style={btnIconGhost}
                  title="Edit"
                  onClick={() => { setEditId(zone.id); setFormError(''); setShowCreate(false); }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/>
                    <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/>
                  </svg>
                </button>
                <button
                  style={{ ...btnIconGhost, color: '#ef4444' }}
                  title="Delete"
                  disabled={deletingId === zone.id}
                  onClick={() => handleDelete(zone.id)}
                >
                  {deletingId === zone.id ? (
                    <div style={{ ...spinnerStyle, width: 14, height: 14, borderTopColor: '#ef4444' }} />
                  ) : (
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/>
                      <path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/>
                    </svg>
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Supabase migration hint */}
      <div style={{ marginTop: 40, padding: '14px 16px', borderRadius: 6, background: 'rgba(255,255,255,0.03)', border: '1px solid var(--col-border)', fontSize: '0.75rem', color: 'var(--col-text-dim)' }}>
        <strong style={{ color: 'var(--col-text-muted)' }}>Setup required:</strong> Make sure the{' '}
        <code style={{ background: 'rgba(255,255,255,0.06)', padding: '1px 5px', borderRadius: 3 }}>watch_zones</code>{' '}
        table exists in Supabase with columns:{' '}
        <code style={{ background: 'rgba(255,255,255,0.06)', padding: '1px 5px', borderRadius: 3 }}>
          id, reporter_id, name, latitude, longitude, radius_meters, notes, is_active, created_at
        </code>.
      </div>
    </div>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const formWrap: React.CSSProperties = {
  background: 'var(--col-card)',
  border: '1px solid var(--col-border)',
  borderRadius: 8,
  padding: '20px',
  display: 'flex',
  flexDirection: 'column',
  gap: 14,
};

const label: React.CSSProperties = {
  display: 'block',
  fontSize: '0.68rem',
  fontWeight: 700,
  textTransform: 'uppercase',
  letterSpacing: '0.08em',
  color: 'var(--col-text-muted)',
  marginBottom: 6,
};

const input: React.CSSProperties = {
  width: '100%',
  padding: '9px 12px',
  borderRadius: 6,
  background: 'rgba(255,255,255,0.04)',
  border: '1px solid var(--col-border)',
  color: 'var(--col-text)',
  fontSize: '0.83rem',
  fontFamily: 'inherit',
  outline: 'none',
  boxSizing: 'border-box',
};

const btnPrimary: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  padding: '9px 18px',
  borderRadius: 6,
  border: 'none',
  background: 'var(--col-primary)',
  color: '#fff',
  fontSize: '0.82rem',
  fontWeight: 600,
  fontFamily: 'inherit',
  cursor: 'pointer',
};

const btnGhost: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  padding: '9px 16px',
  borderRadius: 6,
  border: '1px solid var(--col-border)',
  background: 'transparent',
  color: 'var(--col-text-muted)',
  fontSize: '0.82rem',
  fontWeight: 500,
  fontFamily: 'inherit',
  cursor: 'pointer',
};

const btnIconGhost: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 30,
  height: 30,
  borderRadius: 6,
  border: '1px solid var(--col-border)',
  background: 'transparent',
  color: 'var(--col-text-muted)',
  cursor: 'pointer',
};

const spinnerStyle: React.CSSProperties = {
  width: 18,
  height: 18,
  border: '2px solid var(--col-border)',
  borderTopColor: 'var(--col-primary)',
  borderRadius: '50%',
  animation: 'spin 0.7s linear infinite',
  flexShrink: 0,
};
