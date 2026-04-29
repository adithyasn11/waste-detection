'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import dynamic from 'next/dynamic';
import { fmtDate as istFmtDate } from '@/lib/date-utils';

const API_URL = '/api';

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
  latest_report: string | null;
  thumbnail_url: string | null;
}

interface Summary {
  total_reports: number;
  critical_count: number;
  high_count: number;
  class_breakdown: Record<string, number>;
}

const CLASS_LABELS: Record<string, string> = {
  general_waste: 'General Waste',
  plastic_bag: 'Plastic Bag',
  plastic_bottle: 'Plastic Bottle',
};

const CLASS_COLORS: Record<string, string> = {
  general_waste: '#f59e0b',
  plastic_bag: '#ef4444',
  plastic_bottle: '#3b82f6',
};

const SEVERITY_COLOR: Record<string, string> = {
  critical: '#f87171',
  high: '#fb923c',
  medium: '#fbbf24',
  low: '#4ade80',
};

const SEVERITY_FILTERS = ['all', 'critical', 'high', 'medium', 'low'] as const;

// Dynamic map — SSR disabled (Leaflet needs window)
const HotspotClusterMap = dynamic(() => import('./HotspotClusterMap'), {
  ssr: false,
  loading: () => (
    <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0a0810' }}>
      <span style={{ color: 'rgba(255,255,255,0.3)', fontSize: '0.8rem' }}>Loading map…</span>
    </div>
  ),
});

