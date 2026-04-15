'use client';

import { useState, useEffect, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { getCsrfToken } from '@/lib/auth-utils';
import styles from './watch-zones.module.css';

const API_URL = '/api';

const MapPicker = dynamic(() => import('./MapPicker'), {
  ssr: false,
  loading: () => (
    <div style={{ height: 300, background: 'rgba(255,255,255,0.03)', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--col-text-muted)', fontSize: '0.82rem' }}>
      Loading map…
    </div>
  ),
});
const MiniMap = dynamic(() => import('./MiniMap'), {
  ssr: false,
  loading: () => <div style={{ height: 160, background: 'rgba(255,255,255,0.03)' }} />,
});
const ZoneReportsMap = dynamic(() => import('./ZoneReportsMap'), {
  ssr: false,
  loading: () => <div style={{ height: 280, background: 'rgba(255,255,255,0.03)' }} />,
});

// ── Types ─────────────────────────────────────────────────────────────────────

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

interface Detection {
  class_name: string;
  confidence: number;
}

interface ReporterProfile {
  id: string;
  full_name: string | null;
  email: string | null;
  avatar_url: string | null;
  trust_tier: string | null;
  trust_points: number | null;
  reporter_verified: boolean;
  organisation: string | null;
}

interface ZoneReport {
  id: string;
  severity: string;
  city: string | null;
  address: string | null;
  state: string | null;
  country: string | null;
  created_at: string;
  image_url: string | null;
  latitude: number;
  longitude: number;
  description: string | null;
  estimated_waste_kg: number | null;
  total_objects: number | null;
  primary_class: string | null;
  avg_confidence: number | null;
  reporter_id: string | null;
  reporter: ReporterProfile | null;
  detections: Detection[];
}

interface ZoneStats {
  total_reports: number;
  severity_breakdown: Record<string, number>;
  class_breakdown: Record<string, number>;
  total_objects: number;
  unique_reporters: number;
  oldest_report: string | null;
  newest_report: string | null;
}

interface FormState {
  name: string;
  radius_meters: string;
  notes: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatDate(d: string | null) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function timeAgo(d: string) {
  const diff = Date.now() - new Date(d).getTime();
  const days = Math.floor(diff / 86_400_000);
  if (days === 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 30) return `${days}d ago`;
  return `${Math.floor(days / 30)}mo ago`;
}

function radiusLabel(m: number) {
  return m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`;
}

function initials(name: string | null) {
  if (!name) return '?';
  return name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
}

const SEV_COLOR: Record<string, string> = {
  critical: '#ef4444',
  high: '#f97316',
  medium: '#f59e0b',
  low: '#22c55e',
};

const SEV_BG: Record<string, string> = {
  critical: 'rgba(239,68,68,0.12)',
  high: 'rgba(249,115,22,0.12)',
  medium: 'rgba(245,158,11,0.12)',
  low: 'rgba(34,197,94,0.12)',
};

const CLASS_COLOR: Record<string, string> = {
  'General Waste': '#6366f1',
  'Plastic Bag': '#06b6d4',
  'Plastic Bottle': '#8b5cf6',
};

// ── Report detail modal ───────────────────────────────────────────────────────

function ReportDetailModal({ report, onClose }: { report: ZoneReport; onClose: () => void }) {
  const locationStr = [report.address, report.city, report.state, report.country].filter(Boolean).join(', ');
  const r = report.reporter;

  return (
    <div
      className={styles.overlay}
      style={{ zIndex: 10100 }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className={styles.reportModal}>
        {report.image_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={report.image_url} alt="Report" className={styles.reportModalImg} />
        )}
        {!report.image_url && (
          <div style={{ height: 80, background: 'rgba(255,255,255,0.03)', borderRadius: '13px 13px 0 0', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--col-text-muted)', fontSize: '0.8rem' }}>
            No image
          </div>
        )}

        <div className={styles.reportModalBody}>
          {/* Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
            <div>
              <div className={styles.reportModalTitle}>{locationStr || 'Unknown location'}</div>
              <div style={{ marginTop: 6, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <span
                  className={styles.sevBadge}
                  style={{ background: SEV_BG[report.severity], color: SEV_COLOR[report.severity] }}
                >
                  {report.severity}
                </span>
                <span style={{ fontSize: '0.78rem', color: 'var(--col-text-muted)' }}>{formatDate(report.created_at)} · {timeAgo(report.created_at)}</span>
              </div>
            </div>
            <button className={styles.btnIcon} onClick={onClose} style={{ flexShrink: 0 }}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>

          {/* Quick stats */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
            {[
              { label: 'Objects', value: report.total_objects ?? '—' },
              { label: 'Est. Waste', value: report.estimated_waste_kg ? `${report.estimated_waste_kg} kg` : '—' },
              { label: 'Confidence', value: report.avg_confidence ? `${(report.avg_confidence * 100).toFixed(0)}%` : '—' },
            ].map(({ label, value }) => (
              <div key={label} className={styles.statCard} style={{ padding: '10px 12px' }}>
                <span className={styles.statValue} style={{ fontSize: '1rem' }}>{value}</span>
                <span className={styles.statLabel}>{label}</span>
              </div>
            ))}
          </div>

          {/* Detections */}
          {report.detections && report.detections.length > 0 && (
            <div>
              <div className={styles.modalSectionTitle} style={{ marginBottom: 8 }}>Detected Waste</div>
              <div className={styles.detectionPills}>
                {report.detections.map((d, i) => (
                  <span key={i} className={styles.detectionPill}>
                    {d.class_name.replace(/_/g, ' ')} · {(d.confidence * 100).toFixed(0)}%
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Description */}
          {report.description && (
            <div>
              <div className={styles.modalSectionTitle} style={{ marginBottom: 6 }}>Description</div>
              <div className={styles.reportDescription}>{report.description}</div>
            </div>
          )}

          {/* Reporter */}
          {r && (
            <div>
              <div className={styles.modalSectionTitle} style={{ marginBottom: 8 }}>Submitted by</div>
              <div className={styles.reporterCard}>
                {r.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r.avatar_url} alt={r.full_name || ''} className={styles.reporterAvatar} style={{ display: 'block' }} />
                ) : (
                  <div className={styles.reporterAvatar}>{initials(r.full_name)}</div>
                )}
                <div className={styles.reporterInfo}>
                  <div className={styles.reporterName}>
                    {r.full_name || 'Anonymous'}
                    {r.reporter_verified && (
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="#6366f1" style={{ marginLeft: 5, verticalAlign: 'middle' }}>
                        <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
                      </svg>
                    )}
                  </div>
                  <div className={styles.reporterMeta}>
                    {r.trust_tier && <span style={{ textTransform: 'capitalize' }}>{r.trust_tier} tier</span>}
                    {r.trust_points !== null && <span> · {r.trust_points} pts</span>}
                    {r.organisation && <span> · {r.organisation}</span>}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Coordinates */}
          <div className={styles.modalCoords} style={{ fontSize: '0.76rem' }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#6366f1" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/>
            </svg>
            <span className={styles.modalCoordsVal}>{report.latitude.toFixed(6)}, {report.longitude.toFixed(6)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Zone detail modal ─────────────────────────────────────────────────────────

function ZoneModal({
  zone, onClose, onEdit, onDelete, onToggle,
}: {
  zone: WatchZone;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onToggle: () => void;
}) {
  const [reports, setReports] = useState<ZoneReport[]>([]);
  const [stats, setStats] = useState<ZoneStats | null>(null);
  const [dataLoading, setDataLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [selectedReport, setSelectedReport] = useState<ZoneReport | null>(null);

  useEffect(() => {
    fetch(`${API_URL}/watch-zones/${zone.id}/reports`, { credentials: 'include' })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.detail || 'Failed to load reports');
        setReports(d.reports || []);
        setStats(d.stats || null);
      })
      .catch((err) => console.error('[ZoneModal] fetch reports:', err))
      .finally(() => setDataLoading(false));
  }, [zone.id]);

  const reportPins = reports.map((r) => ({
    id: r.id,
    latitude: r.latitude,
    longitude: r.longitude,
    severity: r.severity,
    address: r.address,
    city: r.city,
    created_at: r.created_at,
  }));

  const maxSev = stats ? Math.max(...Object.values(stats.severity_breakdown), 1) : 1;
  const maxCls = stats ? Math.max(...Object.values(stats.class_breakdown), 1) : 1;

  return (
    <>
      <div className={styles.overlay} style={{ zIndex: 9500 }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
        <div className={styles.modal} style={{ maxWidth: 680 }}>
          {/* Interactive map with all report pins */}
          <div className={styles.modalMapWrap} style={{ height: 280 }}>
            <ZoneReportsMap
              lat={zone.latitude}
              lng={zone.longitude}
              radius={zone.radius_meters}
              reports={reportPins}
              onReportClick={(id) => {
                const r = reports.find((r) => r.id === id);
                if (r) setSelectedReport(r);
              }}
              height={280}
            />
          </div>

          <div className={styles.modalBody}>
            {/* Header */}
            <div className={styles.modalHeader}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className={styles.modalTitle}>{zone.name}</div>
                <div className={styles.modalHeaderBadges}>
                  {!zone.is_active && <span className={styles.badgePaused}>Paused</span>}
                  {zone.report_count > 0
                    ? <span className={styles.badgeReports}>{zone.report_count} report{zone.report_count !== 1 ? 's' : ''}</span>
                    : <span className={styles.badgeNone}>No reports yet</span>}
                </div>
              </div>
              <button className={`${styles.btnIcon} ${styles.modalClose}`} onClick={onClose} title="Close">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
            </div>

            {/* Primary stats */}
            <div className={styles.statsGrid}>
              {[
                { label: 'Reports', value: stats?.total_reports ?? zone.report_count, color: stats && stats.total_reports > 0 ? '#f59e0b' : undefined },
                { label: 'Objects detected', value: stats?.total_objects ?? '—' },
                { label: 'Radius', value: radiusLabel(zone.radius_meters) },
                { label: 'Unique reporters', value: stats?.unique_reporters ?? '—' },
                { label: 'First report', value: formatDate(stats?.oldest_report ?? null) },
                { label: 'Latest report', value: formatDate(stats?.newest_report ?? null) },
              ].map(({ label, value, color }) => (
                <div key={label} className={styles.statCard}>
                  <span className={styles.statValue} style={{ fontSize: typeof value === 'string' && value.length > 8 ? '0.88rem' : '1.2rem', color }}>
                    {value}
                  </span>
                  <span className={styles.statLabel}>{label}</span>
                </div>
              ))}
            </div>

            {/* Severity breakdown */}
            {stats && Object.keys(stats.severity_breakdown).length > 0 && (
              <div className={styles.modalSection}>
                <div className={styles.modalSectionTitle}>Severity breakdown</div>
                <div className={styles.breakdownSection}>
                  {(['critical', 'high', 'medium', 'low'] as const)
                    .filter((s) => stats.severity_breakdown[s])
                    .map((s) => (
                      <div key={s} className={styles.breakdownRow}>
                        <span className={styles.breakdownLabel} style={{ color: SEV_COLOR[s] }}>{s}</span>
                        <div className={styles.breakdownBarWrap}>
                          <div
                            className={styles.breakdownBar}
                            style={{ width: `${(stats.severity_breakdown[s] / maxSev) * 100}%`, background: SEV_COLOR[s] }}
                          />
                        </div>
                        <span className={styles.breakdownCount}>{stats.severity_breakdown[s]}</span>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* Class breakdown */}
            {stats && Object.keys(stats.class_breakdown).length > 0 && (
              <div className={styles.modalSection}>
                <div className={styles.modalSectionTitle}>Waste types detected</div>
                <div className={styles.breakdownSection}>
                  {Object.entries(stats.class_breakdown).map(([cls, count]) => (
                    <div key={cls} className={styles.breakdownRow}>
                      <span className={styles.breakdownLabel}>{cls}</span>
                      <div className={styles.breakdownBarWrap}>
                        <div
                          className={styles.breakdownBar}
                          style={{ width: `${(count / maxCls) * 100}%`, background: CLASS_COLOR[cls] ?? '#6366f1' }}
                        />
                      </div>
                      <span className={styles.breakdownCount}>{count}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Coordinates */}
            <div className={styles.modalCoords}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#6366f1" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/>
              </svg>
              <span>Zone centre <span className={styles.modalCoordsVal}>{zone.latitude.toFixed(6)}, {zone.longitude.toFixed(6)}</span></span>
            </div>

            {zone.notes && <div className={styles.modalNotes}>{zone.notes}</div>}

            {/* Reports list */}
            <div className={styles.modalSection}>
              <div className={styles.modalSectionTitle}>
                Reports inside this zone {reports.length > 0 && `(${reports.length})`}
              </div>

              {dataLoading && <div className={styles.reportsLoading}>Loading reports…</div>}
              {!dataLoading && reports.length === 0 && (
                <div className={styles.reportsEmpty}>No approved waste reports found inside this zone yet.</div>
              )}

              {!dataLoading && reports.map((r) => {
                const loc = r.address || r.city || `${r.latitude.toFixed(4)}, ${r.longitude.toFixed(4)}`;
                const sub = [r.city, r.state].filter(Boolean).join(', ');
                return (
                  <div
                    key={r.id}
                    className={`${styles.reportRow} ${styles.reportRowClickable}`}
                    onClick={() => setSelectedReport(r)}
                  >
                    <div className={styles.sevDot} style={{ background: SEV_COLOR[r.severity] ?? '#6b7280' }} />
                    <div className={styles.reportRowText}>
                      <div className={styles.reportRowTitle}>{loc}</div>
                      <div className={styles.reportRowSub}>
                        {sub && <span>{sub} · </span>}
                        <span style={{ textTransform: 'capitalize' }}>{r.severity}</span>
                        {r.reporter && <span> · by {r.reporter.full_name || 'Unknown'}</span>}
                        <span> · {timeAgo(r.created_at)}</span>
                      </div>
                    </div>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, opacity: 0.4 }}>
                      <polyline points="9 18 15 12 9 6"/>
                    </svg>
                  </div>
                );
              })}
            </div>

            {/* Actions */}
            <div className={styles.modalActions}>
              <button className={styles.btnGhost} onClick={() => { onClose(); onEdit(); }} style={{ flex: 1, justifyContent: 'center' }}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/>
                  <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/>
                </svg>
                Edit Zone
              </button>
              <button
                className={styles.btnGhost}
                onClick={() => { onToggle(); onClose(); }}
                style={{ flex: 1, justifyContent: 'center', color: zone.is_active ? '#f59e0b' : '#22c55e', borderColor: zone.is_active ? 'rgba(245,158,11,0.3)' : 'rgba(34,197,94,0.3)' }}
              >
                {zone.is_active
                  ? <><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg> Pause</>
                  : <><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg> Activate</>}
              </button>
              <button className={styles.btnDanger} onClick={() => { if (confirm(`Delete "${zone.name}"?`)) { setDeleting(true); onDelete(); } }} disabled={deleting}>
                {deleting ? <div className={styles.spinnerSm} /> : <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/></svg>}
                Delete
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Nested report detail modal */}
      {selectedReport && (
        <ReportDetailModal report={selectedReport} onClose={() => setSelectedReport(null)} />
      )}
    </>
  );
}

// ── Create / Edit form ────────────────────────────────────────────────────────

function ZoneForm({
  initial, initialLat, initialLng, onSave, onCancel, saving, error, title,
}: {
  initial?: Partial<FormState>;
  initialLat?: number;
  initialLng?: number;
  onSave: (form: FormState, lat: number, lng: number) => void;
  onCancel: () => void;
  saving: boolean;
  error: string;
  title: string;
}) {
  const [form, setForm] = useState<FormState>({
    name: initial?.name ?? '',
    radius_meters: initial?.radius_meters ?? '500',
    notes: initial?.notes ?? '',
  });
  const [pickedLat, setPickedLat] = useState<number | null>(initialLat ?? null);
  const [pickedLng, setPickedLng] = useState<number | null>(initialLng ?? null);

  const set = (k: keyof FormState) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setForm((f) => ({ ...f, [k]: e.target.value }));

  const radiusM = parseFloat(form.radius_meters);
  const radiusValid = !isNaN(radiusM) && radiusM >= 50 && radiusM <= 100_000;
  const canSubmit = pickedLat !== null && pickedLng !== null && form.name.trim() && radiusValid;

  return (
    <div className={styles.formPanel}>
      <div className={styles.formPanelTitle}>{title}</div>

      <div className={styles.formGrid}>
        <div className={styles.formField}>
          <label className={styles.formLabel}>Zone Name</label>
          <input className={styles.formInput} value={form.name} onChange={set('name')} placeholder="e.g. North Park Dump Site" />
        </div>
        <div className={styles.formField}>
          <label className={styles.formLabel}>Radius</label>
          <div className={styles.radiusInputWrap}>
            <input
              className={styles.formInput}
              type="number"
              min={50}
              max={100000}
              step={50}
              value={form.radius_meters}
              onChange={set('radius_meters')}
              placeholder="e.g. 500"
              style={{ flex: 1 }}
            />
            <span className={styles.radiusUnit}>
              {!isNaN(radiusM) && radiusM > 0
                ? radiusM >= 1000 ? `= ${(radiusM / 1000).toFixed(2)} km` : 'metres'
                : 'metres'}
            </span>
          </div>
          {!radiusValid && form.radius_meters && (
            <span style={{ fontSize: '0.72rem', color: '#f87171', marginTop: 4 }}>50 m – 100 km</span>
          )}
        </div>
      </div>

      <div style={{ marginBottom: 8 }}>
        <label className={styles.formLabel}>Pin Location — click the map to set</label>
      </div>
      <div className={styles.mapPickerWrap}>
        <MapPicker lat={pickedLat} lng={pickedLng} radius={radiusValid ? radiusM : 500} onPick={(lat, lng) => { setPickedLat(lat); setPickedLng(lng); }} />
      </div>

      {pickedLat !== null && pickedLng !== null ? (
        <div className={styles.coordsDisplay}>
          <svg className={styles.coordsPin} width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/>
          </svg>
          <span>Pinned at </span>
          <span className={styles.coordsValue}>{pickedLat.toFixed(6)}, {pickedLng.toFixed(6)}</span>
        </div>
      ) : (
        <div className={styles.coordsDisplay} style={{ opacity: 0.55 }}>
          <svg className={styles.coordsPin} width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/>
          </svg>
          Click anywhere on the map to pin your zone location
        </div>
      )}

      <div className={styles.formField} style={{ marginBottom: 16 }}>
        <label className={styles.formLabel}>Notes (optional)</label>
        <textarea className={styles.formInput} style={{ height: 68, resize: 'vertical' }} value={form.notes} onChange={set('notes')} placeholder="Any context about this zone…" />
      </div>

      {error && <div className={styles.formError}>{error}</div>}

      <div className={styles.formActions}>
        <button className={styles.btnGhost} onClick={onCancel} disabled={saving} type="button">Cancel</button>
        <button className={styles.btnPrimary} onClick={() => canSubmit && onSave(form, pickedLat!, pickedLng!)} disabled={saving || !canSubmit} type="button">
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
  const [modalZone, setModalZone] = useState<WatchZone | null>(null);

  const ensureCsrf = useCallback(async () => {
    if (!getCsrfToken()) {
      await fetch(`${API_URL}/auth/csrf`, { credentials: 'include' }).catch(() => {});
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${API_URL}/watch-zones`, { credentials: 'include' });
      if (!res.ok) throw new Error(`Failed to load: ${res.status}`);
      const data = await res.json();
      setZones(data.zones || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load watch zones');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { ensureCsrf(); load(); }, [ensureCsrf, load]);

  const csrf = useCallback(async (): Promise<string> => {
    let token = getCsrfToken();
    if (!token) {
      await fetch(`${API_URL}/auth/csrf`, { credentials: 'include' }).catch(() => {});
      token = getCsrfToken();
    }
    return token || '';
  }, []);

  const handleCreate = async (form: FormState, lat: number, lng: number) => {
    if (!form.name.trim()) { setFormError('Zone name is required'); return; }
    setSaving(true); setFormError('');
    const csrfToken = await csrf();
    try {
      const res = await fetch(`${API_URL}/watch-zones`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
        credentials: 'include',
        body: JSON.stringify({ name: form.name.trim(), latitude: lat, longitude: lng, radius_meters: parseFloat(form.radius_meters), notes: form.notes.trim() || null }),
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

  const handleUpdate = async (form: FormState, _lat: number, _lng: number) => {
    if (!editId) return;
    setSaving(true); setFormError('');
    const csrfToken = await csrf();
    try {
      const res = await fetch(`${API_URL}/watch-zones/${editId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
        credentials: 'include',
        body: JSON.stringify({ name: form.name.trim(), radius_meters: parseFloat(form.radius_meters), notes: form.notes.trim() || null }),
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
    const csrfToken = await csrf();
    try {
      await fetch(`${API_URL}/watch-zones/${zone.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
        credentials: 'include',
        body: JSON.stringify({ is_active: !zone.is_active }),
      });
      await load();
    } catch { /* non-fatal */ }
  };

  const handleDelete = async (id: string) => {
    const csrfToken = await csrf();
    try {
      const res = await fetch(`${API_URL}/watch-zones/${id}`, {
        method: 'DELETE',
        headers: { 'X-CSRF-Token': csrfToken },
        credentials: 'include',
      });
      if (!res.ok) { const d = await res.json(); throw new Error(d.detail || 'Delete failed'); }
      setModalZone(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Delete failed');
    }
  };

  const editZone = zones.find((z) => z.id === editId);

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.headerText}>
          <h1>Watch Zones</h1>
          <p>Pin geographic areas to monitor for waste reports. Click a zone card to see full details and drill into individual reports.</p>
        </div>
        {!showCreate && !editId && (
          <button className={styles.btnPrimary} onClick={() => { setShowCreate(true); setFormError(''); }}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            New Watch Zone
          </button>
        )}
      </div>

      {showCreate && (
        <ZoneForm title="New Watch Zone" onSave={handleCreate} onCancel={() => { setShowCreate(false); setFormError(''); }} saving={saving} error={formError} />
      )}

      {editId && editZone && (
        <ZoneForm
          title={`Editing: ${editZone.name}`}
          initial={{ name: editZone.name, radius_meters: String(editZone.radius_meters), notes: editZone.notes ?? '' }}
          initialLat={editZone.latitude}
          initialLng={editZone.longitude}
          onSave={handleUpdate}
          onCancel={() => { setEditId(null); setFormError(''); }}
          saving={saving}
          error={formError}
        />
      )}

      {loading && (
        <div className={styles.loading}><div className={styles.spinner} /><span>Loading watch zones…</span></div>
      )}

      {!loading && error && <div className={styles.error}>{error}</div>}

      {!loading && !error && zones.length === 0 && !showCreate && (
        <div className={styles.empty}>
          <div className={styles.emptyIcon}>
            <svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>
            </svg>
          </div>
          <p className={styles.emptyTitle}>No watch zones yet</p>
          <p className={styles.emptyDesc}>Pin a location on the map and set a radius.<br />You&apos;ll see live counts of approved waste reports inside.</p>
          <button className={styles.btnPrimary} onClick={() => setShowCreate(true)}>Create your first Watch Zone</button>
        </div>
      )}

      {!loading && !error && zones.length > 0 && !showCreate && !editId && (
        <div className={styles.grid}>
          {zones.map((zone) => (
            <div
              key={zone.id}
              className={`${styles.card} ${!zone.is_active ? styles.cardPaused : ''}`}
              onClick={() => setModalZone(zone)}
            >
              <div className={styles.cardMapWrap}>
                <MiniMap lat={zone.latitude} lng={zone.longitude} radius={zone.radius_meters} />
                <div className={`${styles.cardStatusDot} ${zone.is_active ? styles.dotActive : styles.dotPaused}`} />
              </div>
              <div className={styles.cardBody}>
                <div className={styles.cardName}>{zone.name}</div>
                <div className={styles.cardBadges}>
                  {!zone.is_active && <span className={styles.badgePaused}>Paused</span>}
                  {zone.report_count > 0
                    ? <span className={styles.badgeReports}>{zone.report_count} report{zone.report_count !== 1 ? 's' : ''}</span>
                    : <span className={styles.badgeNone}>No reports yet</span>}
                </div>
                <div className={styles.cardMeta}>
                  <div className={styles.cardMetaRow}>
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} style={{ opacity: 0.5, flexShrink: 0 }}>
                      <circle cx="12" cy="12" r="10"/>
                    </svg>
                    <span className={styles.cardMetaLabel}>Radius </span>
                    <span>{radiusLabel(zone.radius_meters)}</span>
                  </div>
                  <div className={styles.cardMetaRow}>
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} style={{ opacity: 0.5, flexShrink: 0 }}>
                      <rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
                    </svg>
                    <span className={styles.cardMetaLabel}>Created </span>
                    <span>{formatDate(zone.created_at)}</span>
                  </div>
                </div>
                {zone.notes && <p className={styles.cardNotes}>{zone.notes}</p>}
              </div>
            </div>
          ))}
        </div>
      )}

      {modalZone && (
        <ZoneModal
          zone={modalZone}
          onClose={() => setModalZone(null)}
          onEdit={() => { setEditId(modalZone.id); setFormError(''); setShowCreate(false); }}
          onDelete={() => handleDelete(modalZone.id)}
          onToggle={() => handleToggleActive(modalZone)}
        />
      )}
    </div>
  );
}
