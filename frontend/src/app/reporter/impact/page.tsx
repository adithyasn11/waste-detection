'use client';

import { useEffect, useState, useCallback } from 'react';

// ─── Types ────────────────────────────────────────────────────────────────────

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
  month: string; // "YYYY-MM"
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

// ─── Constants ────────────────────────────────────────────────────────────────

// Thresholds match trust_service.py: bronze 0, silver 10, gold 30, verified 100
const TRUST_CONFIG: Record<string, { label: string; color: string; bg: string; border: string; next: number }> = {
  bronze:   { label: 'Bronze',   color: '#cd7f32', bg: 'rgba(205,127,50,0.1)',  border: 'rgba(205,127,50,0.25)',  next: 10 },
  silver:   { label: 'Silver',   color: '#94a3b8', bg: 'rgba(148,163,184,0.1)', border: 'rgba(148,163,184,0.25)', next: 30 },
  gold:     { label: 'Gold',     color: '#c8a96e', bg: 'rgba(200,169,110,0.1)', border: 'rgba(200,169,110,0.25)', next: 100 },
  verified: { label: 'Verified', color: '#34d399', bg: 'rgba(52,211,153,0.1)',  border: 'rgba(52,211,153,0.25)',  next: 100 },
};

const PRIORITY_COLORS: Record<string, string> = {
  low: '#4ade80', medium: '#fbbf24', high: '#fb923c', critical: '#f87171',
};