/* ──────────── Detail Modal ──────────── */
function HotspotDetailModal({
  hotspot,
  allHotspots,
  onClose,
}: {
  hotspot: Hotspot;
  allHotspots: Hotspot[];
  onClose: () => void;
}) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const sevColor = SEVERITY_COLOR[hotspot.worst_severity] || '#888';

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  const totalBreakdown = Object.values(hotspot.class_breakdown).reduce((a, b) => a + b, 0);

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
        width: '100%', maxWidth: 1080,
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
          display: 'flex', alignItems: 'center', gap: 14,
          padding: '16px 22px',
          borderBottom: '1px solid #1e1a24',
          flexShrink: 0,
        }}>
          {/* Severity icon */}
          <div style={{
            width: 36, height: 36, borderRadius: 8, flexShrink: 0,
            background: `${sevColor}18`, border: `1px solid ${sevColor}40`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={sevColor} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/>
            </svg>
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'rgba(255,255,255,0.85)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {hotspot.address || hotspot.city || `${hotspot.latitude.toFixed(4)}, ${hotspot.longitude.toFixed(4)}`}
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
              <span style={{ padding: '2px 9px', borderRadius: 20, fontSize: '0.62rem', fontWeight: 700, textTransform: 'capitalize', background: `${sevColor}20`, color: sevColor, border: `1px solid ${sevColor}40` }}>
                {hotspot.worst_severity}
              </span>
              <span style={{ fontSize: '0.68rem', color: 'rgba(255,255,255,0.35)', fontFamily: 'monospace', alignSelf: 'center' }}>
                {hotspot.latitude.toFixed(6)}, {hotspot.longitude.toFixed(6)}
              </span>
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

        {/* Modal Body */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))', flex: 1, overflow: 'hidden', minHeight: 0 }}>

          {/* Left — details */}
          <div style={{ overflowY: 'auto', padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: 18, borderRight: '1px solid #1e1a24' }}>

            {/* Thumbnail */}
            {hotspot.thumbnail_url && (
              <div style={{ borderRadius: 10, overflow: 'hidden', border: '1px solid #2a2530' }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={hotspot.thumbnail_url} alt="Hotspot" style={{ width: '100%', maxHeight: 220, objectFit: 'cover', display: 'block' }} />
              </div>
            )}

            {/* Stat tiles */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(100px, 1fr))', gap: 10 }}>
              {[
                { label: 'Reports', value: hotspot.report_count },
                { label: 'Objects', value: hotspot.total_objects },
                { label: 'Severity', value: hotspot.worst_severity },
              ].map(({ label, value }) => (
                <div key={label} style={{
                  background: 'rgba(255,255,255,0.03)', border: '1px solid #1e1a24', borderRadius: 8,
                  padding: '12px 14px', textAlign: 'center',
                }}>
                  <div style={{ fontSize: '1.1rem', fontWeight: 700, color: label === 'Severity' ? sevColor : 'rgba(255,255,255,0.85)', marginBottom: 3, textTransform: 'capitalize' }}>{value}</div>
                  <div style={{ fontSize: '0.62rem', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'rgba(255,255,255,0.3)' }}>{label}</div>
                </div>
              ))}
            </div>

            {/* Class breakdown */}
            {Object.keys(hotspot.class_breakdown).length > 0 && (
              <div>
                <div style={{ fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'rgba(255,255,255,0.3)', marginBottom: 10 }}>Waste Class Breakdown</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {Object.entries(hotspot.class_breakdown).sort((a, b) => b[1] - a[1]).map(([cls, count]) => {
                    const color = CLASS_COLORS[cls] || '#C9A96E';
                    const pct = totalBreakdown > 0 ? Math.round((count / totalBreakdown) * 100) : 0;
                    return (
                      <div key={cls}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ width: 8, height: 8, borderRadius: '50%', background: color, display: 'inline-block', flexShrink: 0 }} />
                            <span style={{ fontSize: '0.78rem', color: 'rgba(255,255,255,0.65)' }}>{CLASS_LABELS[cls] || cls.replace(/_/g, ' ')}</span>
                          </div>
                          <span style={{ fontSize: '0.75rem', fontWeight: 700, color }}>×{count} <span style={{ color: 'rgba(255,255,255,0.3)', fontWeight: 400 }}>({pct}%)</span></span>
                        </div>
                        <div style={{ height: 5, background: 'rgba(255,255,255,0.06)', borderRadius: 99, overflow: 'hidden' }}>
                          <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: 99, transition: 'width 0.4s ease' }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Location info */}
            <div style={{ padding: '14px 16px', background: 'rgba(255,255,255,0.02)', border: '1px solid #1e1a24', borderRadius: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {hotspot.address && (
                <div>
                  <div style={{ fontSize: '0.62rem', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'rgba(255,255,255,0.28)', marginBottom: 2 }}>Address</div>
                  <div style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.65)' }}>{hotspot.address}</div>
                </div>
              )}
              {hotspot.city && (
                <div>
                  <div style={{ fontSize: '0.62rem', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'rgba(255,255,255,0.28)', marginBottom: 2 }}>City / State</div>
                  <div style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.65)' }}>{[hotspot.city, hotspot.state].filter(Boolean).join(', ')}</div>
                </div>
              )}
              {hotspot.latest_report && (
                <div>
                  <div style={{ fontSize: '0.62rem', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'rgba(255,255,255,0.28)', marginBottom: 2 }}>Latest Report</div>
                  <div style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.65)' }}>{istFmtDate(hotspot.latest_report)}</div>
                </div>
              )}
              <div>
                <div style={{ fontSize: '0.62rem', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'rgba(255,255,255,0.28)', marginBottom: 2 }}>GPS</div>
                <div style={{ fontSize: '0.76rem', fontFamily: 'monospace', color: 'rgba(255,255,255,0.45)' }}>{hotspot.latitude.toFixed(6)}, {hotspot.longitude.toFixed(6)}</div>
              </div>
            </div>
          </div>

          {/* Right — map */}
          <div style={{ position: 'relative', background: '#0a0810', display: 'flex', flexDirection: 'column' }}>
            <div style={{
              position: 'absolute', top: 14, left: 14, zIndex: 10,
              background: 'rgba(13,11,15,0.92)', border: '1px solid #2a2530', borderRadius: 8,
              padding: '8px 12px', display: 'flex', alignItems: 'center', gap: 8,
            }}>
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke={sevColor} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/>
              </svg>
              <span style={{ fontSize: '0.7rem', color: 'rgba(255,255,255,0.65)', fontWeight: 600 }}>
                {allHotspots.length} hotspot{allHotspots.length !== 1 ? 's' : ''} shown
              </span>
            </div>
            <div style={{ flex: 1, minHeight: 0 }}>
              <HotspotClusterMap
                focusedHotspot={hotspot}
                allHotspots={allHotspots}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ──────────── Hotspot Card ──────────── */
function HotspotCard({ hotspot, onClick }: { hotspot: Hotspot; onClick: () => void }) {
  const [hovered, setHovered] = useState(false);
  const sevColor = SEVERITY_COLOR[hotspot.worst_severity] || '#888';
  const dominantColor = CLASS_COLORS[hotspot.dominant_class] || '#C9A96E';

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
      {/* Thumbnail or placeholder */}
      <div style={{ position: 'relative', width: '100%', paddingBottom: '52%', background: '#0a0810', flexShrink: 0 }}>
        <div style={{ position: 'absolute', inset: 0 }}>
          {hotspot.thumbnail_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={hotspot.thumbnail_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', opacity: hovered ? 1 : 0.8, transition: 'opacity 0.2s' }} />
          ) : (
            <div style={{
              width: '100%', height: '100%',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: `linear-gradient(135deg, ${sevColor}08 0%, transparent 70%)`,
            }}>
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke={sevColor} strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.25 }}>
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/>
              </svg>
            </div>
          )}

          {/* Report count badge */}
          <div style={{
            position: 'absolute', top: 8, left: 8,
            background: 'rgba(0,0,0,0.72)', borderRadius: 6,
            padding: '3px 9px', fontSize: '0.62rem', fontWeight: 700,
            color: '#fff', display: 'flex', alignItems: 'center', gap: 5,
          }}>
            <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/>
            </svg>
            {hotspot.report_count} report{hotspot.report_count !== 1 ? 's' : ''}
          </div>

          {/* Severity dot */}
          <div style={{
            position: 'absolute', top: 8, right: 8,
            width: 10, height: 10, borderRadius: '50%',
            background: sevColor, boxShadow: `0 0 7px ${sevColor}`,
          }} />

          {/* Hover CTA */}
          {hovered && (
            <div style={{
              position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: 'rgba(201,169,110,0.05)',
            }}>
              <div style={{
                background: 'rgba(13,11,15,0.88)', border: '1px solid rgba(201,169,110,0.3)',
                borderRadius: 8, padding: '6px 14px',
                fontSize: '0.72rem', fontWeight: 600, color: '#C9A96E',
                display: 'flex', alignItems: 'center', gap: 6,
              }}>
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>
                </svg>
                View Details + Map
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Card body */}
      <div style={{ padding: '14px 16px', flex: 1, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {/* Address + severity */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
          <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'rgba(255,255,255,0.8)', lineHeight: 1.35, flex: 1, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
            {hotspot.address || hotspot.city || `${hotspot.latitude.toFixed(4)}, ${hotspot.longitude.toFixed(4)}`}
          </div>
          <span style={{
            padding: '2px 9px', borderRadius: 20, fontSize: '0.61rem', fontWeight: 700, textTransform: 'capitalize', flexShrink: 0,
            background: `${sevColor}18`, color: sevColor, border: `1px solid ${sevColor}35`,
          }}>{hotspot.worst_severity}</span>
        </div>

        {/* Stats */}
        <div style={{ display: 'flex', gap: 14, fontSize: '0.75rem', color: 'rgba(255,255,255,0.38)' }}>
          <span><span style={{ fontWeight: 600, color: 'rgba(255,255,255,0.7)' }}>{hotspot.report_count}</span> reports</span>
          <span><span style={{ fontWeight: 600, color: 'rgba(255,255,255,0.7)' }}>{hotspot.total_objects}</span> objects</span>
        </div>

        {/* Class breakdown pills */}
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
          {Object.entries(hotspot.class_breakdown).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([cls, count]) => {
            const col = CLASS_COLORS[cls] || '#C9A96E';
            return (
              <span key={cls} style={{
                padding: '2px 8px', borderRadius: 20, fontSize: '0.62rem',
                background: `${col}14`, color: col, border: `1px solid ${col}30`,
                display: 'flex', alignItems: 'center', gap: 4,
              }}>
                <span style={{ width: 5, height: 5, borderRadius: '50%', background: col, display: 'inline-block' }} />
                {CLASS_LABELS[cls] || cls.replace(/_/g, ' ')} ×{count}
              </span>
            );
          })}
        </div>

        {/* Footer */}
        <div style={{ marginTop: 'auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8, borderTop: '1px solid #1e1a24' }}>
          <span style={{ fontSize: '0.65rem', color: 'rgba(255,255,255,0.28)', fontFamily: 'monospace' }}>
            {hotspot.latest_report ? istFmtDate(hotspot.latest_report) : '—'}
          </span>
          <span style={{ fontSize: '0.65rem', color: dominantColor, fontWeight: 600 }}>
            {CLASS_LABELS[hotspot.dominant_class] || hotspot.dominant_class?.replace(/_/g, ' ')}
          </span>
        </div>
      </div>
    </div>
  );
}

/* ──────────── Page ──────────── */
export default function HotspotsPage() {
  const [hotspots, setHotspots] = useState<Hotspot[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>('all');
  const [selected, setSelected] = useState<Hotspot | null>(null);

  const fetchData = useCallback(async (severity?: string) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: '50', offset: '0' });
      if (severity && severity !== 'all') params.set('severity', severity);

      const [hotspotsRes, summaryRes] = await Promise.all([
        fetch(`${API_URL}/hotspots?${params}`, { credentials: 'include' }),
        fetch(`${API_URL}/hotspots/summary`, { credentials: 'include' }),
      ]);

      if (hotspotsRes.status === 403 || summaryRes.status === 403) {
        setError('Access denied. Reporter or Admin role required.');
        return;
      }
      if (!hotspotsRes.ok) throw new Error(`Failed to load hotspots: ${hotspotsRes.status}`);
      if (!summaryRes.ok) throw new Error(`Failed to load summary: ${summaryRes.status}`);

      const hData = await hotspotsRes.json();
      const sData = await summaryRes.json();
      setHotspots(hData.hotspots || []);
      setSummary(sData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load hotspots');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(filter); }, [filter, fetchData]);

  return (
    <div style={{ width: '100%', padding: 'clamp(24px, 3vw, 40px)', paddingBottom: 60, boxSizing: 'border-box' }}>

      {/* Header */}
      <div style={{ marginBottom: 32, paddingBottom: 24, borderBottom: '1px solid #1e1a24', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: 'clamp(1.5rem, 2.5vw, 2rem)', fontWeight: 700, color: 'rgba(255,255,255,0.9)', letterSpacing: '-0.02em', margin: '0 0 6px' }}>
            Pollution Hotspots
          </h1>
          <p style={{ fontSize: '0.88rem', color: 'rgba(255,255,255,0.38)', margin: 0 }}>
            Clustered waste reports identifying high-pollution areas. Click any hotspot for full details and map.
          </p>
        </div>
        <span style={{
          display: 'inline-flex', alignItems: 'center', gap: 6,
          padding: '6px 14px', background: 'rgba(201,169,110,0.06)', border: '1px solid rgba(201,169,110,0.2)',
          borderRadius: 100, fontSize: '0.72rem', fontWeight: 600, color: '#C9A96E',
          letterSpacing: '0.06em', textTransform: 'uppercase', whiteSpace: 'nowrap', alignSelf: 'flex-start',
        }}>
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/>
          </svg>
          Hotspot Analysis
        </span>
      </div>

      {/* Summary stat tiles */}
      {summary && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 14, marginBottom: 28 }}>
          {[
            { label: 'Total Reports', value: summary.total_reports, color: '#C9A96E' },
            { label: 'Critical', value: summary.critical_count, color: '#f87171' },
            { label: 'High Severity', value: summary.high_count, color: '#fb923c' },
            { label: 'Hotspot Zones', value: hotspots.length, color: '#a78bfa' },
          ].map(({ label, value, color }) => (
            <div key={label} style={{
              background: '#0D0B0F', border: '1px solid #1e1a24', borderRadius: 10,
              padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 4,
            }}>
              <span style={{ fontSize: '1.6rem', fontWeight: 700, color, lineHeight: 1 }}>{value}</span>
              <span style={{ fontSize: '0.65rem', color: 'rgba(255,255,255,0.3)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>{label}</span>
            </div>
          ))}
        </div>
      )}

      {/* Severity filter */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 24, flexWrap: 'wrap' }}>
        {SEVERITY_FILTERS.map((f) => {
          const active = filter === f;
          const col = f === 'all' ? '#C9A96E' : SEVERITY_COLOR[f];
          return (
            <button
              key={f}
              onClick={() => setFilter(f)}
              style={{
                padding: '6px 16px', borderRadius: 100, cursor: 'pointer',
                fontSize: '0.78rem', fontWeight: active ? 700 : 500,
                border: `1px solid ${active ? col : '#2a2530'}`,
                background: active ? `${col}18` : 'transparent',
                color: active ? col : 'rgba(255,255,255,0.38)',
                transition: 'all 0.15s',
                textTransform: 'capitalize',
              }}
            >
              {f === 'all' ? 'All' : f}
            </button>
          );
        })}
      </div>

      {/* Loading */}
      {loading && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'rgba(255,255,255,0.35)', fontSize: '0.85rem', padding: '40px 0' }}>
          <style>{`@keyframes rSpin { to { transform: rotate(360deg); } }`}</style>
          <div style={{ width: 16, height: 16, border: '2px solid rgba(201,169,110,0.15)', borderTopColor: '#C9A96E', borderRadius: '50%', animation: 'rSpin 0.7s linear infinite' }} />
          Loading hotspots…
        </div>
      )}

      {/* Error */}
      {error && (
        <div style={{ padding: '14px 18px', background: 'rgba(220,38,38,0.09)', border: '1px solid rgba(220,38,38,0.2)', borderRadius: 8, color: '#f87171', fontSize: '0.83rem' }}>
          {error}
        </div>
      )}

      {/* Empty */}
      {!loading && !error && hotspots.length === 0 && (
        <div style={{ textAlign: 'center', padding: '80px 24px', color: 'rgba(255,255,255,0.25)' }}>
          <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round" style={{ margin: '0 auto 16px', display: 'block', opacity: 0.2 }}>
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/>
          </svg>
          <p style={{ fontSize: '0.9rem', fontWeight: 600, color: 'rgba(255,255,255,0.5)', marginBottom: 4 }}>No hotspots found</p>
          <p style={{ fontSize: '0.8rem' }}>{filter !== 'all' ? `No "${filter}" severity hotspots. Try a different filter.` : 'Hotspots appear when approved reports are clustered by location.'}</p>
        </div>
      )}

      {/* Grid */}
      {!loading && !error && hotspots.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(260px, 100%), 1fr))', gap: 20 }}>
          {hotspots.map((h) => (
            <HotspotCard key={h.id} hotspot={h} onClick={() => setSelected(h)} />
          ))}
        </div>
      )}

      {/* Detail modal */}
      {selected && (
        <HotspotDetailModal
          hotspot={selected}
          allHotspots={hotspots}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}
