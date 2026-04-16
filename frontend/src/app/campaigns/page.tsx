'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { getCsrfToken } from '@/lib/auth-utils';
import ImageViewer from '@/components/ImageViewer';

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

// ─── Constants ────────────────────────────────────────────────────────────────

const SPIN = `@keyframes _cspin { to { transform: rotate(360deg); } }
@keyframes _pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }`;

const STATUS_CFG = {
  upcoming:         { bg: 'rgba(96,165,250,0.1)',   text: '#60a5fa', border: 'rgba(96,165,250,0.25)',   label: 'Upcoming' },
  active:           { bg: 'rgba(52,211,153,0.1)',   text: '#34d399', border: 'rgba(52,211,153,0.25)',   label: 'Active' },
  completed:        { bg: 'rgba(148,163,184,0.1)',  text: '#94a3b8', border: 'rgba(148,163,184,0.25)',  label: 'Completed' },
  cancelled:        { bg: 'rgba(220,38,38,0.1)',    text: '#f87171', border: 'rgba(220,38,38,0.25)',    label: 'Cancelled' },
  pending_approval: { bg: 'rgba(251,191,36,0.1)',   text: '#fbbf24', border: 'rgba(251,191,36,0.25)',   label: 'Pending Approval' },
} as const;

const TABS = [
  { value: 'all',       label: 'All' },
  { value: 'active',    label: 'Active' },
  { value: 'upcoming',  label: 'Upcoming' },
  { value: 'completed', label: 'Completed' },
  { value: 'past',      label: 'Past' },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtDate(d: string) {
  return new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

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

// ─── Campaign Card ────────────────────────────────────────────────────────────

function CampaignCard({
  campaign,
  onJoin,
  onLeave,
  actionLoading,
}: {
  campaign: Campaign;
  onJoin: (id: string) => void;
  onLeave: (id: string) => void;
  actionLoading: string | null;
}) {
  const [viewerState, setViewerState] = useState<{ images: string[]; idx: number } | null>(null);
  const isLoading   = actionLoading === campaign.id;
  const isActive    = campaign.status === 'active';
  const isCompleted = campaign.status === 'completed';
  const isCancelled = campaign.status === 'cancelled';
  const canJoin     = !campaign.is_joined && !campaign.is_owner && !isCompleted && !isCancelled;
  const canLeave    = campaign.is_joined && campaign.status === 'upcoming';
  const alreadyJoinedActive = campaign.is_joined && isActive;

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
    <div style={{
      background: 'var(--col-card)',
      border: `1px solid ${alreadyJoinedActive ? 'rgba(52,211,153,0.3)' : 'var(--col-border)'}`,
      borderRadius: 12, overflow: 'hidden', display: 'flex', flexDirection: 'column', minHeight: 400,
    }}>
      {/* Banner */}
      {campaign.banner_url ? (
        <div
          onClick={() => setViewerState({ images: [campaign.banner_url!], idx: 0 })}
          style={{ height: 200, overflow: 'hidden', position: 'relative', flexShrink: 0, cursor: 'zoom-in' }}
        >
          <img src={campaign.banner_url} alt={campaign.name}
            style={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform 0.2s' }}
            onMouseEnter={e => { (e.target as HTMLImageElement).style.transform = 'scale(1.03)'; }}
            onMouseLeave={e => { (e.target as HTMLImageElement).style.transform = 'scale(1)'; }}
            onError={e => { (e.target as HTMLImageElement).parentElement!.style.display = 'none'; }} />
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to bottom,transparent 40%,rgba(0,0,0,0.6))', pointerEvents: 'none' }} />
        </div>
      ) : (
        <div style={{
          height: 90, display: 'flex', alignItems: 'center', padding: '0 20px', flexShrink: 0,
          background: isActive
            ? 'linear-gradient(135deg,rgba(52,211,153,0.09),rgba(16,185,129,0.03))'
            : 'linear-gradient(135deg,rgba(255,255,255,0.04),transparent)',
        }}>
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.2}
            strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.15 }}>
            <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" /><circle cx="9" cy="7" r="4" />
            <path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" />
          </svg>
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
                onClick={() => setViewerState({ images: campaign.location_photo_urls!, idx: i })}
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

        {/* Dates */}
        <div style={{ display: 'flex', gap: 14, fontSize: '0.7rem', flexWrap: 'wrap' }}>
          <div>
            <div style={{ color: 'var(--col-text-dim)', fontWeight: 600, fontSize: '0.6rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Start</div>
            <div style={{ color: 'var(--col-text)', fontWeight: 500, marginTop: 1 }}>{fmtDate(campaign.starts_at)}</div>
          </div>
          <div>
            <div style={{ color: 'var(--col-text-dim)', fontWeight: 600, fontSize: '0.6rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>End</div>
            <div style={{ color: 'var(--col-text)', fontWeight: 500, marginTop: 1 }}>{fmtDate(campaign.ends_at)}</div>
          </div>
        </div>

        {/* Participant count */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: '0.72rem', color: 'var(--col-text-muted)' }}>
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
            <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" /><circle cx="9" cy="7" r="4" />
            <path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" />
          </svg>
          {campaign.participant_count} participant{campaign.participant_count !== 1 ? 's' : ''}
        </div>

        {/* Already joined + active */}
        {alreadyJoinedActive && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: 6, padding: '6px 10px',
            background: 'rgba(52,211,153,0.07)', border: '1px solid rgba(52,211,153,0.2)',
            borderRadius: 6, fontSize: '0.7rem', color: '#34d399', fontWeight: 600,
          }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#34d399', animation: '_pulse 2s infinite' }} />
            Already Joined — Participating
          </div>
        )}

        {/* Actions */}
        <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginTop: 'auto', paddingTop: 10, borderTop: '1px solid var(--col-border)' }}>
          <Link
            href={`/campaigns/${campaign.id}`}
            style={{
              padding: '7px 12px',
              borderRadius: 7,
              border: '1px solid var(--col-border)',
              background: 'transparent',
              color: 'var(--col-text-muted)',
              fontSize: '0.75rem',
              fontWeight: 600,
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            View Details
          </Link>
          {canJoin && (
            <button disabled={isLoading} onClick={() => onJoin(campaign.id)} style={{
              flex: 1, minWidth: 80, padding: '7px 14px', borderRadius: 7, border: 'none',
              background: isActive ? 'rgba(52,211,153,0.15)' : 'rgba(200,169,110,0.15)',
              color: isActive ? '#34d399' : '#c8a96e',
              fontSize: '0.78rem', fontWeight: 700, cursor: isLoading ? 'not-allowed' : 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
              opacity: isLoading ? 0.6 : 1,
            }}>
              {isLoading ? <Spinner color={isActive ? '#34d399' : '#c8a96e'} /> : (
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
                  <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" /><circle cx="9" cy="7" r="4" />
                  <line x1="19" y1="8" x2="19" y2="14" /><line x1="16" y1="11" x2="22" y2="11" />
                </svg>
              )}
              Join Campaign
            </button>
          )}

          {canLeave && (
            <button disabled={isLoading} onClick={() => onLeave(campaign.id)} style={{
              padding: '7px 12px', borderRadius: 7,
              border: '1px solid rgba(148,163,184,0.2)', background: 'transparent',
              color: 'var(--col-text-muted)', fontSize: '0.75rem', fontWeight: 600,
              cursor: isLoading ? 'not-allowed' : 'pointer', opacity: isLoading ? 0.6 : 1,
            }}>
              {isLoading ? <Spinner /> : 'Leave'}
            </button>
          )}
        </div>
      </div>
    </div>
    </>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function CampaignsPage() {
  const router = useRouter();
  const { user, isLoading: authLoading } = useAuth();

  const [campaigns, setCampaigns]         = useState<Campaign[]>([]);
  const [tab, setTab]                     = useState('all');
  const [loading, setLoading]             = useState(true);
  const [error, setError]                 = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [actionError, setActionError]     = useState<Record<string, string>>({});
  const [actionSuccess, setActionSuccess] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/auth/login');
    }
  }, [authLoading, user, router]);

  const fetchCampaigns = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      let url: string;
      if (tab === 'all') {
        url = '/api/campaigns?limit=50';
      } else if (tab === 'past') {
        url = '/api/campaigns?status=completed&limit=50';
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

  useEffect(() => {
    if (user) fetchCampaigns();
  }, [fetchCampaigns, user]);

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

  if (authLoading || !user) return null;

  return (
    <main style={{ padding: '80px 24px 48px', maxWidth: 1100, margin: '0 auto', fontFamily: 'Inter, sans-serif' }}>
      <style>{SPIN}</style>

      {/* Header */}
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--col-text)', letterSpacing: '-0.02em', marginBottom: 6 }}>
          Cleanup Campaigns
        </h1>
        <p style={{ fontSize: '0.83rem', color: 'var(--col-text-muted)' }}>
          Browse and join community cleanup events in your area
        </p>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 20, alignItems: 'center', flexWrap: 'wrap' }}>
        {TABS.map(t => (
          <button key={t.value} onClick={() => setTab(t.value)} style={{
            padding: '5px 16px', borderRadius: 6, border: '1px solid',
            fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer',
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

      {/* Error */}
      {error && (
        <div style={{ padding: '12px 16px', background: 'rgba(220,38,38,0.09)', border: '1px solid rgba(220,38,38,0.18)', borderRadius: 6, color: '#f87171', fontSize: '0.82rem', marginBottom: 20 }}>
          {error}
        </div>
      )}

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
          <p style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--col-text)', marginBottom: 6 }}>No campaigns found</p>
          <p style={{ fontSize: '0.8rem' }}>
            {tab === 'all' ? 'No active campaigns at the moment.' : `No ${tab} campaigns right now.`}
          </p>
        </div>
      )}

      {/* Campaign grid */}
      {!loading && campaigns.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(300px,1fr))', gap: 16 }}>
          {campaigns.map(c => (
            <div key={c.id}>
              {(actionError[c.id] || actionSuccess[c.id]) && (
                <div style={{
                  marginBottom: 6, padding: '7px 12px', borderRadius: 6, fontSize: '0.75rem', fontWeight: 600,
                  background: actionError[c.id] ? 'rgba(220,38,38,0.08)' : 'rgba(52,211,153,0.08)',
                  border: `1px solid ${actionError[c.id] ? 'rgba(220,38,38,0.2)' : 'rgba(52,211,153,0.2)'}`,
                  color: actionError[c.id] ? '#f87171' : '#34d399',
                }}>
                  {actionError[c.id] || actionSuccess[c.id]}
                </div>
              )}
              <CampaignCard
                campaign={c}
                onJoin={handleJoin}
                onLeave={handleLeave}
                actionLoading={actionLoading}
              />
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
