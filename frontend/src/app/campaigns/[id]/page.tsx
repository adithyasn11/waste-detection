'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import ProtectedRoute from '@/components/ProtectedRoute';
import ImageViewer from '@/components/ImageViewer';
import { getCsrfToken } from '@/lib/auth-utils';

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

const STATUS_CFG = {
  upcoming:         { bg: 'rgba(96,165,250,0.1)', text: '#60a5fa', border: 'rgba(96,165,250,0.25)', label: 'Upcoming' },
  active:           { bg: 'rgba(52,211,153,0.1)', text: '#34d399', border: 'rgba(52,211,153,0.25)', label: 'Active' },
  completed:        { bg: 'rgba(148,163,184,0.1)', text: '#94a3b8', border: 'rgba(148,163,184,0.25)', label: 'Completed' },
  cancelled:        { bg: 'rgba(220,38,38,0.1)', text: '#f87171', border: 'rgba(220,38,38,0.25)', label: 'Cancelled' },
  pending_approval: { bg: 'rgba(251,191,36,0.1)', text: '#fbbf24', border: 'rgba(251,191,36,0.25)', label: 'Pending Approval' },
} as const;

const SPIN = `@keyframes _detailspin { to { transform: rotate(360deg); } }`;

function fmtDateTime(d: string) {
  return new Date(d).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function StatusBadge({ status }: { status: Campaign['status'] }) {
  const c = STATUS_CFG[status] ?? STATUS_CFG.upcoming;
  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: 6,
      padding: '4px 12px',
      borderRadius: 20,
      fontSize: '0.67rem',
      fontWeight: 700,
      textTransform: 'uppercase',
      letterSpacing: '0.08em',
      background: c.bg,
      color: c.text,
      border: `1px solid ${c.border}`,
    }}>
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: c.text }} />
      {c.label}
    </span>
  );
}

