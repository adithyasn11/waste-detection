'use client';

import { useEffect, useState, useCallback } from 'react';
import styles from '../admin.module.css';

// ─── Types ────────────────────────────────────────────────────────────────────

interface MonthEntry {
  month: string;
  reports: number;
  cleanups: number;
  users: number;
}

interface CityEntry {
  city: string;
  count: number;
}

interface AnalyticsData {
  total_reports: number;
  total_users: number;
  total_cleanups: number;
  total_campaigns: number;
  completed_cleanups: number;
  total_waste_kg: number;
  plastic_bottles_equivalent: number;
  co2_saved_kg: number;
  waste_data_source: string;
  approval_rate: number;
  total_waste_objects: number;
  severity_breakdown: Record<string, number>;
  status_breakdown: Record<string, number>;
  class_breakdown: Record<string, number>;
  role_breakdown: Record<string, number>;
  report_submitter_breakdown: Record<string, number>;
  cleanup_status_breakdown: Record<string, number>;
  cleanup_priority_breakdown: Record<string, number>;
  campaign_status_breakdown: Record<string, number>;
  monthly_timeline: MonthEntry[];
  top_cities: CityEntry[];
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtMonth(s: string) {
  const [y, m] = s.split('-');
  return new Date(Number(y), Number(m) - 1).toLocaleDateString('en-GB', { month: 'short', year: '2-digit' });
}

function num(n: number) {
  if (n >= 1000) return (n / 1000).toFixed(1) + 'k';
  return String(n);
}

const SPIN = `@keyframes _aspin { to { transform: rotate(360deg); } }`;

// ─── Components ───────────────────────────────────────────────────────────────

function KpiCard({
  label, value, unit, sub, color, icon,
}: {
  label: string; value: string | number; unit?: string; sub?: string; color: string; icon: React.ReactNode;
}) {
  return (
    <div style={{
      background: 'var(--col-card)', border: '1px solid var(--col-border)',
      borderRadius: 10, padding: '18px 20px',
      display: 'flex', flexDirection: 'column', gap: 6,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: '0.67rem', color: 'var(--col-text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700 }}>{label}</span>
        <span style={{ color, opacity: 0.7 }}>{icon}</span>
      </div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 5 }}>
        <span style={{ fontSize: '2rem', fontWeight: 800, color, lineHeight: 1, letterSpacing: '-0.03em' }}>{value}</span>
        {unit && <span style={{ fontSize: '0.8rem', color: 'var(--col-text-muted)', fontWeight: 500 }}>{unit}</span>}
      </div>
      {sub && <span style={{ fontSize: '0.7rem', color: 'var(--col-text-muted)' }}>{sub}</span>}
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ fontSize: '0.67rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.09em', color: 'var(--col-text-muted)', marginBottom: 12 }}>
      {children}
    </div>
  );
}

function Card({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div style={{ background: 'var(--col-card)', border: '1px solid var(--col-border)', borderRadius: 10, padding: '20px 22px', ...style }}>
      {children}
    </div>
  );
}

function BarRow({ label, count, total, color }: { label: string; count: number; total: number; color: string }) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: 5 }}>
        <span style={{ textTransform: 'capitalize', color: 'var(--col-text)' }}>{label.replace(/_/g, ' ')}</span>
        <span style={{ color: 'var(--col-text-muted)' }}><strong style={{ color: 'var(--col-text)' }}>{count.toLocaleString()}</strong> &nbsp;{pct}%</span>
      </div>
      <div style={{ height: 6, background: 'rgba(255,255,255,0.06)', borderRadius: 3 }}>
        <div style={{ height: '100%', width: `${pct}%`, background: color, borderRadius: 3, transition: 'width 0.5s ease' }} />
      </div>
    </div>
  );
}

function MultilineChart({ data }: { data: MonthEntry[] }) {
  const maxR = Math.max(...data.map(d => d.reports), 1);
  const maxC = Math.max(...data.map(d => d.cleanups), 1);
  const maxU = Math.max(...data.map(d => d.users), 1);
  const maxAll = Math.max(maxR, maxC, maxU, 1);

  const H = 100;

  return (
    <Card>
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--col-text)', marginBottom: 4 }}>Monthly Activity</div>
        <div style={{ display: 'flex', gap: 16 }}>
          {[
            { label: 'Reports', color: '#3b82f6' },
            { label: 'Cleanups', color: '#22c55e' },
            { label: 'New Users', color: '#c8a96e' },
          ].map(l => (
            <div key={l.label} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: '0.7rem', color: 'var(--col-text-muted)' }}>
              <div style={{ width: 8, height: 8, borderRadius: 2, background: l.color }} />
              {l.label}
            </div>
          ))}
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: H }}>
        {data.map(d => (
          <div key={d.month} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 1, height: H - 18, width: '100%', justifyContent: 'center' }}>
              {[
                { val: d.reports, color: '#3b82f6' },
                { val: d.cleanups, color: '#22c55e' },
                { val: d.users, color: '#c8a96e' },
              ].map((b, i) => (
                <div
                  key={i}
                  title={`${b.val}`}
                  style={{
                    flex: 1,
                    height: `${Math.max(3, (b.val / maxAll) * (H - 20))}px`,
                    background: b.color,
                    borderRadius: '2px 2px 0 0',
                    opacity: 0.8,
                    transition: 'height 0.4s ease',
                  }}
                />
              ))}
            </div>
            <span style={{ fontSize: '0.55rem', color: 'var(--col-text-dim)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%', textAlign: 'center' }}>
              {fmtMonth(d.month)}
            </span>
          </div>
        ))}
      </div>
    </Card>
  );
}

