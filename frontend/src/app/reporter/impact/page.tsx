'use client';

import { useEffect, useState, useCallback } from 'react';

interface ImpactSummary {
  cleanups_completed: number;
  total_waste_kg: number;
  plastic_bottles_equivalent: number;
  co2_saved_kg: number;
  bags_collected: number;
  reports_submitted: number;
  total_campaigns?: number;
  active_campaigns?: number;
  waste_data_source?: string;
}

interface TrustInfo {
  tier: 'bronze' | 'silver' | 'gold' | 'verified';
  points: number;
}

interface TimelineEntry {
  month: string;
  cleanups: number;
  waste_kg: number;
}

interface RecentCleanup {
  id: string;
  completed_at: string | null;
  priority: string;
  reports: {
    address: string | null;
    severity: string;
    estimated_waste_kg: number | null;
  } | null;
}

interface ImpactData {
  summary: ImpactSummary;
  trust: TrustInfo;
  timeline: TimelineEntry[];
  recent_cleanups: RecentCleanup[];
  task_counts: Record<string, number>;
  campaign_status_breakdown?: Record<string, number>;
}

const TRUST_CONFIG: Record<string, { label: string; color: string; bg: string; border: string; next: number; icon: string }> = {
  bronze:   { label: 'Bronze',   color: '#cd7f32', bg: 'rgba(205,127,50,0.1)',   border: 'rgba(205,127,50,0.3)',   next: 10,  icon: '🥉' },
  silver:   { label: 'Silver',   color: '#94a3b8', bg: 'rgba(148,163,184,0.1)',  border: 'rgba(148,163,184,0.3)',  next: 30,  icon: '🥈' },
  gold:     { label: 'Gold',     color: '#c8a96e', bg: 'rgba(200,169,110,0.12)', border: 'rgba(200,169,110,0.3)',  next: 100, icon: '🥇' },
  verified: { label: 'Verified', color: '#c8a96e', bg: 'rgba(200,169,110,0.12)', border: 'rgba(200,169,110,0.3)',  next: 100, icon: '✦' },
};

const PRIORITY_CLR: Record<string, string> = {
  low: '#c8a96e', medium: '#fbbf24', high: '#fb923c', critical: '#f87171',
};

const STAT_CARDS = (s: ImpactSummary, taskCounts: Record<string, number>) => [
  {
    label: 'Waste Removed',
    value: s.total_waste_kg.toFixed(1),
    unit: 'kg',
    sub: s.total_waste_kg > 0 ? `≈ ${s.plastic_bottles_equivalent.toLocaleString()} plastic bottles` : 'Complete cleanups to track',
    color: '#c8a96e',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6}>
        <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/>
      </svg>
    ),
  },
  {
    label: 'CO₂ Offset',
    value: s.co2_saved_kg.toFixed(1),
    unit: 'kg',
    sub: 'Carbon equivalent saved',
    color: '#60a5fa',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6}>
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
      </svg>
    ),
  },
  {
    label: 'Cleanups Done',
    value: s.cleanups_completed,
    unit: undefined,
    sub: `${taskCounts.open ?? taskCounts.assigned ?? 0} open · ${taskCounts.proof_submitted ?? 0} in review`,
    color: '#fbbf24',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6}>
        <polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/>
      </svg>
    ),
  },
  {
    label: 'Reports Filed',
    value: s.reports_submitted,
    unit: undefined,
    sub: 'Waste incidents reported',
    color: '#a78bfa',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6}>
        <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/>
      </svg>
    ),
  },
  {
    label: 'Bottles Diverted',
    value: s.plastic_bottles_equivalent.toLocaleString(),
    unit: undefined,
    sub: 'Plastic bottles equivalent',
    color: '#38bdf8',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6}>
        <line x1="12" y1="2" x2="12" y2="22"/><path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/>
      </svg>
    ),
  },
  {
    label: 'Campaigns',
    value: s.total_campaigns ?? 0,
    unit: undefined,
    sub: `${s.active_campaigns ?? 0} active`,
    color: '#f472b6',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6}>
        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
      </svg>
    ),
  },
];

const WASTE_SOURCE_TEXT: Record<string, string> = {
  impact_log: 'Impact logs from completed cleanups',
  completed_cleanup_reports: 'Linked cleanup report estimates',
  approved_report_estimates: 'Approved report waste estimates',
  approved_detection_estimates: 'Estimated from AI detections',
  none: 'No waste quantity recorded yet',
};