const SPIN = `@keyframes _ispin { to { transform: rotate(360deg); } }`;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtDate(s: string | null): string {
  if (!s) return '—';
  return new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function fmtMonth(s: string): string {
  const [y, m] = s.split('-');
  return new Date(Number(y), Number(m) - 1).toLocaleDateString('en-GB', { month: 'short', year: '2-digit' });
}

function clamp(v: number, lo: number, hi: number) { return Math.max(lo, Math.min(hi, v)); }

function buildLast12Months(): TimelineEntry[] {
  const out: TimelineEntry[] = [];
  const now = new Date();
  for (let i = 11; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    out.push({ month, cleanups: 0, waste_kg: 0 });
  }
  return out;
}

const WASTE_SOURCE_TEXT: Record<string, string> = {
  impact_log: 'From completed cleanup impact logs',
  completed_cleanup_reports: 'From completed cleanups linked to report estimates',
  approved_report_estimates: 'From approved report waste estimates',
  approved_detection_estimates: 'Estimated from approved AI detections',
  none: 'No waste quantity recorded yet',
};

// ─── Stat Card ────────────────────────────────────────────────────────────────

function StatCard({
  label, value, unit, sub, color, icon,
}: { label: string; value: string | number; unit?: string; sub?: string; color: string; icon: React.ReactNode }) {
  return (
    <div style={{
      background: 'var(--col-card)', border: '1px solid var(--col-border)',
      borderRadius: 10, padding: '18px 20px',
      display: 'flex', flexDirection: 'column', gap: 6,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: '0.68rem', color: 'var(--col-text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700 }}>{label}</span>
        <span style={{ color, opacity: 0.7 }}>{icon}</span>
      </div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 5 }}>
        <span style={{ fontSize: '2rem', fontWeight: 800, color, lineHeight: 1, letterSpacing: '-0.03em' }}>{value}</span>
        {unit && <span style={{ fontSize: '0.8rem', color: 'var(--col-text-muted)', fontWeight: 500 }}>{unit}</span>}
      </div>
      {sub && <span style={{ fontSize: '0.72rem', color: 'var(--col-text-muted)' }}>{sub}</span>}
    </div>
  );
}

// ─── Inline Bar Chart ─────────────────────────────────────────────────────────

function TimelineChart({ data }: { data: TimelineEntry[] }) {
  const maxCleanups = Math.max(...data.map(d => d.cleanups), 1);

  return (
    <div style={{ background: 'var(--col-card)', border: '1px solid var(--col-border)', borderRadius: 10, padding: '20px 24px' }}>
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--col-text)', letterSpacing: '-0.01em' }}>Monthly Activity</div>
        <div style={{ fontSize: '0.72rem', color: 'var(--col-text-muted)', marginTop: 2 }}>Cleanups completed per month</div>
      </div>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 80 }}>
        {data.map(d => {
          const pct = clamp((d.cleanups / maxCleanups) * 100, 4, 100);
          return (
            <div key={d.month} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5, minWidth: 0 }}>
              <div
                title={`${d.cleanups} cleanup${d.cleanups !== 1 ? 's' : ''}${d.waste_kg ? ` · ${d.waste_kg.toFixed(1)} kg` : ''}`}
                style={{
                  width: '100%', height: `${pct}%`,
                  background: d.cleanups > 0 ? 'rgba(200,169,110,0.7)' : 'var(--col-border)',
                  borderRadius: '3px 3px 0 0', transition: 'height 0.4s ease',
                  cursor: 'default',
                }}
              />
              <span style={{ fontSize: '0.58rem', color: 'var(--col-text-dim)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%', textAlign: 'center' }}>
                {fmtMonth(d.month)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Trust Badge ──────────────────────────────────────────────────────────────

function TrustBadge({ tier, points }: { tier: string; points: number }) {
  const cfg = TRUST_CONFIG[tier] ?? TRUST_CONFIG.bronze;
  const nextThreshold = cfg.next;
  const pct = clamp((points / nextThreshold) * 100, 0, 100);
  const isMax = tier === 'verified';

  return (
    <div style={{
      background: 'var(--col-card)', border: `1px solid ${cfg.border}`,
      borderRadius: 10, padding: '18px 20px',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <div>
          <div style={{ fontSize: '0.68rem', color: 'var(--col-text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700, marginBottom: 4 }}>Trust Tier</div>
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: 6,
            padding: '4px 12px', borderRadius: 20, fontSize: '0.75rem', fontWeight: 800,
            background: cfg.bg, color: cfg.color, border: `1px solid ${cfg.border}`,
            letterSpacing: '0.05em', textTransform: 'uppercase',
          }}>
            <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></svg>
            {cfg.label}
          </span>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: cfg.color, lineHeight: 1 }}>{points}</div>
          <div style={{ fontSize: '0.65rem', color: 'var(--col-text-muted)', marginTop: 2 }}>trust points</div>
        </div>
      </div>
      {!isMax && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
            <span style={{ fontSize: '0.65rem', color: 'var(--col-text-muted)' }}>Progress to next tier</span>
            <span style={{ fontSize: '0.65rem', color: cfg.color, fontWeight: 600 }}>{points}/{nextThreshold}</span>
          </div>
          <div style={{ height: 5, borderRadius: 3, background: 'var(--col-border)', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${pct}%`, background: cfg.color, borderRadius: 3, transition: 'width 0.5s ease' }} />
          </div>
        </div>
      )}
      {isMax && (
        <div style={{ fontSize: '0.72rem', color: cfg.color, fontWeight: 600 }}>
          ✓ Maximum trust tier achieved
        </div>
      )}
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function ImpactPage() {
  const [data, setData] = useState<ImpactData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchImpact = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/impact/me', { credentials: 'include' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({ detail: 'Failed to load impact data' }));
        throw new Error(body.detail || 'Failed to load impact data');
      }
      setData(await res.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load impact data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchImpact(); }, [fetchImpact]);

  // ── Loading ──────────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div style={{ padding: '40px 36px', fontFamily: 'Inter, sans-serif' }}>
        <style>{SPIN}</style>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--col-text-muted)', fontSize: '0.85rem' }}>
          <div style={{ width: 16, height: 16, border: '2px solid var(--col-border)', borderTopColor: '#c8a96e', borderRadius: '50%', animation: '_ispin 0.7s linear infinite' }} />
          Loading your impact data…
        </div>
      </div>
    );
  }

  // ── Error ────────────────────────────────────────────────────────────────────

  if (error) {
    return (
      <div style={{ padding: '40px 36px', fontFamily: 'Inter, sans-serif' }}>
        <div style={{ padding: '14px 18px', background: 'rgba(220,38,38,0.09)', border: '1px solid rgba(220,38,38,0.18)', borderRadius: 8, color: '#f87171', fontSize: '0.85rem', maxWidth: 480 }}>
          <strong>Error:</strong> {error}
          <button
            onClick={fetchImpact}
            style={{ marginLeft: 16, background: 'none', border: 'none', color: '#f87171', cursor: 'pointer', fontSize: '0.8rem', textDecoration: 'underline', padding: 0 }}
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const { summary, trust, timeline, recent_cleanups, task_counts } = data;
  const hasAnyActivity = summary.cleanups_completed > 0 || summary.reports_submitted > 0;
  const timelineByMonth = new Map((timeline || []).map(t => [t.month, t]));
  const filledTimeline = buildLast12Months().map(t => {
    const row = timelineByMonth.get(t.month);
    if (!row) return t;
    return {
      month: t.month,
      cleanups: Number(row.cleanups) || 0,
      waste_kg: Number(row.waste_kg) || 0,
    };
  });

  // ─── Render ──────────────────────────────────────────────────────────────────

  return (
    <div style={{ padding: '32px 36px', maxWidth: 960, fontFamily: 'Inter, sans-serif' }}>
      <style>{SPIN}</style>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 28, gap: 12 }}>
        <div>
          <h1 style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--col-text)', letterSpacing: '-0.02em', marginBottom: 4 }}>
            My Impact
          </h1>
          <p style={{ fontSize: '0.82rem', color: 'var(--col-text-muted)' }}>
            Your personal environmental contribution — waste removed, cleanups completed, CO₂ saved
          </p>
        </div>
        <button
          onClick={fetchImpact}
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

      {/* Empty state */}
      {!hasAnyActivity && (
        <div style={{
          background: 'var(--col-card)', border: '1px solid var(--col-border)', borderRadius: 12,
          padding: '60px 32px', textAlign: 'center', marginBottom: 24,
        }}>
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round"
            style={{ opacity: 0.15, margin: '0 auto 16px', display: 'block', color: '#c8a96e' }}>
            <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
            <polyline points="17 6 23 6 23 12" />
          </svg>
          <p style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--col-text)', marginBottom: 8 }}>No impact recorded yet</p>
          <p style={{ fontSize: '0.8rem', color: 'var(--col-text-muted)', maxWidth: 380, margin: '0 auto' }}>
            Submit waste reports and complete cleanup jobs to start building your environmental impact profile.
          </p>
        </div>
      )}

      {/* Environmental impact stats */}
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontSize: '0.68rem', color: 'var(--col-text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700, marginBottom: 12 }}>
          Environmental Impact
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
          <StatCard
            label="Waste Removed"
            value={summary.total_waste_kg.toFixed(1)}
            unit="kg"
            sub={summary.total_waste_kg > 0 ? `≈ ${summary.plastic_bottles_equivalent.toLocaleString()} plastic bottles` : 'Complete cleanups to track this'}
            color="#4ade80"
            icon={<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}><polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14H6L5 6" /><path d="M10 11v6M14 11v6" /></svg>}
          />
          <StatCard
            label="CO₂ Saved"
            value={summary.co2_saved_kg.toFixed(1)}
            unit="kg"
            sub="Carbon equivalent offset"
            color="#34d399"
            icon={<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></svg>}
          />
          <StatCard
            label="Cleanups Done"
            value={summary.cleanups_completed}
            sub={`${task_counts.open ?? task_counts.assigned ?? 0} open · ${task_counts.proof_submitted ?? task_counts.in_progress ?? 0} under review`}
            color="#c8a96e"
            icon={<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}><polyline points="9 11 12 14 22 4" /><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11" /></svg>}
          />
          <StatCard
            label="Bottles Diverted"
            value={summary.plastic_bottles_equivalent.toLocaleString()}
            sub="Plastic bottle equivalent"
            color="#60a5fa"
            icon={<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}><line x1="12" y1="2" x2="12" y2="22" /><path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6" /></svg>}
          />
          <StatCard
            label="Reports Filed"
            value={summary.reports_submitted}
            sub="Waste incidents reported"
            color="var(--col-text)"
            icon={<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" /><polyline points="14 2 14 8 20 8" /></svg>}
          />
          <StatCard
            label="Campaigns"
            value={summary.total_campaigns ?? 0}
            sub={`${summary.active_campaigns ?? 0} active`}
            color="#a78bfa"
            icon={<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></svg>}
          />
        </div>
      </div>

      <div style={{ background: 'var(--col-card)', border: '1px solid var(--col-border)', borderRadius: 10, padding: '12px 16px', marginBottom: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--col-text-muted)' }}>
          <span>Waste data source</span>
          <span style={{ color: 'var(--col-text)', fontWeight: 600 }}>
            {WASTE_SOURCE_TEXT[summary.waste_data_source || 'none'] || 'Derived from reporter activity'}
          </span>
        </div>
      </div>

      {/* Trust tier + timeline row */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 12, marginBottom: 24 }}>
        <TrustBadge tier={trust.tier} points={trust.points} />
        <TimelineChart data={filledTimeline} />
      </div>

      {/* Recent completed cleanups */}
      {recent_cleanups.length > 0 && (
        <div>
          <div style={{ fontSize: '0.68rem', color: 'var(--col-text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700, marginBottom: 12 }}>
            Recent Completed Cleanups
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {recent_cleanups.map(task => {
              const report = task.reports;
              const priorityColor = PRIORITY_COLORS[task.priority] ?? '#888';
              return (
                <div
                  key={task.id}
                  style={{
                    background: 'var(--col-card)', border: '1px solid var(--col-border)',
                    borderRadius: 8, padding: '14px 18px',
                    display: 'grid', gridTemplateColumns: '1fr auto', gap: 12, alignItems: 'center',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--col-text)', marginBottom: 3 }}>
                      {report?.address || `Cleanup ${task.id.slice(0, 8)}…`}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.7rem', color: priorityColor, fontWeight: 600 }}>
                        <span style={{ display: 'inline-block', width: 6, height: 6, borderRadius: '50%', background: priorityColor, marginRight: 4, verticalAlign: 'middle' }} />
                        {task.priority.charAt(0).toUpperCase() + task.priority.slice(1)} priority
                      </span>
                      {report?.estimated_waste_kg && (
                        <span style={{ fontSize: '0.7rem', color: '#4ade80', fontWeight: 600 }}>
                          ~{report.estimated_waste_kg} kg waste
                        </span>
                      )}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{
                      display: 'inline-flex', alignItems: 'center', gap: 5,
                      padding: '3px 10px', borderRadius: 20, fontSize: '0.65rem', fontWeight: 700,
                      textTransform: 'uppercase', letterSpacing: '0.07em',
                      background: 'rgba(74,222,128,0.1)', color: '#4ade80', border: '1px solid rgba(74,222,128,0.25)',
                    }}>
                      <span style={{ width: 5, height: 5, borderRadius: '50%', background: '#4ade80' }} />
                      Completed
                    </div>
                    <div style={{ fontSize: '0.65rem', color: 'var(--col-text-dim)', marginTop: 5 }}>
                      {fmtDate(task.completed_at)}
                    </div>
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
