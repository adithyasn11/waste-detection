'use client';

import { useEffect, useState, useCallback } from 'react';
import styles from '../admin.module.css';

// ── Types ──────────────────────────────────────────────────────────────────

interface ReporterProfile {
  id: string;
  full_name: string | null;
  email: string | null;
  avatar_url: string | null;
  role: string;
  trust_tier: string | null;
  trust_points: number | null;
  reporter_verified: boolean;
  is_suspended: boolean;
  organisation: string | null;
  location: string | null;
  created_at: string;
}

interface Hotspot {
  id: string;
  latitude: number;
  longitude: number;
  report_count: number;
  total_objects: number;
  worst_severity: string;
  dominant_class: string;
  class_breakdown: Record<string, number>;
  address: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  latest_report: string | null;
  thumbnail_url: string | null;
  report_ids: string[];
  reporter_ids: string[];
  reporters: ReporterProfile[];
}

interface Summary {
  total_reports: number;
  all_reports: number;
  pending_count: number;
  critical_count: number;
  high_count: number;
  class_breakdown: Record<string, number>;
}

// ── Constants ──────────────────────────────────────────────────────────────

const SEVERITY_TABS = [
  { value: '', label: 'All Severity' },
  { value: 'critical', label: 'Critical' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
];

const SEVERITY_COLOR: Record<string, string> = {
  critical: '#ef4444',
  high: '#f97316',
  medium: '#f59e0b',
  low: '#22c55e',
};

const SEVERITY_BG: Record<string, string> = {
  critical: 'rgba(220,38,38,0.1)',
  high: 'rgba(249,115,22,0.1)',
  medium: 'rgba(245,158,11,0.1)',
  low: 'rgba(34,197,94,0.1)',
};

// ── Helpers ────────────────────────────────────────────────────────────────

function severityBadge(sev: string) {
  const map: Record<string, string> = {
    critical: styles.badgeCritical,
    high: styles.badgeHigh,
    medium: styles.badgeMedium,
    low: styles.badgeLow,
  };
  return <span className={`${styles.badge} ${map[sev] || ''}`}>{sev}</span>;
}

function timeAgo(dateStr: string | null): string {
  if (!dateStr) return '—';
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function roleBadge(role: string) {
  const map: Record<string, string> = {
    admin: styles.badgeAdmin,
    reporter: styles.badgeReporter,
    user: styles.badgeUser,
  };
  return <span className={`${styles.badge} ${map[role] || ''}`}>{role}</span>;
}

function initials(name: string | null, email: string | null): string {
  if (name) {
    const parts = name.trim().split(' ');
    return parts.length >= 2
      ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
      : name.slice(0, 2).toUpperCase();
  }
  if (email) return email.slice(0, 2).toUpperCase();
  return '?';
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleString('en-US', {
    year: 'numeric', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

// ── Reporter Profile Modal ─────────────────────────────────────────────────

function ReporterProfileModal({ reporter, onClose }: { reporter: ReporterProfile; onClose: () => void }) {
  return (
    <div
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(4px)', zIndex: 320, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div style={{ background: 'var(--col-surface)', border: '1px solid var(--col-border-mid)', borderRadius: 'var(--r-xl)', width: '100%', maxWidth: 440, maxHeight: '85vh', display: 'flex', flexDirection: 'column', boxShadow: '0 24px 60px rgba(0,0,0,0.6)', overflow: 'hidden' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '15px 20px', borderBottom: '1px solid var(--col-border)' }}>
          <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--col-text)' }}>Reporter Profile</span>
          <button className={styles.btnIcon} onClick={onClose}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Hero */}
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
            {reporter.avatar_url ? (
              <img src={reporter.avatar_url} alt={reporter.full_name || 'Avatar'} style={{ width: 60, height: 60, borderRadius: 'var(--r-md)', objectFit: 'cover', border: '1px solid var(--col-border)', flexShrink: 0 }} />
            ) : (
              <div style={{ width: 60, height: 60, borderRadius: 'var(--r-md)', background: 'var(--col-primary-dim)', border: '1px solid rgba(26,86,219,0.3)', color: 'var(--col-primary)', fontSize: '1.1rem', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                {initials(reporter.full_name, reporter.email)}
              </div>
            )}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--col-text)', marginBottom: 3, lineHeight: 1.2 }}>
                {reporter.full_name || <span style={{ color: 'var(--col-text-dim)', fontStyle: 'italic' }}>No name set</span>}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--col-text-muted)', wordBreak: 'break-all', marginBottom: 6 }}>{reporter.email || '—'}</div>
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                {roleBadge(reporter.role)}
                {reporter.reporter_verified && (
                  <span className={`${styles.badge} ${styles.badgeApproved}`}>Verified</span>
                )}
                {reporter.is_suspended && (
                  <span className={`${styles.badge} ${styles.badgeSuspended}`}>Suspended</span>
                )}
              </div>
            </div>
          </div>

          {/* Fields grid */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {[
              { label: 'User ID', value: reporter.id, mono: true },
              { label: 'Trust Tier', value: reporter.trust_tier || '—' },
              { label: 'Trust Points', value: reporter.trust_points != null ? String(reporter.trust_points) : '—' },
              { label: 'Organisation', value: reporter.organisation || '—' },
              { label: 'Location', value: reporter.location || '—' },
              { label: 'Member Since', value: formatDate(reporter.created_at) },
            ].map(({ label, value, mono }) => (
              <div key={label} style={{ padding: '9px 11px', background: 'rgba(255,255,255,0.03)', border: '1px solid var(--col-border)', borderRadius: 'var(--r-md)' }}>
                <div style={{ fontSize: '0.58rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--col-text-dim)', marginBottom: 3 }}>{label}</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--col-text)', fontWeight: 500, wordBreak: 'break-all', fontFamily: mono ? 'monospace' : undefined }}>{value}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Reporter chip (inline card) ────────────────────────────────────────────

function ReporterChip({ reporter, onClick }: { reporter: ReporterProfile; onClick: () => void }) {
  const sevColor = reporter.reporter_verified ? '#22c55e' : 'var(--col-text-dim)';
  return (
    <button
      onClick={onClick}
      style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px', background: 'rgba(255,255,255,0.03)', border: '1px solid var(--col-border)', borderRadius: 'var(--r-md)', cursor: 'pointer', textAlign: 'left', width: '100%', transition: 'background 0.15s, border-color 0.15s', color: 'var(--col-text)' }}
      onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = 'var(--col-primary-dim)'; (e.currentTarget as HTMLElement).style.borderColor = 'rgba(26,86,219,0.4)'; }}
      onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.03)'; (e.currentTarget as HTMLElement).style.borderColor = 'var(--col-border)'; }}
    >
      {/* Avatar */}
      {reporter.avatar_url ? (
        <img src={reporter.avatar_url} alt="" style={{ width: 34, height: 34, borderRadius: '50%', objectFit: 'cover', flexShrink: 0, border: '1px solid var(--col-border)' }} />
      ) : (
        <div style={{ width: 34, height: 34, borderRadius: '50%', background: 'var(--col-primary-dim)', border: '1px solid rgba(26,86,219,0.3)', color: 'var(--col-primary)', fontSize: '0.72rem', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          {initials(reporter.full_name, reporter.email)}
        </div>
      )}

      {/* Info */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--col-text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {reporter.full_name || reporter.email || reporter.id.slice(0, 12) + '…'}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 2 }}>
          {roleBadge(reporter.role)}
          {reporter.reporter_verified && (
            <span style={{ fontSize: '0.62rem', color: sevColor }}>✓ Verified</span>
          )}
          {reporter.trust_tier && (
            <span style={{ fontSize: '0.62rem', color: 'var(--col-text-dim)' }}>{reporter.trust_tier} tier</span>
          )}
        </div>
      </div>

      {/* Arrow */}
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ flexShrink: 0, opacity: 0.4 }}>
        <polyline points="9,18 15,12 9,6" />
      </svg>
    </button>
  );
}

// ── Map Preview ────────────────────────────────────────────────────────────

function MapPreview({ lat, lon, label }: { lat: number; lon: number; label?: string | null }) {
  const delta = 0.012;
  const bbox = `${lon - delta},${lat - delta},${lon + delta},${lat + delta}`;
  const src = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat},${lon}`;

  return (
    <div style={{ borderRadius: 'var(--r-md)', overflow: 'hidden', border: '1px solid var(--col-border)', marginBottom: 16 }}>
      <iframe
        src={src}
        title={label || 'Hotspot location'}
        style={{ width: '100%', height: 200, display: 'block', border: 'none', background: 'rgba(255,255,255,0.03)' }}
        loading="lazy"
        referrerPolicy="no-referrer"
      />
      <a
        href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=15/${lat}/${lon}`}
        target="_blank"
        rel="noopener noreferrer"
        style={{ display: 'block', padding: '7px 12px', fontSize: '0.72rem', color: 'var(--col-primary)', textDecoration: 'none', borderTop: '1px solid var(--col-border)', background: 'rgba(255,255,255,0.02)' }}
      >
        Open full map ↗
      </a>
    </div>
  );
}

// ── Hotspot Detail Modal ───────────────────────────────────────────────────

function HotspotModal({ hotspot, onClose }: { hotspot: Hotspot; onClose: () => void }) {
  const [profileReporter, setProfileReporter] = useState<ReporterProfile | null>(null);

  const locLabel = hotspot.address || `${hotspot.latitude.toFixed(4)}, ${hotspot.longitude.toFixed(4)}`;
  const locationParts = [hotspot.city, hotspot.state, hotspot.country].filter(Boolean);
  const sevColor = SEVERITY_COLOR[hotspot.worst_severity] || '#9ca3af';

  return (
    <>
    <div className={styles.modalOverlay} onClick={onClose} style={{ zIndex: 200 }}>
      <div
        className={styles.modal}
        style={{ maxWidth: 600, maxHeight: '88vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className={styles.modalHeader} style={{ borderLeft: `3px solid ${sevColor}`, borderRadius: 0 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              {severityBadge(hotspot.worst_severity)}
              <span style={{ fontSize: '0.7rem', color: 'var(--col-text-dim)', fontFamily: 'monospace' }}>
                {hotspot.report_count} report{hotspot.report_count !== 1 ? 's' : ''} in cluster
              </span>
            </div>
            <h3 className={styles.modalTitle} style={{ fontSize: '1rem' }}>{locLabel}</h3>
            {locationParts.length > 0 && (
              <p style={{ fontSize: '0.74rem', color: 'var(--col-text-muted)', margin: '3px 0 0' }}>
                {locationParts.join(', ')}
              </p>
            )}
          </div>
          <button className={styles.btnIcon} onClick={onClose}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Scrollable body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '18px 22px' }}>

          {/* Map */}
          <MapPreview lat={hotspot.latitude} lon={hotspot.longitude} label={locLabel} />

          {/* Stats row */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 18 }}>
            {[
              { label: 'Reports', value: hotspot.report_count, color: sevColor },
              { label: 'Objects Detected', value: hotspot.total_objects, color: '#60a5fa' },
              { label: 'Dominant Waste', value: hotspot.dominant_class, color: '#a78bfa', small: true },
            ].map((s) => (
              <div key={s.label} style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--col-border)', borderRadius: 'var(--r-md)', padding: '12px 14px' }}>
                <div style={{ fontSize: '0.6rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--col-text-dim)', marginBottom: 6 }}>{s.label}</div>
                <div style={{ fontSize: s.small ? '0.78rem' : '1.5rem', fontWeight: 800, color: s.color, lineHeight: 1, letterSpacing: s.small ? 0 : '-0.02em' }}>{s.value}</div>
              </div>
            ))}
          </div>

          {/* Severity */}
          <div className={styles.detailRow}>
            <span className={styles.detailLabel}>Worst Severity</span>
            <span className={styles.detailValue}>{severityBadge(hotspot.worst_severity)}</span>
          </div>

          {/* Latest activity */}
          <div className={styles.detailRow}>
            <span className={styles.detailLabel}>Latest Report</span>
            <span className={styles.detailValue}>{formatDate(hotspot.latest_report)}</span>
          </div>

          {/* Coordinates */}
          <div className={styles.detailRow}>
            <span className={styles.detailLabel}>Coordinates</span>
            <span className={styles.detailValue} style={{ fontFamily: 'monospace', fontSize: '0.78rem' }}>
              {hotspot.latitude.toFixed(6)}, {hotspot.longitude.toFixed(6)}
            </span>
          </div>

          {/* Thumbnail */}
          {hotspot.thumbnail_url && (
            <div className={styles.detailRow}>
              <span className={styles.detailLabel}>Latest Photo</span>
              <a href={hotspot.thumbnail_url} target="_blank" rel="noopener noreferrer">
                <img
                  src={hotspot.thumbnail_url}
                  alt="Latest report"
                  style={{ width: 80, height: 60, objectFit: 'cover', borderRadius: 'var(--r-sm)', border: '1px solid var(--col-border)' }}
                />
              </a>
            </div>
          )}

          {/* Class breakdown */}
          {Object.keys(hotspot.class_breakdown).length > 0 && (
            <div style={{ marginTop: 16 }}>
              <div className={styles.formLabel} style={{ marginBottom: 10 }}>Waste Class Breakdown</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {Object.entries(hotspot.class_breakdown)
                  .sort(([, a], [, b]) => b - a)
                  .map(([cls, count]) => {
                    const total = Object.values(hotspot.class_breakdown).reduce((a, b) => a + b, 0);
                    const pct = total > 0 ? Math.round((count / total) * 100) : 0;
                    return (
                      <div key={cls}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                          <span style={{ fontSize: '0.78rem', color: 'var(--col-text)' }}>{cls}</span>
                          <span style={{ fontSize: '0.72rem', color: 'var(--col-text-muted)' }}>{count} ({pct}%)</span>
                        </div>
                        <div style={{ height: 5, background: 'rgba(255,255,255,0.06)', borderRadius: 3, overflow: 'hidden' }}>
                          <div style={{ width: `${pct}%`, height: '100%', background: 'var(--col-primary)', borderRadius: 3, transition: 'width 0.4s ease' }} />
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* Reporters section */}
          {hotspot.reporters?.length > 0 && (
            <div style={{ marginTop: 18 }}>
              <div className={styles.formLabel} style={{ marginBottom: 10 }}>
                Reporters in this Cluster ({hotspot.reporters.length})
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {hotspot.reporters.map((r) => (
                  <ReporterChip key={r.id} reporter={r} onClick={() => setProfileReporter(r)} />
                ))}
              </div>
            </div>
          )}

          {/* Report IDs */}
          {hotspot.report_ids?.length > 0 && (
            <div style={{ marginTop: 18 }}>
              <div className={styles.formLabel} style={{ marginBottom: 8 }}>
                Report IDs in Cluster ({hotspot.report_ids.length})
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {hotspot.report_ids.map((rid) => (
                  <span
                    key={rid}
                    className={`${styles.badge} ${styles.badgeUser}`}
                    style={{ fontFamily: 'monospace', fontSize: '0.65rem' }}
                  >
                    {rid.slice(0, 8)}…
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className={styles.modalFooter}>
          <button className={`${styles.btn} ${styles.btnGhost}`} onClick={onClose}>Close</button>
        </div>
      </div>
    </div>

    {/* Reporter profile popup — layered above the modal */}
    {profileReporter && (
      <ReporterProfileModal
        reporter={profileReporter}
        onClose={() => setProfileReporter(null)}
      />
    )}
    </>
  );
}

// ── Hotspot Card ───────────────────────────────────────────────────────────

function HotspotCard({ h, rank, onClick }: { h: Hotspot; rank: number; onClick: () => void }) {
  const sevColor = SEVERITY_COLOR[h.worst_severity] || '#9ca3af';
  const sevBg = SEVERITY_BG[h.worst_severity] || 'rgba(156,163,175,0.1)';
  const location = h.address || `${h.latitude.toFixed(4)}, ${h.longitude.toFixed(4)}`;
  const subLocation = [h.city, h.state].filter(Boolean).join(', ');

  return (
    <div
      className={styles.card}
      onClick={onClick}
      style={{
        cursor: 'pointer',
        position: 'relative',
        overflow: 'hidden',
        borderTop: `2px solid ${sevColor}`,
        transition: 'border-color 0.15s, transform 0.15s, box-shadow 0.15s',
      }}
    >
      {/* Rank badge */}
      <div style={{
        position: 'absolute', top: 12, right: 12,
        width: 28, height: 28, borderRadius: '50%',
        background: rank <= 3 ? sevBg : 'rgba(255,255,255,0.04)',
        border: `1px solid ${rank <= 3 ? sevColor + '55' : 'var(--col-border)'}`,
        color: rank <= 3 ? sevColor : 'var(--col-text-dim)',
        fontSize: '0.7rem', fontWeight: 800,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        #{rank}
      </div>

      {/* Thumbnail strip */}
      {h.thumbnail_url && (
        <div style={{ height: 100, margin: '-18px -18px 14px', overflow: 'hidden' }}>
          <img
            src={h.thumbnail_url}
            alt={location}
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', opacity: 0.85 }}
          />
        </div>
      )}

      <div className={styles.cardHeader} style={{ paddingRight: 36 }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontWeight: 700, fontSize: '0.88rem', marginBottom: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {location}
          </div>
          {subLocation && (
            <div style={{ fontSize: '0.72rem', color: 'var(--col-text-muted)' }}>{subLocation}</div>
          )}
        </div>
      </div>

      <div className={styles.cardBody}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
          {severityBadge(h.worst_severity)}
          <span style={{ fontSize: '0.72rem', color: 'var(--col-text-muted)' }}>
            {h.dominant_class}
          </span>
        </div>

        {/* Stats */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6, marginBottom: 8 }}>
          {[
            { n: h.report_count, label: 'Reports', color: sevColor },
            { n: h.total_objects, label: 'Objects', color: '#60a5fa' },
            { n: Object.keys(h.class_breakdown).length, label: 'Classes', color: '#a78bfa' },
          ].map((s) => (
            <div key={s.label} style={{ textAlign: 'center', padding: '6px 4px', background: 'rgba(255,255,255,0.03)', borderRadius: 'var(--r-sm)' }}>
              <div style={{ fontSize: '1rem', fontWeight: 800, color: s.color, lineHeight: 1 }}>{s.n}</div>
              <div style={{ fontSize: '0.58rem', color: 'var(--col-text-dim)', marginTop: 2, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{s.label}</div>
            </div>
          ))}
        </div>

        {/* Class breakdown mini bars */}
        {Object.keys(h.class_breakdown).length > 0 && (
          <div style={{ display: 'flex', gap: 3, height: 4, borderRadius: 2, overflow: 'hidden', marginBottom: 8 }}>
            {Object.entries(h.class_breakdown)
              .sort(([, a], [, b]) => b - a)
              .map(([cls, count], i) => {
                const total = Object.values(h.class_breakdown).reduce((a, b) => a + b, 0);
                const colors = ['#60a5fa', '#a78bfa', '#34d399'];
                return (
                  <div
                    key={cls}
                    title={`${cls}: ${count}`}
                    style={{ flex: count / total, background: colors[i % colors.length], minWidth: 2 }}
                  />
                );
              })}
          </div>
        )}

        {h.latest_report && (
          <div style={{ fontSize: '0.7rem', color: 'var(--col-text-dim)' }}>
            Latest: {timeAgo(h.latest_report)}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────

export default function AdminHotspotsPage() {
  const [hotspots, setHotspots] = useState<Hotspot[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<Hotspot | null>(null);
  const [severityFilter, setSeverityFilter] = useState('');

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const qs = new URLSearchParams({ limit: '500' });
      if (severityFilter) qs.set('severity', severityFilter);
      const [hRes, sRes] = await Promise.all([
        fetch(`/api/hotspots/?${qs}`, { credentials: 'include' }),
        fetch('/api/hotspots/summary', { credentials: 'include' }),
      ]);
      if (!hRes.ok) throw new Error(`Hotspots: ${hRes.status} ${hRes.statusText}`);
      if (!sRes.ok) throw new Error(`Summary: ${sRes.status} ${sRes.statusText}`);
      const hData = await hRes.json();
      const sData = await sRes.json();
      setHotspots(hData.hotspots || []);
      setSummary(sData);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load hotspots');
    } finally {
      setLoading(false);
    }
  }, [severityFilter]);

  useEffect(() => { load(); }, [load]);

  const criticalCount = hotspots.filter((h) => h.worst_severity === 'critical').length;
  const highCount = hotspots.filter((h) => h.worst_severity === 'high').length;

  return (
    <div>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Pollution Hotspots</h1>
        <p className={styles.pageSubtitle}>
          Clustered waste report areas ranked by severity — only approved reports are included
        </p>
      </div>

      {error && <div className={styles.error}>{error}</div>}

      {/* KPI Grid */}
      <div className={styles.kpiGrid} style={{ marginBottom: 24 }}>
        <div className={styles.kpiCard}>
          <div className={styles.kpiLabel}>Approved Reports</div>
          <div className={styles.kpiValue}>{summary?.total_reports ?? '—'}</div>
          {summary && summary.all_reports !== summary.total_reports && (
            <div className={styles.kpiValueSmall}>{summary.all_reports} total incl. pending</div>
          )}
        </div>
        <div className={styles.kpiCard}>
          <div className={styles.kpiLabel}>Critical Reports</div>
          <div className={styles.kpiValue} style={{ color: '#ef4444' }}>{summary?.critical_count ?? '—'}</div>
        </div>
        <div className={styles.kpiCard}>
          <div className={styles.kpiLabel}>High Severity</div>
          <div className={styles.kpiValue} style={{ color: '#f97316' }}>{summary?.high_count ?? '—'}</div>
        </div>
        <div className={styles.kpiCard}>
          <div className={styles.kpiLabel}>Hotspot Clusters</div>
          <div className={styles.kpiValue} style={{ color: '#3b82f6' }}>
            {loading ? '—' : hotspots.length}
          </div>
          {!loading && (criticalCount > 0 || highCount > 0) && (
            <div className={styles.kpiValueSmall} style={{ color: '#f97316' }}>
              {criticalCount > 0 ? `${criticalCount} critical` : ''}{criticalCount > 0 && highCount > 0 ? ', ' : ''}{highCount > 0 ? `${highCount} high` : ''}
            </div>
          )}
        </div>
        {summary && Object.keys(summary.class_breakdown).length > 0 && (
          <div className={styles.kpiCard}>
            <div className={styles.kpiLabel}>Top Waste Type</div>
            <div className={styles.kpiValue} style={{ fontSize: '1rem', letterSpacing: '-0.01em' }}>
              {Object.entries(summary.class_breakdown).sort(([, a], [, b]) => b - a)[0]?.[0] ?? '—'}
            </div>
            <div className={styles.kpiValueSmall}>
              {Object.entries(summary.class_breakdown).sort(([, a], [, b]) => b - a)[0]?.[1]} detections
            </div>
          </div>
        )}
      </div>

      {/* Severity filter */}
      <div className={styles.filterTabs}>
        {SEVERITY_TABS.map((tab) => (
          <button
            key={tab.value}
            className={`${styles.filterTab} ${severityFilter === tab.value ? styles.filterTabActive : ''}`}
            onClick={() => setSeverityFilter(tab.value)}
          >
            {tab.label}
          </button>
        ))}
        <button
          className={`${styles.filterTab}`}
          style={{ marginLeft: 'auto', color: 'var(--col-text-dim)', fontSize: '0.72rem' }}
          onClick={load}
        >
          ↺ Refresh
        </button>
      </div>

      {loading ? (
        <div className={styles.loading}>
          <div className={styles.spinner} />
          <span>Calculating hotspots…</span>
        </div>
      ) : hotspots.length === 0 ? (
        <div className={styles.empty}>
          <div className={styles.emptyIcon}>
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1">
              <circle cx="12" cy="12" r="10" />
              <path d="M12 8v4M12 16h.01" />
            </svg>
          </div>
          <div className={styles.emptyTitle}>No hotspots found</div>
          <div className={styles.emptyText}>
            {severityFilter
              ? `No ${severityFilter} severity hotspots found. Try a different filter.`
              : 'Hotspots appear when approved reports cluster in nearby locations.'}
          </div>
        </div>
      ) : (
        <>
          <div style={{ fontSize: '0.75rem', color: 'var(--col-text-muted)', marginBottom: 14 }}>
            {hotspots.length} cluster{hotspots.length !== 1 ? 's' : ''} found
            {severityFilter && ` · filtered by ${severityFilter}`}
            {' · sorted by report density'}
          </div>
          <div className={styles.cardGrid}>
            {hotspots.map((h, i) => (
              <HotspotCard
                key={h.id}
                h={h}
                rank={i + 1}
                onClick={() => setSelected(h)}
              />
            ))}
          </div>
        </>
      )}

      {selected && (
        <HotspotModal hotspot={selected} onClose={() => setSelected(null)} />
      )}
    </div>
  );
}
