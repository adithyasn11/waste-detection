'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { getCsrfToken } from '@/lib/auth-utils';
import ImageViewer from '@/components/ImageViewer';
import PageLoader from '@/components/PageLoader';
import { usePageTransitionLoader } from '@/lib/usePageTransitionLoader';
import { fmtDate, fmtDateTime, effectiveCampaignStatus, type CampaignStatus } from '@/lib/date-utils';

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
  created_by: string;
  created_at: string;
  participant_count: number;
  is_joined: boolean;
  is_owner: boolean;
  latitude: number | null;
  longitude: number | null;
  address: string | null;
  location_photo_urls: string[] | null;
}

interface LeaderboardEntry {
  user_id: string;
  reports_submitted: number;
  joined_at: string;
  users?: { full_name?: string | null; avatar_url?: string | null } | Array<{ full_name?: string | null; avatar_url?: string | null }> | null;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const SPIN = `
  @keyframes _cspin { to { transform: rotate(360deg); } }
  @keyframes _pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }
  @keyframes _fadeUp { from { opacity:0; transform:translateY(10px); } to { opacity:1; transform:translateY(0); } }
  @keyframes _modalIn { from { opacity:0; transform:translateY(18px) scale(0.98); } to { opacity:1; transform:translateY(0) scale(1); } }
`;

const STATUS_CFG: Record<CampaignStatus, { label: string }> = {
  upcoming:         { label: 'Upcoming' },
  today:            { label: 'Today' },
  active:           { label: 'Active' },
  completed:        { label: 'Ended' },
  cancelled:        { label: 'Cancelled' },
  pending_approval: { label: 'Pending' },
};

const TABS = [
  { value: 'all',       label: 'All' },
  { value: 'active',    label: 'Active' },
  { value: 'upcoming',  label: 'Upcoming' },
  { value: 'completed', label: 'Completed' },
  { value: 'past',      label: 'Past' },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function Spinner({ size = 12 }: { size?: number }) {
  return (
    <div style={{
      width: size, height: size, flexShrink: 0,
      border: `${size <= 12 ? 2 : 2}px solid rgba(9,8,10,0.25)`,
      borderTopColor: '#09080A',
      borderRadius: '50%',
      animation: '_cspin 0.7s linear infinite',
    }} />
  );
}

// ─── Campaign Detail Modal ────────────────────────────────────────────────────

function CampaignDetailModal({
  campaignId,
  onClose,
  onJoinLeave,
}: {
  campaignId: string;
  onClose: () => void;
  onJoinLeave: (id: string, joined: boolean, countDelta: number) => void;
}) {
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [viewerState, setViewerState] = useState<{ images: string[]; idx: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true); setError('');
      try {
        const [campRes, boardRes] = await Promise.all([
          fetch(`/api/campaigns/${campaignId}`, { credentials: 'include' }),
          fetch(`/api/campaigns/${campaignId}/leaderboard?limit=10`, { credentials: 'include' }),
        ]);
        if (!campRes.ok) throw new Error((await campRes.json().catch(() => ({}))).detail || 'Failed to load campaign');
        const campData = await campRes.json();
        if (cancelled) return;
        setCampaign(campData);
        if (boardRes.ok) {
          const bd = await boardRes.json();
          if (!cancelled) setLeaderboard(bd.leaderboard || []);
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [campaignId]);

  // Close on Escape
  useEffect(() => {
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') onClose(); }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function doJoin() {
    if (!campaign) return;
    setBusy(true); setError('');
    try {
      const csrf = getCsrfToken();
      const res = await fetch(`/api/campaigns/${campaign.id}/join`, {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || 'Failed to join');
      setCampaign(prev => prev ? { ...prev, is_joined: true, participant_count: prev.participant_count + 1 } : prev);
      onJoinLeave(campaign.id, true, 1);
    } catch (e) { setError(e instanceof Error ? e.message : 'Failed to join'); }
    finally { setBusy(false); }
  }

  async function doLeave() {
    if (!campaign) return;
    setBusy(true); setError('');
    try {
      const csrf = getCsrfToken();
      const res = await fetch(`/api/campaigns/${campaign.id}/leave`, {
        method: 'DELETE', credentials: 'include',
        headers: csrf ? { 'X-CSRF-Token': csrf } : {},
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || 'Failed to leave');
      setCampaign(prev => prev ? { ...prev, is_joined: false, participant_count: Math.max(0, prev.participant_count - 1) } : prev);
      onJoinLeave(campaign.id, false, -1);
    } catch (e) { setError(e instanceof Error ? e.message : 'Failed to leave'); }
    finally { setBusy(false); }
  }

  const effStatus  = campaign ? effectiveCampaignStatus(campaign.status, campaign.starts_at, campaign.ends_at) : null;
  const isActive   = effStatus === 'active' || effStatus === 'today';
  const isCompleted = effStatus === 'completed';
  const canJoin  = campaign && !campaign.is_owner && !campaign.is_joined && effStatus !== 'completed' && effStatus !== 'cancelled' && effStatus !== 'pending_approval';
  const canLeave = campaign && campaign.is_joined && (effStatus === 'upcoming' || effStatus === 'today');

  const images = campaign ? [
    ...(campaign.banner_url ? [campaign.banner_url] : []),
    ...((campaign.location_photo_urls || []).filter(Boolean)),
  ] : [];

  return (
    <>
      {viewerState && (
        <ImageViewer
          images={viewerState.images} index={viewerState.idx} title={campaign?.name || ''}
          onClose={() => setViewerState(null)}
          onPrev={() => setViewerState(v => v && v.idx > 0 ? { ...v, idx: v.idx - 1 } : v)}
          onNext={() => setViewerState(v => v && v.idx < v.images.length - 1 ? { ...v, idx: v.idx + 1 } : v)}
        />
      )}
      <div
        onClick={onClose}
        style={{
          position: 'fixed', inset: 0, zIndex: 900,
          background: 'rgba(0,0,0,0.88)',
          backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)',
          display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
          padding: '80px 20px 40px', overflowY: 'auto',
        }}
      >
        <div
          onClick={e => e.stopPropagation()}
          style={{
            width: '100%', maxWidth: 760,
            background: '#0E0D0F',
            border: '1px solid rgba(201,169,110,0.22)',
            borderRadius: 2, overflow: 'hidden',
            animation: '_modalIn 0.32s ease both',
            flexShrink: 0,
          }}
        >
          {/* Gold top accent */}
          <div style={{ height: 2, background: 'linear-gradient(90deg, var(--col-primary), rgba(201,169,110,0.3))', opacity: 0.8 }} />

          {/* Header bar */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '18px 24px 0' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9, letterSpacing: '0.22em', textTransform: 'uppercase', color: 'var(--col-primary)', opacity: 0.75 }}>
              Campaign Details
            </div>
            <button
              onClick={onClose}
              style={{
                background: 'none', border: '1px solid #1E1B21', cursor: 'pointer',
                color: 'rgba(240,234,226,0.5)', padding: '6px 8px', borderRadius: 1, lineHeight: 0,
                transition: 'border-color 0.2s, color 0.2s',
              }}
              onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.borderColor = 'rgba(201,169,110,0.3)'; (e.currentTarget as HTMLButtonElement).style.color = 'var(--col-primary)'; }}
              onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.borderColor = '#1E1B21'; (e.currentTarget as HTMLButtonElement).style.color = 'rgba(240,234,226,0.5)'; }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M18 6L6 18M6 6l12 12" /></svg>
            </button>
          </div>

          {/* Loading */}
          {loading && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '48px 24px', color: 'var(--col-text-dim)' }}>
              <div style={{ width: 16, height: 16, border: '1.5px solid #2E2933', borderTopColor: 'var(--col-primary)', borderRadius: '50%', animation: '_cspin 0.8s linear infinite' }} />
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '0.16em', textTransform: 'uppercase' }}>Loading…</span>
            </div>
          )}

          {/* Error */}
          {!loading && error && (
            <div style={{ padding: '24px', borderLeft: '2px solid var(--col-primary)', background: 'rgba(201,169,110,0.06)', margin: '20px 24px', fontFamily: 'var(--font-body)', fontSize: 13, color: 'var(--col-primary)' }}>
              {error}
            </div>
          )}

          {/* Content */}
          {!loading && campaign && (
            <>
              {/* Banner */}
              {campaign.banner_url && (
                <div
                  onClick={() => setViewerState({ images: [campaign.banner_url!], idx: 0 })}
                  style={{ marginTop: 18, marginLeft: 24, marginRight: 24, height: 280, overflow: 'hidden', cursor: 'zoom-in', borderRadius: 1 }}
                >
                  <img src={campaign.banner_url} alt={campaign.name} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                </div>
              )}

              <div style={{ padding: campaign.banner_url ? '22px 24px' : '22px 24px 0' }}>
                {/* Name + status */}
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
                  <h2 style={{ fontFamily: 'var(--font-body)', fontSize: 'clamp(1.2rem, 2.5vw, 1.55rem)', fontWeight: 700, color: '#F0EAE2', letterSpacing: '-0.02em', margin: 0, lineHeight: 1.2 }}>
                    {campaign.name}
                  </h2>
                  <span style={{
                    display: 'inline-flex', alignItems: 'center', gap: 5,
                    padding: '5px 12px', borderRadius: 1, flexShrink: 0,
                    fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 600,
                    letterSpacing: '0.14em', textTransform: 'uppercase',
                    background: campaign.is_joined ? 'rgba(201,169,110,0.14)' : 'rgba(201,169,110,0.08)',
                    color: 'var(--col-primary)', border: '1px solid rgba(201,169,110,0.25)',
                  }}>
                    <span style={{ width: 5, height: 5, borderRadius: '50%', background: 'var(--col-primary)', flexShrink: 0, animation: isActive ? '_pulse 2s infinite' : 'none' }} />
                    {campaign.is_joined ? 'Joined' : (effStatus ? STATUS_CFG[effStatus]?.label : campaign.status)}
                  </span>
                </div>

                {/* Location */}
                {(campaign.address || campaign.area_name) && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontFamily: 'var(--font-body)', fontSize: 13, color: 'rgba(240,234,226,0.62)', marginBottom: 10 }}>
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0118 0z" /><circle cx="12" cy="10" r="3" /></svg>
                    {campaign.address || campaign.area_name}
                  </div>
                )}

                {/* Map link */}
                {campaign.latitude != null && campaign.longitude != null && (
                  <a
                    href={`https://www.google.com/maps?q=${campaign.latitude},${campaign.longitude}`}
                    target="_blank" rel="noopener noreferrer"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--col-primary)', textDecoration: 'none', letterSpacing: '0.12em', textTransform: 'uppercase', marginBottom: 16 }}
                  >
                    View on Map
                    <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><path d="M7 17L17 7M17 7H7M17 7v10" /></svg>
                  </a>
                )}

                {/* Description */}
                {campaign.description && (
                  <p style={{ fontFamily: 'var(--font-body)', fontSize: 14, color: 'rgba(240,234,226,0.65)', lineHeight: 1.75, margin: '0 0 20px' }}>
                    {campaign.description}
                  </p>
                )}

                {/* Stats grid */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 8, marginBottom: 20 }}>
                  {[
                    { label: 'Starts', val: fmtDateTime(campaign.starts_at) },
                    { label: 'Ends',   val: fmtDateTime(campaign.ends_at) },
                    { label: 'Participants', val: `${campaign.participant_count}` },
                    { label: 'Total Reports', val: `${campaign.total_reports ?? 0}` },
                  ].map(s => (
                    <div key={s.label} style={{ border: '1px solid #1E1B21', borderRadius: 2, padding: '12px 14px' }}>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: 8, letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--col-text-dim)', marginBottom: 5 }}>{s.label}</div>
                      <div style={{ fontFamily: 'var(--font-body)', fontSize: 14, fontWeight: 600, color: '#F0EAE2' }}>{s.val}</div>
                    </div>
                  ))}
                </div>

                {/* Location photos */}
                {images.length > 1 && (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 20 }}>
                    {images.map((url, i) => (
                      <img
                        key={`${url}-${i}`} src={url} alt={`Image ${i + 1}`}
                        onClick={() => setViewerState({ images, idx: i })}
                        style={{ width: 96, height: 72, objectFit: 'cover', border: '1px solid rgba(201,169,110,0.15)', cursor: 'zoom-in', borderRadius: 1 }}
                      />
                    ))}
                  </div>
                )}

                {/* Action error */}
                {error && (
                  <div style={{ padding: '10px 14px', borderLeft: '2px solid var(--col-primary)', background: 'rgba(201,169,110,0.06)', fontFamily: 'var(--font-body)', fontSize: 13, color: 'var(--col-primary)', marginBottom: 16 }}>
                    {error}
                  </div>
                )}

                {/* Actions */}
                <div style={{ display: 'flex', gap: 10, paddingTop: 16, borderTop: '1px solid #1E1B21', marginBottom: 28, flexWrap: 'wrap' }}>
                  {canJoin && (
                    <button
                      disabled={busy} onClick={doJoin}
                      style={{
                        padding: '12px 24px', borderRadius: 1, border: 'none',
                        background: busy ? 'rgba(201,169,110,0.5)' : 'var(--col-primary)',
                        color: '#09080A', fontFamily: 'var(--font-body)',
                        fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase',
                        cursor: busy ? 'not-allowed' : 'pointer',
                        display: 'flex', alignItems: 'center', gap: 8, transition: 'background 0.2s',
                      }}
                    >
                      {busy ? <Spinner /> : null}
                      {busy ? 'Joining…' : 'Join Campaign →'}
                    </button>
                  )}
                  {canLeave && (
                    <button
                      disabled={busy} onClick={doLeave}
                      style={{
                        padding: '12px 20px', borderRadius: 1,
                        border: '1px solid rgba(201,169,110,0.22)', background: 'transparent',
                        color: 'rgba(240,234,226,0.6)', fontFamily: 'var(--font-body)',
                        fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase',
                        cursor: busy ? 'not-allowed' : 'pointer', opacity: busy ? 0.5 : 1,
                        display: 'flex', alignItems: 'center', gap: 8,
                      }}
                    >
                      {busy ? <Spinner /> : null}
                      {busy ? 'Leaving…' : 'Leave Campaign'}
                    </button>
                  )}
                  {campaign.is_joined && isActive && (
                    <div style={{
                      display: 'flex', alignItems: 'center', gap: 7, padding: '12px 18px', borderRadius: 1,
                      background: 'rgba(201,169,110,0.07)', border: '1px solid rgba(201,169,110,0.2)',
                      fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--col-primary)',
                    }}>
                      <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--col-primary)', animation: '_pulse 2s infinite', flexShrink: 0 }} />
                      Participating in Active Campaign
                    </div>
                  )}
                  {isCompleted && (
                    <div style={{ padding: '12px 18px', fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'rgba(240,234,226,0.35)' }}>
                      Campaign Completed
                    </div>
                  )}
                </div>
              </div>

              {/* Leaderboard */}
              <div style={{ borderTop: '1px solid #1E1B21', padding: '22px 24px 28px' }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9, fontWeight: 600, letterSpacing: '0.2em', textTransform: 'uppercase', color: 'var(--col-text-dim)', marginBottom: 16 }}>
                  Leaderboard
                </div>
                {leaderboard.length === 0 ? (
                  <p style={{ fontFamily: 'var(--font-body)', fontSize: 13, color: 'rgba(240,234,226,0.38)', margin: 0 }}>No participant activity yet.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {leaderboard.map((entry, idx) => {
                      const u = Array.isArray(entry.users) ? entry.users[0] : entry.users;
                      const name = u?.full_name || 'Participant';
                      return (
                        <div key={`${entry.user_id}-${idx}`} style={{
                          display: 'grid', gridTemplateColumns: '32px 1fr auto', alignItems: 'center', gap: 12,
                          padding: '10px 14px', border: '1px solid #1E1B21', borderRadius: 1,
                          background: idx === 0 ? 'rgba(201,169,110,0.04)' : 'transparent',
                          borderLeft: `2px solid ${idx === 0 ? 'var(--col-primary)' : '#1E1B21'}`,
                        }}>
                          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, color: idx === 0 ? 'var(--col-primary)' : 'rgba(240,234,226,0.35)' }}>#{idx + 1}</div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                            {u?.avatar_url ? (
                              <img src={u.avatar_url} alt={name} style={{ width: 26, height: 26, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
                            ) : (
                              <div style={{ width: 26, height: 26, borderRadius: '50%', background: 'rgba(201,169,110,0.12)', color: 'var(--col-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 700, flexShrink: 0 }}>
                                {name[0]?.toUpperCase() || 'P'}
                              </div>
                            )}
                            <span style={{ fontFamily: 'var(--font-body)', fontSize: 13, color: '#F0EAE2', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
                          </div>
                          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'rgba(240,234,226,0.5)' }}>
                            {entry.reports_submitted || 0} report{(entry.reports_submitted || 0) !== 1 ? 's' : ''}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}

// ─── Campaign Card ────────────────────────────────────────────────────────────

function CampaignCard({
  campaign, onJoin, onLeave, actionLoading, onDetails,
}: {
  campaign: Campaign;
  onJoin: (id: string) => void;
  onLeave: (id: string) => void;
  actionLoading: string | null;
  onDetails: (id: string) => void;
}) {
  const [viewerState, setViewerState] = useState<{ images: string[]; idx: number } | null>(null);
  const [hovered, setHovered] = useState(false);
  const effStatus        = effectiveCampaignStatus(campaign.status, campaign.starts_at, campaign.ends_at);
  const isLoading        = actionLoading === campaign.id;
  const isActive         = effStatus === 'active' || effStatus === 'today';
  const isCompleted      = effStatus === 'completed';
  const isCancelled      = effStatus === 'cancelled';
  const canJoin          = !campaign.is_joined && !campaign.is_owner && !isCompleted && !isCancelled && effStatus !== 'pending_approval';
  const canLeave         = campaign.is_joined && (effStatus === 'upcoming' || effStatus === 'today');
  const alreadyJoined    = campaign.is_joined && isActive;
  const statusLabel      = STATUS_CFG[effStatus]?.label ?? effStatus;

  return (
    <>
      {viewerState && (
        <ImageViewer
          images={viewerState.images} index={viewerState.idx} title={campaign.name}
          onClose={() => setViewerState(null)}
          onPrev={() => setViewerState(v => v && v.idx > 0 ? { ...v, idx: v.idx - 1 } : v)}
          onNext={() => setViewerState(v => v && v.idx < v.images.length - 1 ? { ...v, idx: v.idx + 1 } : v)}
        />
      )}
      <div
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          background: hovered ? '#141217' : 'var(--col-card)',
          borderTop: `1px solid ${hovered ? 'rgba(201,169,110,0.22)' : '#1E1B21'}`,
          borderRight: `1px solid ${hovered ? 'rgba(201,169,110,0.22)' : '#1E1B21'}`,
          borderBottom: `1px solid ${hovered ? 'rgba(201,169,110,0.22)' : '#1E1B21'}`,
          borderLeft: `2px solid ${alreadyJoined ? 'var(--col-primary)' : isActive ? 'var(--col-primary)' : 'rgba(201,169,110,0.3)'}`,
          borderRadius: 2, overflow: 'hidden',
          display: 'flex', flexDirection: 'column',
          transition: 'background 0.25s, border-color 0.25s',
          animation: '_fadeUp 0.35s ease both',
        }}
      >
        {/* Banner photo */}
        {campaign.banner_url ? (
          <div
            onClick={() => setViewerState({ images: [campaign.banner_url!], idx: 0 })}
            style={{ height: 168, overflow: 'hidden', position: 'relative', flexShrink: 0, cursor: 'zoom-in' }}
          >
            <img
              src={campaign.banner_url} alt={campaign.name}
              onError={e => { (e.target as HTMLImageElement).parentElement!.style.display = 'none'; }}
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', transform: hovered ? 'scale(1.03)' : 'scale(1)', transition: 'transform 0.4s ease' }}
            />
            <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(9,8,10,0.75) 0%, transparent 55%)', pointerEvents: 'none' }} />
          </div>
        ) : (
          <div style={{
            height: 56, flexShrink: 0,
            background: isActive
              ? 'linear-gradient(135deg, rgba(201,169,110,0.1), rgba(201,169,110,0.03))'
              : 'rgba(255,255,255,0.02)',
            display: 'flex', alignItems: 'center', padding: '0 20px',
          }}>
            <div style={{ height: 1, flex: 1, background: 'linear-gradient(90deg, var(--col-primary), transparent)', opacity: 0.2 }} />
          </div>
        )}

        <div style={{ padding: '18px 20px 0', flex: 1, display: 'flex', flexDirection: 'column' }}>
          {/* Status + time meta */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: 5,
              padding: '4px 10px', borderRadius: 1,
              fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 600,
              letterSpacing: '0.14em', textTransform: 'uppercase',
              background: alreadyJoined ? 'rgba(201,169,110,0.14)' : 'rgba(201,169,110,0.08)',
              color: 'var(--col-primary)',
              border: `1px solid rgba(201,169,110,${alreadyJoined ? '0.3' : '0.18'})`,
            }}>
              <span style={{
                width: 5, height: 5, borderRadius: '50%', background: 'var(--col-primary)', flexShrink: 0,
                animation: isActive ? '_pulse 2s infinite' : 'none',
              }} />
              {alreadyJoined ? 'Joined' : statusLabel}
            </span>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'rgba(240,234,226,0.4)', letterSpacing: '0.08em' }}>
              {fmtDate(campaign.starts_at)}
            </span>
          </div>

          {/* Campaign name */}
          <div style={{
            fontFamily: 'var(--font-body)', fontSize: 17, fontWeight: 600,
            color: '#F0EAE2', lineHeight: 1.3, letterSpacing: '-0.01em', marginBottom: 8,
          }}>
            {campaign.name}
          </div>

          {/* Location */}
          {(campaign.address || campaign.area_name) && (
            <div style={{
              display: 'flex', alignItems: 'flex-start', gap: 6,
              fontFamily: 'var(--font-body)', fontSize: 13, color: 'rgba(240,234,226,0.62)',
              marginBottom: 6, lineHeight: 1.4,
            }}>
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} style={{ flexShrink: 0, marginTop: 1 }}>
                <path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0118 0z" /><circle cx="12" cy="10" r="3" />
              </svg>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {campaign.address || campaign.area_name}
              </span>
            </div>
          )}

          {/* Map link */}
          {campaign.latitude != null && campaign.longitude != null && (
            <a
              href={`https://www.google.com/maps?q=${campaign.latitude},${campaign.longitude}`}
              target="_blank" rel="noopener noreferrer"
              onClick={e => e.stopPropagation()}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 5,
                fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--col-primary)',
                textDecoration: 'none', letterSpacing: '0.12em', textTransform: 'uppercase',
                marginBottom: 10,
              }}
            >
              View on Map
              <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><path d="M7 17L17 7M17 7H7M17 7v10" /></svg>
            </a>
          )}

          {/* Description */}
          {campaign.description && (
            <p style={{
              fontFamily: 'var(--font-body)', fontSize: 13, color: 'rgba(240,234,226,0.62)',
              lineHeight: 1.7, margin: '0 0 12px',
              display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
            }}>
              {campaign.description}
            </p>
          )}

          {/* Location photos */}
          {campaign.location_photo_urls && campaign.location_photo_urls.length > 0 && (
            <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
              {campaign.location_photo_urls.slice(0, 3).map((url, i) => (
                <img
                  key={i} src={url} alt={`site ${i + 1}`}
                  onClick={() => setViewerState({ images: campaign.location_photo_urls!, idx: i })}
                  style={{ width: 60, height: 60, objectFit: 'cover', border: '1px solid rgba(201,169,110,0.15)', cursor: 'zoom-in', flexShrink: 0, borderRadius: 1 }}
                />
              ))}
            </div>
          )}

          {/* Dates row */}
          <div style={{ display: 'flex', gap: 20, marginBottom: 12 }}>
            {[{ label: 'Start', val: campaign.starts_at }, { label: 'End', val: campaign.ends_at }].map(d => (
              <div key={d.label}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 8, letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--col-text-dim)', marginBottom: 3 }}>{d.label}</div>
                <div style={{ fontFamily: 'var(--font-body)', fontSize: 13, fontWeight: 500, color: 'rgba(240,234,226,0.8)' }}>{fmtDate(d.val)}</div>
              </div>
            ))}
            <div style={{ marginLeft: 'auto' }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 8, letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--col-text-dim)', marginBottom: 3 }}>Members</div>
              <div style={{ fontFamily: 'var(--font-body)', fontSize: 13, fontWeight: 500, color: 'rgba(240,234,226,0.8)' }}>{campaign.participant_count}</div>
            </div>
          </div>

          <div style={{ flex: 1 }} />
        </div>

        {/* Action footer */}
        <div style={{ padding: '0 20px', paddingTop: 14, borderTop: '1px solid #1E1B21', marginTop: 16, display: 'flex', gap: 8, paddingBottom: 16 }}>
          <button
            onClick={() => onDetails(campaign.id)}
            style={{
              padding: '11px 16px', borderRadius: 1,
              border: '1px solid #2E2933', background: 'transparent',
              color: 'rgba(240,234,226,0.65)', fontFamily: 'var(--font-body)',
              fontSize: 11, fontWeight: 600, letterSpacing: '0.08em',
              textTransform: 'uppercase', cursor: 'pointer',
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              transition: 'border-color 0.2s, color 0.2s',
              whiteSpace: 'nowrap',
            }}
            onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.borderColor = 'rgba(201,169,110,0.35)'; (e.currentTarget as HTMLButtonElement).style.color = 'var(--col-primary)'; }}
            onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.borderColor = '#2E2933'; (e.currentTarget as HTMLButtonElement).style.color = 'rgba(240,234,226,0.65)'; }}
          >
            Details
          </button>

          {canJoin && (
            <button
              disabled={isLoading} onClick={() => onJoin(campaign.id)}
              style={{
                flex: 1, padding: '11px 16px', borderRadius: 1, border: 'none',
                background: isLoading ? 'rgba(201,169,110,0.5)' : 'var(--col-primary)',
                color: '#09080A', fontFamily: 'var(--font-body)',
                fontSize: 11, fontWeight: 700, letterSpacing: '0.1em',
                textTransform: 'uppercase', cursor: isLoading ? 'not-allowed' : 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7,
                transition: 'background 0.2s',
              }}
            >
              {isLoading ? <Spinner /> : (
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
                  <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" /><circle cx="9" cy="7" r="4" />
                  <line x1="19" y1="8" x2="19" y2="14" /><line x1="16" y1="11" x2="22" y2="11" />
                </svg>
              )}
              {isLoading ? 'Joining…' : 'Join Campaign →'}
            </button>
          )}

          {canLeave && (
            <button
              disabled={isLoading} onClick={() => onLeave(campaign.id)}
              style={{
                padding: '11px 14px', borderRadius: 1,
                border: '1px solid rgba(201,169,110,0.22)', background: 'transparent',
                color: 'rgba(240,234,226,0.6)', fontFamily: 'var(--font-body)',
                fontSize: 11, fontWeight: 600, letterSpacing: '0.08em',
                textTransform: 'uppercase', cursor: isLoading ? 'not-allowed' : 'pointer',
                opacity: isLoading ? 0.5 : 1,
              }}
            >
              {isLoading ? <Spinner /> : 'Leave'}
            </button>
          )}

          {alreadyJoined && !canLeave && (
            <div style={{
              flex: 1, display: 'flex', alignItems: 'center', gap: 7,
              padding: '11px 14px', borderRadius: 1,
              background: 'rgba(201,169,110,0.07)', border: '1px solid rgba(201,169,110,0.2)',
              fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '0.14em',
              textTransform: 'uppercase', color: 'var(--col-primary)',
            }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--col-primary)', animation: '_pulse 2s infinite', flexShrink: 0 }} />
              Participating
            </div>
          )}

          {isCompleted && (
            <div style={{
              flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
              padding: '11px 14px',
              fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '0.14em',
              textTransform: 'uppercase', color: 'rgba(240,234,226,0.35)',
            }}>
              Completed
            </div>
          )}
        </div>
      </div>
    </>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function CampaignsPage() {
  const router = useRouter();
  const { user, isLoading: authLoading } = useAuth();

  const [allCampaigns, setAllCampaigns]       = useState<Campaign[]>([]);
  const [tab, setTab]                         = useState('all');
  const [loading, setLoading]                 = useState(true);
  const [refreshing, setRefreshing]           = useState(false);
  const [error, setError]                     = useState('');
  const [actionLoading, setActionLoading]     = useState<string | null>(null);
  const [actionError, setActionError]         = useState<Record<string, string>>({});
  const [actionSuccess, setActionSuccess]     = useState<Record<string, string>>({});
  const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(null);
  const loaderVisible = usePageTransitionLoader(loading);

  const campaigns = tab === 'all' ? allCampaigns
    : tab === 'past' ? allCampaigns.filter(c => c.status === 'completed')
    : allCampaigns.filter(c => c.status === tab);

  useEffect(() => {
    if (!authLoading && !user) router.replace('/auth/login');
  }, [authLoading, user, router]);

  const fetchCampaigns = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    setError('');
    try {
      const res = await fetch('/api/campaigns?limit=100', { credentials: 'include' });
      if (!res.ok) throw new Error(await res.text());
      const data = await res.json();
      setAllCampaigns(data.campaigns || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load campaigns');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { if (user) fetchCampaigns(); }, [fetchCampaigns, user]);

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
    setAllCampaigns(prev => prev.map(c => c.id === id ? { ...c, is_joined: true, participant_count: c.participant_count + 1 } : c));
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
    setAllCampaigns(prev => prev.map(c => c.id === id ? { ...c, is_joined: false, participant_count: Math.max(0, c.participant_count - 1) } : c));
  });

  const handleModalJoinLeave = (id: string, joined: boolean, countDelta: number) => {
    setAllCampaigns(prev => prev.map(c => c.id === id ? { ...c, is_joined: joined, participant_count: Math.max(0, c.participant_count + countDelta) } : c));
  };

  if (authLoading || !user) return null;

  return (
    <main style={{
      paddingTop: 76, paddingBottom: 60, minHeight: '100vh',
      background: 'radial-gradient(ellipse 860px 460px at 50% 0%, rgba(201,169,110,0.07), transparent 70%), var(--col-bg)',
    }}>
      <style>{SPIN}</style>
      <div style={{ maxWidth: 1100, margin: '0 auto', padding: '0 24px' }}>

        {/* ── Page header ── */}
        <div style={{ marginBottom: 20 }}>
          <div style={{
            fontFamily: 'var(--font-mono)', fontSize: 9, letterSpacing: '0.22em',
            textTransform: 'uppercase', color: 'var(--col-primary)', opacity: 0.7, marginBottom: 6,
          }}>
            Community Events
          </div>
          <h1 style={{
            fontFamily: 'var(--font-display)', fontSize: 'clamp(2rem, 3.5vw, 2.8rem)',
            fontWeight: 300, color: 'var(--col-text)', letterSpacing: '-0.04em',
            lineHeight: 1.05, margin: 0,
          }}>
            Cleanup Campaigns<span style={{ color: 'var(--col-primary)' }}>.</span>
          </h1>
        </div>

        {/* ── Tab strip + count + refresh ── */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20, flexWrap: 'wrap' }}>
          <div style={{
            padding: '10px 18px', borderRadius: 2,
            border: '1px solid #1E1B21', background: 'transparent', marginRight: 4,
          }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9, letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--col-text-dim)', marginBottom: 2 }}>
              {TABS.find(t => t.value === tab)?.label ?? 'All'}
            </div>
            <div style={{
              fontFamily: 'var(--font-display)', fontWeight: 300,
              fontSize: 36, lineHeight: 1, letterSpacing: '-0.04em', color: '#F0EAE2',
            }}>
              {loading ? '—' : campaigns.length}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', flex: 1 }}>
            {TABS.map(t => (
              <button
                key={t.value}
                onClick={() => setTab(t.value)}
                style={{
                  padding: '7px 14px', borderRadius: 1, cursor: 'pointer',
                  fontFamily: 'var(--font-mono)', fontSize: 9, fontWeight: 600,
                  letterSpacing: '0.14em', textTransform: 'uppercase',
                  border: `1px solid ${tab === t.value ? 'rgba(201,169,110,0.5)' : '#2E2933'}`,
                  background: tab === t.value ? 'rgba(201,169,110,0.08)' : 'transparent',
                  color: tab === t.value ? 'var(--col-primary)' : 'rgba(240,234,226,0.45)',
                  transition: 'all 0.18s',
                }}
              >
                {t.label}
              </button>
            ))}
          </div>

          <button
            onClick={() => fetchCampaigns(true)}
            disabled={refreshing || loading}
            style={{
              padding: '10px 14px', cursor: 'pointer',
              border: '1px solid #1E1B21', background: 'transparent',
              borderRadius: 2, display: 'flex', alignItems: 'center', gap: 6,
              opacity: refreshing ? 0.5 : 1, transition: 'border-color 0.2s',
            }}
            onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.borderColor = 'rgba(201,169,110,0.3)'; }}
            onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.borderColor = '#1E1B21'; }}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="rgba(240,234,226,0.4)" strokeWidth={2}
              style={{ animation: refreshing ? '_cspin 0.8s linear infinite' : 'none' }}>
              <polyline points="23 4 23 10 17 10" /><polyline points="1 20 1 14 7 14" />
              <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
            </svg>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 8, letterSpacing: '0.16em', textTransform: 'uppercase', color: 'rgba(240,234,226,0.4)' }}>
              Refresh
            </span>
          </button>
        </div>

        {error && (
          <div style={{
            padding: '13px 16px', borderLeft: '2px solid var(--col-primary)',
            background: 'rgba(201,169,110,0.06)',
            fontFamily: 'var(--font-body)', fontSize: 14,
            color: 'rgba(240,234,226,0.9)', marginBottom: 24,
          }}>{error}</div>
        )}

        <PageLoader visible={loaderVisible} />

        {loading && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, color: 'var(--col-text-dim)', padding: '48px 0' }}>
            <div style={{ width: 16, height: 16, border: '1.5px solid #2E2933', borderTopColor: 'var(--col-primary)', borderRadius: '50%', animation: '_cspin 0.8s linear infinite' }} />
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '0.16em', textTransform: 'uppercase' }}>
              Loading campaigns…
            </span>
          </div>
        )}

        {!loading && !error && campaigns.length === 0 && (
          <div style={{ padding: '80px 0' }}>
            <div style={{ width: '100%', height: 1, background: 'var(--col-primary)', opacity: 0.12, marginBottom: 48 }} />
            <div style={{ textAlign: 'center' }}>
              <div style={{
                fontFamily: 'var(--font-display)', fontStyle: 'italic', fontWeight: 300,
                fontSize: 'clamp(2rem, 4vw, 3rem)', letterSpacing: '-0.03em',
                color: 'rgba(240,234,226,0.22)', marginBottom: 16,
              }}>
                No campaigns found.
              </div>
              <div style={{
                fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '0.2em',
                textTransform: 'uppercase', color: 'var(--col-primary)', opacity: 0.45,
              }}>
                {tab === 'all' ? 'New campaigns are posted regularly' : `No ${tab} campaigns right now`}
              </div>
            </div>
            <div style={{ width: '100%', height: 1, background: 'var(--col-primary)', opacity: 0.12, marginTop: 48 }} />
          </div>
        )}

        {!loading && campaigns.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 16, alignItems: 'start' }}>
            {campaigns.map((c, i) => (
              <div key={c.id} style={{ animationDelay: `${i * 45}ms` }}>
                {(actionError[c.id] || actionSuccess[c.id]) && (
                  <div style={{
                    marginBottom: 8, padding: '10px 14px',
                    borderLeft: '2px solid var(--col-primary)',
                    background: 'rgba(201,169,110,0.06)',
                    fontFamily: 'var(--font-body)', fontSize: 13,
                    fontWeight: 500, color: 'var(--col-primary)',
                  }}>
                    {actionError[c.id] || actionSuccess[c.id]}
                  </div>
                )}
                <CampaignCard
                  campaign={c}
                  onJoin={handleJoin}
                  onLeave={handleLeave}
                  actionLoading={actionLoading}
                  onDetails={setSelectedCampaignId}
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Campaign Detail Modal ── */}
      {selectedCampaignId && (
        <CampaignDetailModal
          campaignId={selectedCampaignId}
          onClose={() => setSelectedCampaignId(null)}
          onJoinLeave={handleModalJoinLeave}
        />
      )}
    </main>
  );
}