function DonutSegments({ breakdown, colors, label }: { breakdown: Record<string, number>; colors: Record<string, string>; label: string }) {
  const total = Object.values(breakdown).reduce((a, b) => a + b, 0);
  const entries = Object.entries(breakdown).sort((a, b) => b[1] - a[1]);

  // Simple CSS conic-gradient donut
  let deg = 0;
  const stops: string[] = [];
  entries.forEach(([key, count]) => {
    const pct = total > 0 ? (count / total) * 360 : 0;
    const col = colors[key] || '#94a3b8';
    stops.push(`${col} ${deg}deg ${deg + pct}deg`);
    deg += pct;
  });

  const gradient = `conic-gradient(${stops.join(', ')})`;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
      <div style={{ position: 'relative', flexShrink: 0 }}>
        <div style={{
          width: 80, height: 80, borderRadius: '50%',
          background: total > 0 ? gradient : 'var(--col-border)',
          position: 'relative',
        }}>
          <div style={{
            position: 'absolute', inset: 16, borderRadius: '50%',
            background: 'var(--col-card)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '0.65rem', fontWeight: 700, color: 'var(--col-text-muted)',
          }}>
            {total}
          </div>
        </div>
      </div>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 5 }}>
        {entries.slice(0, 5).map(([key, count]) => (
          <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <div style={{ width: 8, height: 8, borderRadius: 2, flexShrink: 0, background: colors[key] || '#94a3b8' }} />
            <span style={{ fontSize: '0.75rem', color: 'var(--col-text)', textTransform: 'capitalize', flex: 1 }}>{key.replace(/_/g, ' ')}</span>
            <span style={{ fontSize: '0.72rem', color: 'var(--col-text-muted)', fontWeight: 600 }}>{count}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function AdminImpactPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/analytics/overview', { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to load analytics');
      setData(await res.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) {
    return (
      <div style={{ padding: 48, display: 'flex', alignItems: 'center', gap: 10, color: 'var(--col-text-muted)', fontSize: '0.85rem' }}>
        <style>{SPIN}</style>
        <div style={{ width: 16, height: 16, border: '2px solid var(--col-border)', borderTopColor: '#c8a96e', borderRadius: '50%', animation: '_aspin 0.7s linear infinite' }} />
        Crunching the numbers…
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ padding: 40 }}>
        <div style={{ padding: '14px 18px', background: 'rgba(220,38,38,0.09)', border: '1px solid rgba(220,38,38,0.18)', borderRadius: 8, color: '#f87171', fontSize: '0.85rem', marginBottom: 12 }}>
          {error}
        </div>
        <button onClick={load} className={`${styles.btn} ${styles.btnPrimary}`}>Retry</button>
      </div>
    );
  }

  if (!data) return null;

  // Use backend-computed value aggregated across all reports.
  const totalWasteObjects = data.total_waste_objects ?? Object.values(data.class_breakdown).reduce((a, b) => a + b, 0);
  const reportSubmitterBreakdown = data.report_submitter_breakdown || {};

  const severityColors: Record<string, string> = { critical: '#ef4444', high: '#f97316', medium: '#f59e0b', low: '#22c55e' };
  const statusColors: Record<string, string> = {
    approved: '#22c55e',
    verified: '#22c55e',
    in_progress: '#3b82f6',
    cleaned: '#06b6d4',
    completed: '#06b6d4',
    pending: '#f59e0b',
    rejected: '#ef4444',
    flagged: '#a855f7',
    archived: '#64748b',
    unknown: '#94a3b8',
  };
  const cleanupColors: Record<string, string> = { open: '#3b82f6', assigned: '#3b82f6', proof_submitted: '#f59e0b', completed: '#22c55e', cancelled: '#64748b' };
  const priorityColors: Record<string, string> = { low: '#22c55e', medium: '#f59e0b', high: '#f97316', critical: '#ef4444' };
  const classColors: Record<string, string> = { general_waste: '#3b82f6', plastic_bag: '#6366f1', plastic_bottle: '#06b6d4', unknown: '#94a3b8' };
  const roleColors: Record<string, string> = { admin: '#c8a96e', reporter: '#3b82f6', user: '#94a3b8' };
  const submitterRoleColors: Record<string, string> = { reporter: '#3b82f6', user: '#94a3b8', admin: '#c8a96e', unknown: '#64748b' };
  const wasteSourceText: Record<string, string> = {
    impact_log: 'From completed cleanup impact logs',
    completed_cleanup_reports: 'From completed cleanups linked to report estimates',
    approved_report_estimates: 'From approved report waste estimates',
    approved_detection_estimates: 'Estimated from approved AI detections',
    none: 'No waste quantity recorded yet',
  };
  const wasteSource = wasteSourceText[data.waste_data_source] || 'Derived from platform data';

  return (
    <div style={{ padding: '32px 36px', maxWidth: 1080, fontFamily: 'Inter, sans-serif' }}>
      <style>{SPIN}</style>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 28 }}>
        <div>
          <h1 style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--col-text)', letterSpacing: '-0.02em', marginBottom: 4 }}>
            Platform Report
          </h1>
          <p style={{ fontSize: '0.82rem', color: 'var(--col-text-muted)' }}>
            Comprehensive overview of WasteVision activity, environmental impact, and community health
          </p>
        </div>
        <button
          onClick={load}
          style={{
            padding: '6px 14px', borderRadius: 6, border: '1px solid var(--col-border)',
            background: 'transparent', color: 'var(--col-text-muted)', fontSize: '0.75rem',
            cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0,
          }}
        >
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
            <polyline points="23 4 23 10 17 10" /><polyline points="1 20 1 14 7 14" />
            <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
          </svg>
          Refresh
        </button>
      </div>

      {/* ── Section 1: Key Metrics ── */}
      <SectionTitle>Key Platform Metrics</SectionTitle>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12, marginBottom: 28 }}>
        <KpiCard
          label="Total Reports" value={num(data.total_reports)} color="#3b82f6"
          sub={`${data.approval_rate}% approval rate`}
          icon={<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>}
        />
        <KpiCard
          label="Community Members" value={num(data.total_users)} color="#6366f1"
          sub={`${data.role_breakdown.reporter || 0} reporters · ${data.role_breakdown.user || 0} users · ${data.role_breakdown.admin || 0} admins`}
          icon={<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/></svg>}
        />
        <KpiCard
          label="Waste Removed" value={data.total_waste_kg.toFixed(1)} unit="kg" color="#4ade80"
          sub={`≈ ${data.plastic_bottles_equivalent.toLocaleString()} plastic bottles`}
          icon={<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg>}
        />
        <KpiCard
          label="CO₂ Offset" value={data.co2_saved_kg.toFixed(1)} unit="kg" color="#34d399"
          sub="Carbon equivalent saved"
          icon={<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>}
        />
        <KpiCard
          label="Cleanup Tasks" value={num(data.total_cleanups)} color="#f59e0b"
          sub={`${data.completed_cleanups} completed`}
          icon={<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/></svg>}
        />
        <KpiCard
          label="Campaigns" value={num(data.total_campaigns)} color="#c8a96e"
          sub={`${data.campaign_status_breakdown.active || 0} active`}
          icon={<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>}
        />
        <KpiCard
          label="Waste Objects" value={num(totalWasteObjects)} color="#06b6d4"
          sub="AI-detected waste items"
          icon={<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>}
        />
        <KpiCard
          label="Approval Rate" value={data.approval_rate} unit="%" color={data.approval_rate >= 70 ? '#22c55e' : '#f59e0b'}
          sub="Reports approved vs submitted"
          icon={<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}><polyline points="20 6 9 17 4 12"/></svg>}
        />
      </div>

      {/* ── Section 2: Monthly Timeline ── */}
      <div style={{ marginBottom: 28 }}>
        <SectionTitle>12-Month Activity Trend</SectionTitle>
        <MultilineChart data={data.monthly_timeline} />
      </div>

      {/* ── Section 3: Breakdowns row 1 ── */}
      <SectionTitle>Reports Analysis</SectionTitle>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 14, marginBottom: 28 }}>

        {/* Severity */}
        <Card>
          <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: 14 }}>Severity Distribution</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {['critical', 'high', 'medium', 'low'].map(s => (
              <BarRow
                key={s} label={s}
                count={data.severity_breakdown[s] || 0}
                total={data.total_reports}
                color={severityColors[s]}
              />
            ))}
          </div>
        </Card>

        {/* Status */}
        <Card>
          <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: 14 }}>Report Status</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {Object.entries(data.status_breakdown).sort((a, b) => b[1] - a[1]).map(([s, c]) => (
              <BarRow key={s} label={s} count={c} total={data.total_reports} color={statusColors[s] || '#94a3b8'} />
            ))}
          </div>
        </Card>

        {/* Waste classes */}
        <Card>
          <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: 14 }}>Waste Types Detected</div>
          {totalWasteObjects === 0 ? (
            <div style={{ color: 'var(--col-text-dim)', fontSize: '0.8rem' }}>No detection data yet</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {Object.entries(data.class_breakdown).sort((a, b) => b[1] - a[1]).map(([cls, c]) => (
                <BarRow key={cls} label={cls} count={c} total={totalWasteObjects} color={classColors[cls] || '#94a3b8'} />
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* ── Section 4: Cleanup + Community ── */}
      <SectionTitle>Cleanup, Community & Submission Roles</SectionTitle>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14, marginBottom: 28 }}>

        {/* Cleanup status donut */}
        <Card>
          <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: 14 }}>Cleanup Status</div>
          <DonutSegments breakdown={data.cleanup_status_breakdown} colors={cleanupColors} label="Cleanups" />
        </Card>

        {/* Cleanup priority */}
        <Card>
          <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: 14 }}>Cleanup Priority</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {['critical', 'high', 'medium', 'low'].map(p => (
              <BarRow
                key={p} label={p}
                count={data.cleanup_priority_breakdown[p] || 0}
                total={data.total_cleanups || 1}
                color={priorityColors[p]}
              />
            ))}
          </div>
        </Card>

        {/* Community roles donut */}
        <Card>
          <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: 14 }}>Community Roles</div>
          <DonutSegments breakdown={data.role_breakdown} colors={roleColors} label="Users" />
        </Card>

        {/* Report submitter roles */}
        <Card>
          <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: 14 }}>Report Submitter Roles</div>
          {Object.keys(reportSubmitterBreakdown).length === 0 ? (
            <div style={{ color: 'var(--col-text-dim)', fontSize: '0.8rem' }}>No submitted reports yet</div>
          ) : (
            <DonutSegments breakdown={reportSubmitterBreakdown} colors={submitterRoleColors} label="Reports" />
          )}
        </Card>
      </div>

      {/* ── Section 5: Top cities + campaigns ── */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 28 }}>

        {/* Top cities */}
        <Card>
          <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: 14 }}>Top Hotspot Locations</div>
          {data.top_cities.length === 0 ? (
            <div style={{ color: 'var(--col-text-dim)', fontSize: '0.8rem' }}>No location data available yet</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {data.top_cities.map((c, i) => {
                const maxCount = data.top_cities[0].count;
                const pct = Math.round((c.count / maxCount) * 100);
                return (
                  <div key={c.city}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: 5 }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                        <span style={{
                          width: 18, height: 18, borderRadius: 4, flexShrink: 0, fontSize: '0.62rem', fontWeight: 800,
                          background: i === 0 ? 'rgba(200,169,110,0.15)' : 'rgba(255,255,255,0.05)',
                          color: i === 0 ? '#c8a96e' : 'var(--col-text-muted)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                        }}>
                          {i + 1}
                        </span>
                        {c.city}
                      </span>
                      <strong style={{ color: 'var(--col-text)' }}>{c.count}</strong>
                    </div>
                    <div style={{ height: 5, background: 'rgba(255,255,255,0.06)', borderRadius: 3 }}>
                      <div style={{ height: '100%', width: `${pct}%`, background: i === 0 ? '#c8a96e' : '#3b82f6', borderRadius: 3 }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Campaigns + environmental summary */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Card>
            <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: 12 }}>Campaign Status</div>
            {Object.keys(data.campaign_status_breakdown).length === 0 ? (
              <div style={{ color: 'var(--col-text-dim)', fontSize: '0.8rem' }}>No campaigns yet</div>
            ) : (
              <DonutSegments
                breakdown={data.campaign_status_breakdown}
                colors={{ active: '#22c55e', pending_approval: '#f59e0b', completed: '#3b82f6', cancelled: '#64748b' }}
                label="Campaigns"
              />
            )}
          </Card>

          <Card>
            <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: 12 }}>Environmental Summary</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {[
                { label: 'Total waste logged', value: `${data.total_waste_kg.toFixed(1)} kg` },
                { label: 'Waste data source', value: wasteSource },
                { label: 'Plastic bottles diverted', value: data.plastic_bottles_equivalent.toLocaleString() },
                { label: 'CO₂ equivalent offset', value: `${data.co2_saved_kg.toFixed(1)} kg` },
                { label: 'Cleanups completed', value: `${data.completed_cleanups} of ${data.total_cleanups}` },
              ].map(row => (
                <div key={row.label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', padding: '7px 0', borderBottom: '1px solid var(--col-border)' }}>
                  <span style={{ color: 'var(--col-text-muted)' }}>{row.label}</span>
                  <strong style={{ color: 'var(--col-text)' }}>{row.value}</strong>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