function fmtDate(s: string | null) {
  if (!s) return '—';
  return new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
function fmtMonth(s: string) {
  const [y, m] = s.split('-');
  return new Date(Number(y), Number(m) - 1).toLocaleDateString('en-GB', { month: 'short', year: '2-digit' });
}
function clamp(v: number, lo: number, hi: number) { return Math.max(lo, Math.min(hi, v)); }
function buildLast12Months(): TimelineEntry[] {
  const out: TimelineEntry[] = [];
  const now = new Date();
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    out.push({ month: `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`, cleanups: 0, waste_kg: 0 });
  }
  return out;
}

export default function ImpactPage() {
  const [data, setData] = useState<ImpactData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchImpact = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await fetch('/api/impact/me', { credentials: 'include' });
      if (!res.ok) {
        const b = await res.json().catch(() => ({ detail: 'Failed to load' }));
        throw new Error(b.detail);
      }
      setData(await res.json());
    } catch (e) { setError(e instanceof Error ? e.message : 'Failed to load impact data'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchImpact(); }, [fetchImpact]);

  if (loading) return (
    <div style={{ width: '100%', padding: 'clamp(24px,3vw,40px)', boxSizing: 'border-box' }}>
      <style>{'@keyframes _ispin{to{transform:rotate(360deg)}}'}</style>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'rgba(255,255,255,0.35)', fontSize: '0.85rem', paddingTop: 40 }}>
        <div style={{ width: 16, height: 16, border: '2px solid rgba(200,169,110,0.2)', borderTopColor: '#c8a96e', borderRadius: '50%', animation: '_ispin 0.7s linear infinite' }} />
        Loading your impact data…
      </div>
    </div>
  );

  if (error) return (
    <div style={{ width: '100%', padding: 'clamp(24px,3vw,40px)', boxSizing: 'border-box' }}>
      <div style={{ padding: '14px 18px', background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.2)', borderRadius: 8, color: '#f87171', fontSize: '0.85rem', maxWidth: 480, display: 'flex', alignItems: 'center', gap: 12 }}>
        <span>{error}</span>
        <button onClick={fetchImpact} style={{ background: 'none', border: '1px solid rgba(248,113,113,0.3)', color: '#f87171', cursor: 'pointer', fontSize: '0.78rem', padding: '4px 12px', borderRadius: 6, whiteSpace: 'nowrap' }}>Retry</button>
      </div>
    </div>
  );

  if (!data) return null;

  const { summary, trust, timeline, recent_cleanups, task_counts } = data;
  const cfg = TRUST_CONFIG[trust.tier] ?? TRUST_CONFIG.bronze;
  const pct = clamp((trust.points / cfg.next) * 100, 0, 100);
  const timelineByMonth = new Map((timeline || []).map(t => [t.month, t]));
  const filledTimeline = buildLast12Months().map(t => {
    const row = timelineByMonth.get(t.month);
    return row ? { month: t.month, cleanups: Number(row.cleanups)||0, waste_kg: Number(row.waste_kg)||0 } : t;
  });
  const maxCleanups = Math.max(...filledTimeline.map(d => d.cleanups), 1);
  const statCards = STAT_CARDS(summary, task_counts);

  return (
    <div style={{ width: '100%', padding: 'clamp(24px,3vw,40px)', paddingBottom: 60, boxSizing: 'border-box', fontFamily: 'Inter, sans-serif' }}>
      <style>{'@keyframes _ispin{to{transform:rotate(360deg)}} @keyframes _bar{from{height:0}to{height:var(--h)}}'}</style>

      {/* ── Header ── */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 32, paddingBottom: 24, borderBottom: '1px solid #1e1a24', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: 'clamp(1.5rem,2.5vw,2rem)', fontWeight: 700, color: 'rgba(255,255,255,0.9)', letterSpacing: '-0.02em', margin: '0 0 6px' }}>My Impact</h1>
          <p style={{ fontSize: '0.88rem', color: 'rgba(255,255,255,0.38)', margin: 0 }}>Your personal environmental contribution — waste removed, cleanups completed, CO₂ offset</p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 14px', background: 'rgba(200,169,110,0.06)', border: '1px solid rgba(200,169,110,0.2)', borderRadius: 100, fontSize: '0.72rem', fontWeight: 600, color: '#C9A96E', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>
            Reporter Stats
          </span>
          <button onClick={fetchImpact} style={{ padding: '7px 14px', borderRadius: 8, border: '1px solid #2a2530', background: 'transparent', color: 'rgba(255,255,255,0.4)', fontSize: '0.75rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15"/></svg>
            Refresh
          </button>
        </div>
      </div>

      {/* ── Empty state ── */}
      {summary.cleanups_completed === 0 && summary.reports_submitted === 0 && (
        <div style={{ background: '#0D0B0F', border: '1px solid #1e1a24', borderRadius: 12, padding: '60px 32px', textAlign: 'center', marginBottom: 28 }}>
          <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#c8a96e" strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.2, margin: '0 auto 16px', display: 'block' }}>
            <polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/>
          </svg>
          <p style={{ fontSize: '0.95rem', fontWeight: 700, color: 'rgba(255,255,255,0.6)', marginBottom: 8 }}>No impact recorded yet</p>
          <p style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.3)', maxWidth: 380, margin: '0 auto' }}>
            Submit waste reports and complete cleanup jobs to start building your environmental impact profile.
          </p>
        </div>
      )}

      {/* ── Stat grid ── */}
      <div style={{ marginBottom: 28 }}>
        <div style={{ fontSize: '0.65rem', color: 'rgba(255,255,255,0.28)', textTransform: 'uppercase', letterSpacing: '0.1em', fontWeight: 700, marginBottom: 14 }}>Environmental Impact</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', gap: 14 }}>
          {statCards.map(card => (
            <div key={card.label} style={{ background: '#0D0B0F', border: `1px solid ${card.color}20`, borderRadius: 12, padding: '20px', display: 'flex', flexDirection: 'column', gap: 10, position: 'relative', overflow: 'hidden' }}>
              {/* Subtle glow */}
              <div style={{ position: 'absolute', top: 0, right: 0, width: 80, height: 80, background: `radial-gradient(circle at 100% 0%,${card.color}12,transparent 70%)`, pointerEvents: 'none' }} />
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '0.62rem', color: 'rgba(255,255,255,0.3)', textTransform: 'uppercase', letterSpacing: '0.1em', fontWeight: 700 }}>{card.label}</span>
                <span style={{ color: card.color, opacity: 0.5 }}>{card.icon}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 5 }}>
                <span style={{ fontSize: '2.1rem', fontWeight: 800, color: card.color, lineHeight: 1, letterSpacing: '-0.03em' }}>{card.value}</span>
                {card.unit && <span style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.35)', fontWeight: 500 }}>{card.unit}</span>}
              </div>
              {card.sub && <span style={{ fontSize: '0.7rem', color: 'rgba(255,255,255,0.3)', lineHeight: 1.4 }}>{card.sub}</span>}
            </div>
          ))}
        </div>
      </div>

      {/* ── Waste source strip ── */}
      <div style={{ background: '#0D0B0F', border: '1px solid #1e1a24', borderRadius: 8, padding: '10px 16px', marginBottom: 24, display: 'flex', alignItems: 'center', gap: 10 }}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="rgba(200,169,110,0.5)" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
        <span style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.28)' }}>Waste source: </span>
        <span style={{ fontSize: '0.72rem', color: 'rgba(200,169,110,0.7)', fontWeight: 600 }}>
          {WASTE_SOURCE_TEXT[summary.waste_data_source || 'none'] || 'Derived from reporter activity'}
        </span>
      </div>

      {/* ── Trust + Timeline row ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16, marginBottom: 28 }}>

        {/* Trust Badge */}
        <div style={{ background: '#0D0B0F', border: `1px solid ${cfg.border}`, borderRadius: 12, padding: '22px', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ fontSize: '0.62rem', color: 'rgba(255,255,255,0.28)', textTransform: 'uppercase', letterSpacing: '0.1em', fontWeight: 700 }}>Trust Tier</div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{ width: 52, height: 52, borderRadius: 12, background: cfg.bg, border: `1px solid ${cfg.border}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.6rem', flexShrink: 0 }}>
              {cfg.icon}
            </div>
            <div>
              <div style={{ fontSize: '1.1rem', fontWeight: 800, color: cfg.color, letterSpacing: '-0.01em' }}>{cfg.label}</div>
              <div style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.35)', marginTop: 2 }}>Reporter tier</div>
            </div>
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, alignItems: 'center' }}>
              <span style={{ fontSize: '1.6rem', fontWeight: 800, color: cfg.color, lineHeight: 1 }}>{trust.points}</span>
              <span style={{ fontSize: '0.68rem', color: 'rgba(255,255,255,0.3)' }}>/ {cfg.next} pts</span>
            </div>
            <div style={{ height: 6, borderRadius: 99, background: 'rgba(255,255,255,0.06)', overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${pct}%`, background: cfg.color, borderRadius: 99, transition: 'width 0.6s ease' }} />
            </div>
            <div style={{ fontSize: '0.66rem', color: 'rgba(255,255,255,0.25)', marginTop: 6 }}>
              {trust.tier === 'verified' ? '✦ Maximum tier reached' : `${cfg.next - trust.points} pts to next tier`}
            </div>
          </div>
        </div>

        {/* Timeline Chart */}
        <div style={{ background: '#0D0B0F', border: '1px solid #1e1a24', borderRadius: 12, padding: '22px 24px', display: 'flex', flexDirection: 'column' }}>
          <div style={{ marginBottom: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'rgba(255,255,255,0.8)', letterSpacing: '-0.01em' }}>Monthly Activity</div>
              <div style={{ fontSize: '0.7rem', color: 'rgba(255,255,255,0.3)', marginTop: 3 }}>Cleanups completed — last 12 months</div>
            </div>
            <div style={{ fontSize: '0.68rem', color: 'rgba(200,169,110,0.6)', fontWeight: 600, background: 'rgba(200,169,110,0.08)', border: '1px solid rgba(200,169,110,0.15)', padding: '3px 10px', borderRadius: 20 }}>
              {filledTimeline.reduce((s, d) => s + d.cleanups, 0)} total
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 5, flex: 1, minHeight: 80 }}>
            {filledTimeline.map(d => {
              const pct = clamp((d.cleanups / maxCleanups) * 100, d.cleanups > 0 ? 8 : 3, 100);
              return (
                <div key={d.month} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, minWidth: 0 }}>
                  <div
                    title={`${d.cleanups} cleanup${d.cleanups !== 1 ? 's' : ''}${d.waste_kg ? ` · ${d.waste_kg.toFixed(1)} kg` : ''}`}
                    style={{
                      width: '100%', height: `${pct}%`, minHeight: 4,
                      background: d.cleanups > 0
                        ? `linear-gradient(to top, rgba(200,169,110,0.9), rgba(200,169,110,0.4))`
                        : 'rgba(255,255,255,0.05)',
                      borderRadius: '3px 3px 0 0',
                      transition: 'height 0.4s ease',
                      cursor: d.cleanups > 0 ? 'default' : 'default',
                      position: 'relative',
                    }}
                  />
                  <span style={{ fontSize: '0.54rem', color: 'rgba(255,255,255,0.22)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%', textAlign: 'center' }}>
                    {fmtMonth(d.month)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── Recent Cleanups ── */}
      {recent_cleanups.length > 0 && (
        <div>
          <div style={{ fontSize: '0.65rem', color: 'rgba(255,255,255,0.28)', textTransform: 'uppercase', letterSpacing: '0.1em', fontWeight: 700, marginBottom: 14 }}>
            Recent Completed Cleanups
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {recent_cleanups.map(task => {
              const report = task.reports;
              const pColor = PRIORITY_CLR[task.priority] ?? '#888';
              return (
                <div key={task.id} style={{
                  background: '#0D0B0F', border: '1px solid #1e1a24', borderRadius: 10,
                  padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 16,
                }}>
                  {/* Priority dot */}
                  <div style={{ width: 36, height: 36, borderRadius: 8, background: `${pColor}12`, border: `1px solid ${pColor}30`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={pColor} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/>
                    </svg>
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'rgba(255,255,255,0.8)', marginBottom: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {report?.address || `Cleanup ${task.id.slice(0, 8)}…`}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.68rem', color: pColor, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4 }}>
                        <span style={{ width: 5, height: 5, borderRadius: '50%', background: pColor, display: 'inline-block' }} />
                        {task.priority.charAt(0).toUpperCase() + task.priority.slice(1)} priority
                      </span>
                      {report?.estimated_waste_kg != null && (
                        <span style={{ fontSize: '0.68rem', color: '#c8a96e', fontWeight: 600 }}>
                          ~{report.estimated_waste_kg} kg waste
                        </span>
                      )}
                    </div>
                  </div>

                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 10px', borderRadius: 20, fontSize: '0.62rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', background: 'rgba(200,169,110,0.1)', color: '#c8a96e', border: '1px solid rgba(200,169,110,0.25)', marginBottom: 6 }}>
                      <span style={{ width: 4, height: 4, borderRadius: '50%', background: '#c8a96e' }} />
                      Done
                    </div>
                    <div style={{ fontSize: '0.65rem', color: 'rgba(255,255,255,0.28)' }}>{fmtDate(task.completed_at)}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