function CampaignDetailContent() {
  const params = useParams();
  const router = useRouter();
  const campaignId = Array.isArray(params?.id) ? params.id[0] : params?.id;

  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [viewerState, setViewerState] = useState<{ images: string[]; idx: number } | null>(null);

  const load = useCallback(async () => {
    if (!campaignId) return;
    setLoading(true);
    setError('');
    try {
      const [campRes, boardRes] = await Promise.all([
        fetch(`/api/campaigns/${campaignId}`, { credentials: 'include' }),
        fetch(`/api/campaigns/${campaignId}/leaderboard?limit=10`, { credentials: 'include' }),
      ]);

      if (!campRes.ok) {
        const body = await campRes.json().catch(() => ({}));
        throw new Error(body.detail || 'Failed to load campaign');
      }

      const campData = await campRes.json();
      setCampaign(campData);

      if (boardRes.ok) {
        const boardData = await boardRes.json();
        setLeaderboard(boardData.leaderboard || []);
      } else {
        setLeaderboard([]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load campaign details');
    } finally {
      setLoading(false);
    }
  }, [campaignId]);

  useEffect(() => {
    void load();
  }, [load]);

  const canJoin = useMemo(() => {
    if (!campaign) return false;
    if (campaign.is_owner || campaign.is_joined) return false;
    return campaign.status !== 'completed' && campaign.status !== 'cancelled' && campaign.status !== 'pending_approval';
  }, [campaign]);

  const canLeave = useMemo(() => {
    if (!campaign) return false;
    return campaign.is_joined && campaign.status === 'upcoming';
  }, [campaign]);

  async function doJoin() {
    if (!campaign) return;
    setBusy(true);
    setError('');
    try {
      const csrf = getCsrfToken();
      const res = await fetch(`/api/campaigns/${campaign.id}/join`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.detail || 'Failed to join campaign');
      }
      setCampaign(prev => prev ? {
        ...prev,
        is_joined: true,
        participant_count: (prev.participant_count || 0) + 1,
      } : prev);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to join campaign');
    } finally {
      setBusy(false);
    }
  }

  async function doLeave() {
    if (!campaign) return;
    setBusy(true);
    setError('');
    try {
      const csrf = getCsrfToken();
      const res = await fetch(`/api/campaigns/${campaign.id}/leave`, {
        method: 'DELETE',
        credentials: 'include',
        headers: csrf ? { 'X-CSRF-Token': csrf } : {},
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.detail || 'Failed to leave campaign');
      }
      setCampaign(prev => prev ? {
        ...prev,
        is_joined: false,
        participant_count: Math.max(0, (prev.participant_count || 1) - 1),
      } : prev);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to leave campaign');
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <main style={{ padding: '100px 24px', maxWidth: 960, margin: '0 auto', color: 'var(--col-text-muted)' }}>
        <style>{SPIN}</style>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 14, height: 14, border: '2px solid var(--col-border)', borderTopColor: '#c8a96e', borderRadius: '50%', animation: '_detailspin 0.7s linear infinite' }} />
          Loading campaign details…
        </div>
      </main>
    );
  }

  if (!campaign) {
    return (
      <main style={{ padding: '100px 24px', maxWidth: 960, margin: '0 auto' }}>
        <p style={{ color: '#f87171' }}>{error || 'Campaign not found.'}</p>
        <Link href="/campaigns" style={{ color: '#60a5fa', fontSize: '0.85rem' }}>
          ← Back to campaigns
        </Link>
      </main>
    );
  }

  const images = [
    ...(campaign.banner_url ? [campaign.banner_url] : []),
    ...((campaign.location_photo_urls || []).filter(Boolean)),
  ];

  return (
    <main style={{ padding: '82px 24px 48px', maxWidth: 960, margin: '0 auto', fontFamily: 'Inter, sans-serif' }}>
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

      <div style={{ marginBottom: 20 }}>
        <button
          onClick={() => router.push('/campaigns')}
          style={{ background: 'none', border: 'none', color: '#60a5fa', cursor: 'pointer', padding: 0, fontSize: '0.8rem' }}
        >
          ← Back to campaigns
        </button>
      </div>

      {error && (
        <div style={{ padding: '10px 14px', marginBottom: 16, borderRadius: 8, border: '1px solid rgba(220,38,38,0.2)', background: 'rgba(220,38,38,0.08)', color: '#f87171', fontSize: '0.8rem' }}>
          {error}
        </div>
      )}

      <div style={{ borderRadius: 12, border: '1px solid var(--col-border)', overflow: 'hidden', background: 'var(--col-card)' }}>
        {campaign.banner_url && (
          <div onClick={() => setViewerState({ images: [campaign.banner_url!], idx: 0 })} style={{ cursor: 'zoom-in', maxHeight: 320, overflow: 'hidden' }}>
            <img src={campaign.banner_url} alt={campaign.name} style={{ width: '100%', display: 'block', objectFit: 'cover' }} />
          </div>
        )}

        <div style={{ padding: '22px 24px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
            <div>
              <h1 style={{ margin: 0, fontSize: '1.45rem', color: 'var(--col-text)', letterSpacing: '-0.02em' }}>{campaign.name}</h1>
              {(campaign.address || campaign.area_name) && (
                <p style={{ margin: '6px 0 0', color: 'var(--col-text-muted)', fontSize: '0.82rem' }}>
                  📍 {campaign.address || campaign.area_name}
                </p>
              )}
            </div>
            <StatusBadge status={campaign.status} />
          </div>

          {campaign.description && (
            <p style={{ margin: 0, color: 'var(--col-text-muted)', lineHeight: 1.65, fontSize: '0.85rem' }}>
              {campaign.description}
            </p>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
            <div style={{ border: '1px solid var(--col-border)', borderRadius: 8, padding: 10 }}>
              <div style={{ fontSize: '0.64rem', color: 'var(--col-text-dim)', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700 }}>Starts</div>
              <div style={{ marginTop: 3, color: 'var(--col-text)', fontSize: '0.8rem' }}>{fmtDateTime(campaign.starts_at)}</div>
            </div>
            <div style={{ border: '1px solid var(--col-border)', borderRadius: 8, padding: 10 }}>
              <div style={{ fontSize: '0.64rem', color: 'var(--col-text-dim)', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700 }}>Ends</div>
              <div style={{ marginTop: 3, color: 'var(--col-text)', fontSize: '0.8rem' }}>{fmtDateTime(campaign.ends_at)}</div>
            </div>
            <div style={{ border: '1px solid var(--col-border)', borderRadius: 8, padding: 10 }}>
              <div style={{ fontSize: '0.64rem', color: 'var(--col-text-dim)', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700 }}>Participants</div>
              <div style={{ marginTop: 3, color: 'var(--col-text)', fontSize: '0.8rem' }}>
                {campaign.participant_count} participant{campaign.participant_count !== 1 ? 's' : ''}
              </div>
            </div>
          </div>

          {campaign.latitude != null && campaign.longitude != null && (
            <a
              href={`https://www.google.com/maps?q=${campaign.latitude},${campaign.longitude}`}
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: '#60a5fa', fontSize: '0.78rem', textDecoration: 'none', display: 'inline-flex', gap: 6, alignItems: 'center' }}
            >
              View on Map ↗
            </a>
          )}

          {images.length > 1 && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {images.map((url, i) => (
                <img
                  key={`${url}-${i}`}
                  src={url}
                  alt={`Campaign image ${i + 1}`}
                  onClick={() => setViewerState({ images, idx: i })}
                  style={{ width: 92, height: 72, objectFit: 'cover', borderRadius: 6, border: '1px solid var(--col-border)', cursor: 'zoom-in' }}
                />
              ))}
            </div>
          )}

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', borderTop: '1px solid var(--col-border)', paddingTop: 14 }}>
            {canJoin && (
              <button
                disabled={busy}
                onClick={doJoin}
                style={{ padding: '8px 16px', borderRadius: 7, border: 'none', background: 'rgba(52,211,153,0.15)', color: '#34d399', fontSize: '0.8rem', fontWeight: 700, cursor: busy ? 'not-allowed' : 'pointer', opacity: busy ? 0.6 : 1 }}
              >
                {busy ? 'Joining…' : 'Join Campaign'}
              </button>
            )}
            {canLeave && (
              <button
                disabled={busy}
                onClick={doLeave}
                style={{ padding: '8px 16px', borderRadius: 7, border: '1px solid var(--col-border)', background: 'transparent', color: 'var(--col-text-muted)', fontSize: '0.8rem', fontWeight: 600, cursor: busy ? 'not-allowed' : 'pointer', opacity: busy ? 0.6 : 1 }}
              >
                {busy ? 'Leaving…' : 'Leave Campaign'}
              </button>
            )}
            {campaign.is_joined && campaign.status === 'active' && (
              <span style={{ padding: '8px 12px', borderRadius: 7, border: '1px solid rgba(52,211,153,0.2)', background: 'rgba(52,211,153,0.08)', color: '#34d399', fontSize: '0.77rem', fontWeight: 600 }}>
                You are participating in this active campaign.
              </span>
            )}
          </div>
        </div>
      </div>

      <section style={{ marginTop: 22, border: '1px solid var(--col-border)', background: 'var(--col-card)', borderRadius: 12, padding: '18px 20px' }}>
        <h2 style={{ margin: 0, marginBottom: 14, fontSize: '1rem', color: 'var(--col-text)' }}>Leaderboard</h2>
        {leaderboard.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--col-text-muted)', fontSize: '0.82rem' }}>No participant activity yet.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {leaderboard.map((entry, idx) => {
              const user = Array.isArray(entry.users) ? entry.users[0] : entry.users;
              const displayName = user?.full_name || 'Participant';
              return (
                <div key={`${entry.user_id}-${idx}`} style={{ display: 'grid', gridTemplateColumns: '34px 1fr auto', alignItems: 'center', gap: 10, padding: '8px 10px', borderRadius: 8, border: '1px solid var(--col-border)', background: 'var(--col-surface)' }}>
                  <div style={{ color: 'var(--col-text-dim)', fontSize: '0.78rem', fontWeight: 700 }}>#{idx + 1}</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    {user?.avatar_url ? (
                      <img src={user.avatar_url} alt={displayName} style={{ width: 24, height: 24, borderRadius: '50%', objectFit: 'cover' }} />
                    ) : (
                      <div style={{ width: 24, height: 24, borderRadius: '50%', background: 'rgba(200,169,110,0.15)', color: '#c8a96e', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.68rem', fontWeight: 700 }}>
                        {displayName[0]?.toUpperCase() || 'P'}
                      </div>
                    )}
                    <span style={{ color: 'var(--col-text)', fontSize: '0.8rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{displayName}</span>
                  </div>
                  <div style={{ color: 'var(--col-text-muted)', fontSize: '0.76rem', fontWeight: 600 }}>
                    {entry.reports_submitted || 0} report{(entry.reports_submitted || 0) !== 1 ? 's' : ''}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}

export default function CampaignDetailPage() {
  return (
    <ProtectedRoute roles={['user', 'reporter', 'admin']}>
      <CampaignDetailContent />
    </ProtectedRoute>
  );
}
