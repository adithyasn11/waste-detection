'use client';

import { useEffect, useState, useCallback } from 'react';
import { getCsrfToken } from '@/lib/auth-utils';
import styles from '../admin.module.css';
import taskStyles from '../cleanup/cleanup.module.css';

type CampaignStatus = 'upcoming' | 'active' | 'completed' | 'cancelled' | 'pending_approval';

interface UserProfile {
  id: string;
  full_name: string | null;
  email: string | null;
  avatar_url: string | null;
  role: string;
  bio?: string | null;
  location?: string | null;
  organisation?: string | null;
  phone?: string | null;
  trust_tier?: string | null;
  trust_points?: number | null;
  reporter_verified?: boolean;
  is_suspended?: boolean;
  created_at?: string | null;
}

interface Campaign {
  id: string;
  name: string;
  description: string | null;
  banner_url: string | null;
  area_name: string | null;
  starts_at: string;
  ends_at: string;
  status: CampaignStatus;
  rejection_reason?: string | null;
  total_participants: number;
  total_reports: number;
  total_waste_kg: number;
  total_cleanups: number;
  created_by: string;
  approved_by?: string | null;
  approved_at?: string | null;
  created_at: string;
  participant_count: number;
  latitude?: number | null;
  longitude?: number | null;
  address?: string | null;
  location_photo_urls?: string[] | null;
  creator_profile?: UserProfile | null;
  approved_by_profile?: UserProfile | null;
}

interface CampaignParticipant {
  id: string;
  user_id: string;
  joined_at: string;
  reports_submitted: number;
  user?: UserProfile | null;
}

interface CampaignDetailPayload {
  campaign: Campaign;
  creator_profile: UserProfile | null;
  approved_by_profile: UserProfile | null;
  participants: CampaignParticipant[];
  data_sources: {
    reports: string;
    cleanups: string;
    waste_kg: string;
  };
}

const STATUS_CFG: Record<CampaignStatus, { bg: string; text: string; border: string; label: string }> = {
  upcoming: { bg: 'rgba(96,165,250,0.12)', text: '#60a5fa', border: 'rgba(96,165,250,0.25)', label: 'Upcoming' },
  active: { bg: 'rgba(52,211,153,0.12)', text: '#34d399', border: 'rgba(52,211,153,0.25)', label: 'Active' },
  completed: { bg: 'rgba(148,163,184,0.12)', text: '#94a3b8', border: 'rgba(148,163,184,0.25)', label: 'Completed' },
  cancelled: { bg: 'rgba(220,38,38,0.12)', text: '#f87171', border: 'rgba(220,38,38,0.25)', label: 'Cancelled' },
  pending_approval: { bg: 'rgba(251,191,36,0.12)', text: '#fbbf24', border: 'rgba(251,191,36,0.25)', label: 'Pending Approval' },
};

const STATUS_COLOR: Record<CampaignStatus, string> = {
  upcoming: '#60a5fa',
  active: '#34d399',
  completed: '#94a3b8',
  cancelled: '#f87171',
  pending_approval: '#fbbf24',
};

const STATUS_TABS = [
  { value: '', label: 'All' },
  { value: 'pending_approval', label: 'Pending Approval' },
  { value: 'active', label: 'Active' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

function fmtDate(d: string | null | undefined): string {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function fmtDateTime(d: string | null | undefined): string {
  if (!d) return '—';
  return new Date(d).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function timeAgo(d: string | null | undefined): string {
  if (!d) return '—';
  const diff = Date.now() - new Date(d).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function initials(name: string | null, email: string | null): string {
  if (name) {
    const parts = name.trim().split(' ');
    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  }
  if (email) return email.slice(0, 2).toUpperCase();
  return '??';
}

function sourceLabel(source: string | null | undefined): string {
  switch (source) {
    case 'reports_campaign_id':
      return 'reports table';
    case 'participant_reports_submitted':
      return 'participant submissions';
    case 'cleanup_report_links':
      return 'cleanup report links';
    case 'reports_people_window':
      return 'team reports by time+location';
    case 'cleanup_tasks_campaign_id':
      return 'cleanup tasks table';
    case 'cleanup_tasks_people_window':
      return 'team cleanup tasks by time+location';
    case 'reports_estimated_waste':
      return 'report waste estimates';
    case 'inferred_report_estimates':
      return 'inferred report estimates';
    case 'impact_log':
      return 'impact log';
    case 'campaign_totals':
      return 'campaign stored totals';
    default:
      return 'not linked yet';
  }
}

function deriveAreaName(areaName?: string | null, address?: string | null, latitude?: number | null, longitude?: number | null): string {
  const direct = (areaName || '').trim();
  if (direct) return direct;

  const addr = (address || '').trim();
  if (addr) {
    const parts = addr
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length > 0) {
      const first = parts[0].toLowerCase();
      const hasStreetLike = [' road', ' rd', ' street', ' st', ' avenue', ' ave', ' lane', ' ln', ' drive', ' dr', ' highway', ' hwy']
        .some((marker) => (` ${first} `).includes(marker));
      if (hasStreetLike && parts[1]) return parts[1];
      return parts[0];
    }
  }

  if (latitude != null && longitude != null) {
    return `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
  }
  return 'Not available';
}

function StatusBadge({ status }: { status: CampaignStatus }) {
  const c = STATUS_CFG[status];
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 5,
        padding: '3px 10px',
        borderRadius: 20,
        fontSize: '0.63rem',
        fontWeight: 700,
        textTransform: 'uppercase',
        letterSpacing: '0.08em',
        background: c.bg,
        color: c.text,
        border: `1px solid ${c.border}`,
      }}
    >
      <span style={{ width: 5, height: 5, borderRadius: '50%', background: c.text }} />
      {c.label}
    </span>
  );
}

function roleBadge(role: string) {
  const map: Record<string, string> = {
    admin: styles.badgeAdmin,
    reporter: styles.badgeReporter,
    user: styles.badgeUser,
  };
  return <span className={`${styles.badge} ${map[role] || ''}`}>{role}</span>;
}

function ProfileField({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className={taskStyles.profileField}>
      <span className={taskStyles.profileFieldLabel}>{label}</span>
      <span className={`${taskStyles.profileFieldValue} ${mono ? taskStyles.mono : ''}`}>{value}</span>
    </div>
  );
}

function UserProfileModal({ userId, onClose }: { userId: string; onClose: () => void }) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError('');
        const res = await fetch(`/api/admin/users/${userId}`, { credentials: 'include' });
        if (!res.ok) throw new Error('User not found');
        const data = await res.json();
        if (!cancelled) setProfile(data);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load user profile');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [userId]);

  return (
    <div className={taskStyles.profileOverlay} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={taskStyles.profileModal}>
        <div className={taskStyles.profileHeader}>
          <span className={taskStyles.profileHeaderTitle}>User Profile</span>
          <button className={styles.btnIcon} onClick={onClose} title="Close">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {loading && (
          <div className={taskStyles.profileLoading}>
            <div className={styles.spinner} />
            <span>Loading profile…</span>
          </div>
        )}
        {error && <div className={taskStyles.profileError}>{error}</div>}

        {profile && !loading && (
          <div className={taskStyles.profileBody}>
            <div className={taskStyles.profileHero}>
              {profile.avatar_url ? (
                <img src={profile.avatar_url} alt={profile.full_name || 'Avatar'} className={taskStyles.profileAvatar} />
              ) : (
                <div className={taskStyles.profileAvatarFallback}>
                  {initials(profile.full_name, profile.email)}
                </div>
              )}
              <div className={taskStyles.profileHeroInfo}>
                <div className={taskStyles.profileName}>
                  {profile.full_name || <span style={{ color: 'var(--col-text-dim)', fontStyle: 'italic' }}>No name set</span>}
                </div>
                <div className={taskStyles.profileEmail}>{profile.email || '—'}</div>
                <div className={taskStyles.profileBadges}>
                  {roleBadge(profile.role)}
                  {profile.reporter_verified && (
                    <span className={`${styles.badge} ${styles.badgeApproved}`}>Verified Reporter</span>
                  )}
                  {profile.is_suspended && (
                    <span className={`${styles.badge} ${styles.badgeSuspended}`}>Suspended</span>
                  )}
                </div>
              </div>
            </div>

            <div className={taskStyles.profileGrid}>
              <ProfileField label="User ID" value={profile.id} mono />
              <ProfileField label="Role" value={profile.role || '—'} />
              <ProfileField label="Trust Tier" value={profile.trust_tier || '—'} />
              <ProfileField label="Trust Points" value={profile.trust_points != null ? String(profile.trust_points) : '—'} />
              <ProfileField label="Organisation" value={profile.organisation || '—'} />
              <ProfileField label="Phone" value={profile.phone || '—'} />
              <ProfileField label="Location" value={profile.location || '—'} />
              <ProfileField label="Member Since" value={fmtDateTime(profile.created_at)} />
            </div>

            {profile.bio && (
              <div className={taskStyles.profileBio}>
                <div className={taskStyles.profileBioLabel}>Bio</div>
                <p className={taskStyles.profileBioText}>{profile.bio}</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function PersonChip({
  userId,
  user,
  onOpenProfile,
}: {
  userId: string | null | undefined;
  user?: UserProfile | null;
  onOpenProfile: (id: string) => void;
}) {
  if (!userId) return <span className={taskStyles.fieldValueEmpty}>—</span>;

  const displayName = user?.full_name || user?.email || `${userId.slice(0, 12)}…`;
  const badge = user?.full_name ? user.full_name.slice(0, 1).toUpperCase() : (user?.email?.slice(0, 1).toUpperCase() || '?');

  return (
    <button className={taskStyles.personChip} onClick={() => onOpenProfile(userId)} title="View profile">
      <span className={taskStyles.personChipAvatar}>{badge}</span>
      <span className={taskStyles.personChipName}>{displayName}</span>
      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
        <path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6" />
        <polyline points="15,3 21,3 21,9" />
        <line x1="10" y1="14" x2="21" y2="3" />
      </svg>
    </button>
  );
}

function MapPreview({ lat, lon, label }: { lat: number; lon: number; label?: string | null }) {
  const delta = 0.008;
  const bbox = `${lon - delta},${lat - delta},${lon + delta},${lat + delta}`;
  const src = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat},${lon}`;

  return (
    <div className={taskStyles.mapWrap}>
      <iframe
        src={src}
        title={label || 'Campaign location map'}
        className={taskStyles.mapIframe}
        loading="lazy"
        referrerPolicy="no-referrer"
      />
      <a
        href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=16/${lat}/${lon}`}
        target="_blank"
        rel="noopener noreferrer"
        className={taskStyles.mapExternalLink}
      >
        Open full map ↗
      </a>
    </div>
  );
}

function CampaignCard({
  campaign,
  actionError,
  deletingId,
  approvingId,
  rejectingId,
  showReject,
  rejectValue,
  onOpen,
  onApprove,
  onToggleReject,
  onReject,
  onRejectValueChange,
  onCancel,
}: {
  campaign: Campaign;
  actionError?: string;
  deletingId: string | null;
  approvingId: string | null;
  rejectingId: string | null;
  showReject: boolean;
  rejectValue: string;
  onOpen: (campaign: Campaign) => void;
  onApprove: (campaign: Campaign) => void;
  onToggleReject: (campaign: Campaign) => void;
  onReject: (campaign: Campaign) => void;
  onRejectValueChange: (campaignId: string, value: string) => void;
  onCancel: (campaign: Campaign) => void;
}) {
  const isCancelled = campaign.status === 'cancelled';
  const isDeleting = deletingId === campaign.id;
  const isApproving = approvingId === campaign.id;
  const isRejecting = rejectingId === campaign.id;
  const heroPhoto = campaign.banner_url || campaign.location_photo_urls?.[0] || null;
  const locationLabel = campaign.address || campaign.area_name || null;
  const creatorName = campaign.creator_profile?.full_name || campaign.creator_profile?.email || `${campaign.created_by.slice(0, 12)}…`;
  const participantCount = campaign.participant_count || campaign.total_participants || 0;

  return (
    <div className={taskStyles.taskCard} onClick={() => onOpen(campaign)}>
      <div className={taskStyles.statusBar} style={{ background: STATUS_COLOR[campaign.status] }} />

      <div className={taskStyles.cardHero}>
        {heroPhoto ? (
          <img src={heroPhoto} alt={campaign.name} className={taskStyles.heroImg} />
        ) : (
          <div className={taskStyles.heroPlaceholder}>
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" />
            </svg>
            <span>No banner</span>
          </div>
        )}
      </div>

      <div className={taskStyles.cardContent}>
        <div className={taskStyles.cardBadges}>
          <StatusBadge status={campaign.status} />
        </div>

        <h3 className={taskStyles.cardTitle}>{campaign.name}</h3>

        {campaign.description && (
          <p className={taskStyles.cardDesc}>{campaign.description}</p>
        )}

        <div className={taskStyles.cardMeta}>
          {locationLabel && (
            <div className={taskStyles.metaRow}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0118 0z" />
                <circle cx="12" cy="10" r="3" />
              </svg>
              <span>{locationLabel}</span>
            </div>
          )}
          <div className={taskStyles.metaRow}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12,6 12,12 16,14" />
            </svg>
            <span>Created {timeAgo(campaign.created_at)}</span>
          </div>
          <div className={taskStyles.metaRow}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
              <circle cx="9" cy="7" r="4" />
            </svg>
            <span>Reporter: {creatorName}</span>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3,1fr)',
            gap: 6,
            padding: '9px 10px',
            background: 'var(--col-surface)',
            borderRadius: 8,
            border: '1px solid var(--col-border)',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {[
            { label: 'Joined', value: participantCount },
            { label: 'Reports', value: campaign.total_reports || 0 },
            { label: 'Waste kg', value: Number(campaign.total_waste_kg || 0).toFixed(1) },
          ].map((s) => (
            <div key={s.label} style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--col-text)', lineHeight: 1 }}>{s.value}</div>
              <div
                style={{
                  fontSize: '0.58rem',
                  color: 'var(--col-text-dim)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                  fontWeight: 600,
                  marginTop: 2,
                }}
              >
                {s.label}
              </div>
            </div>
          ))}
        </div>

        {(actionError || (campaign.status === 'cancelled' && campaign.rejection_reason)) && (
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              fontSize: '0.72rem',
              color: actionError ? '#f87171' : '#fca5a5',
              background: 'rgba(220,38,38,0.08)',
              border: '1px solid rgba(220,38,38,0.18)',
              borderRadius: 6,
              padding: '8px 10px',
            }}
          >
            {actionError || campaign.rejection_reason}
          </div>
        )}

        <div
          style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 'auto', paddingTop: 10, borderTop: '1px solid var(--col-border)' }}
          onClick={(e) => e.stopPropagation()}
        >
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            {campaign.status === 'pending_approval' && (
              <>
                <button
                  disabled={isApproving}
                  onClick={() => onApprove(campaign)}
                  style={{
                    padding: '5px 12px',
                    borderRadius: 6,
                    border: '1px solid rgba(52,211,153,0.25)',
                    background: 'rgba(52,211,153,0.08)',
                    color: '#34d399',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    cursor: isApproving ? 'not-allowed' : 'pointer',
                    opacity: isApproving ? 0.6 : 1,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                  }}
                >
                  {isApproving ? (
                    <div style={{ width: 11, height: 11, border: '2px solid rgba(52,211,153,0.3)', borderTopColor: '#34d399', borderRadius: '50%', animation: '_cspin 0.7s linear infinite' }} />
                  ) : (
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  )}
                  Approve
                </button>
                <button
                  disabled={isRejecting}
                  onClick={() => onToggleReject(campaign)}
                  style={{
                    padding: '5px 12px',
                    borderRadius: 6,
                    border: '1px solid rgba(220,38,38,0.25)',
                    background: 'rgba(220,38,38,0.08)',
                    color: '#f87171',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Reject
                </button>
              </>
            )}

            {!isCancelled && campaign.status !== 'pending_approval' && (
              <button
                disabled={isDeleting}
                onClick={() => onCancel(campaign)}
                style={{
                  padding: '5px 12px',
                  borderRadius: 6,
                  border: '1px solid rgba(220,38,38,0.25)',
                  background: 'rgba(220,38,38,0.08)',
                  color: '#f87171',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  cursor: isDeleting ? 'not-allowed' : 'pointer',
                  opacity: isDeleting ? 0.6 : 1,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                }}
              >
                {isDeleting ? (
                  <div style={{ width: 11, height: 11, border: '2px solid rgba(248,113,113,0.3)', borderTopColor: '#f87171', borderRadius: '50%', animation: '_cspin 0.7s linear infinite' }} />
                ) : (
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
                    <polyline points="3 6 5 6 21 6" />
                    <path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6" />
                    <path d="M10 11v6M14 11v6" />
                  </svg>
                )}
                Delete
              </button>
            )}
          </div>

          {showReject && (
            <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
              <input
                value={rejectValue}
                onChange={(e) => onRejectValueChange(campaign.id, e.target.value)}
                placeholder="Reason for rejection…"
                style={{
                  flex: 1,
                  padding: '4px 8px',
                  borderRadius: 5,
                  fontSize: '0.72rem',
                  border: '1px solid rgba(220,38,38,0.3)',
                  background: 'var(--col-surface)',
                  color: 'var(--col-text)',
                  outline: 'none',
                  minWidth: 0,
                }}
              />
              <button
                disabled={isRejecting || !rejectValue.trim()}
                onClick={() => onReject(campaign)}
                style={{
                  padding: '4px 10px',
                  borderRadius: 5,
                  border: '1px solid rgba(220,38,38,0.3)',
                  background: 'rgba(220,38,38,0.12)',
                  color: '#f87171',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  opacity: (!rejectValue.trim() || isRejecting) ? 0.5 : 1,
                }}
              >
                {isRejecting ? '…' : 'Send'}
              </button>
            </div>
          )}
        </div>
      </div>

      <div className={taskStyles.cardViewHint}>Click to view full campaign details →</div>
    </div>
  );
}

function TimelineItem({ label, date, active, cancelled }: { label: string; date: string | null | undefined; active?: boolean; cancelled?: boolean }) {
  return (
    <div className={taskStyles.timelineItem}>
      <div className={`${taskStyles.timelineDot} ${cancelled ? taskStyles.timelineDotCancelled : active ? taskStyles.timelineDotActive : ''}`} />
      <div className={taskStyles.timelineContent}>
        <span className={taskStyles.timelineLabel}>{label}</span>
        {date && <span className={taskStyles.timelineDate}>{fmtDateTime(date)}</span>}
      </div>
    </div>
  );
}

function CampaignDetailModal({
  campaign,
  onClose,
  onDelete,
  deleting,
}: {
  campaign: Campaign;
  onClose: () => void;
  onDelete: (campaign: Campaign) => void;
  deleting: boolean;
}) {
  const [detail, setDetail] = useState<CampaignDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [profileUserId, setProfileUserId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError('');
        const res = await fetch(`/api/campaigns/admin/${campaign.id}/detail`, { credentials: 'include' });
        if (!res.ok) {
          const j = await res.json().catch(() => ({ detail: 'Failed to load campaign detail' }));
          throw new Error(j.detail || 'Failed to load campaign detail');
        }
        const data = await res.json();
        if (!cancelled) setDetail(data);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load campaign detail');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [campaign.id]);

  const resolvedCampaign = detail?.campaign ?? campaign;
  const creator = detail?.creator_profile ?? campaign.creator_profile ?? null;
  const approver = detail?.approved_by_profile ?? campaign.approved_by_profile ?? null;
  const participants = detail?.participants ?? [];
  const dataSources = detail?.data_sources;

  const hasLocation = resolvedCampaign.latitude != null && resolvedCampaign.longitude != null;
  const locationPhotos = resolvedCampaign.location_photo_urls || [];
  const media = [...(resolvedCampaign.banner_url ? [resolvedCampaign.banner_url] : []), ...locationPhotos];
  const resolvedAreaName = deriveAreaName(
    resolvedCampaign.area_name,
    resolvedCampaign.address,
    resolvedCampaign.latitude ?? null,
    resolvedCampaign.longitude ?? null,
  );

  const reportsLinkedText =
    (resolvedCampaign.total_reports || 0) > 0
      ? String(resolvedCampaign.total_reports)
      : 'Not linked yet';

  const cleanupTasksText =
    (resolvedCampaign.total_cleanups || 0) > 0
      ? String(resolvedCampaign.total_cleanups)
      : 'Not linked yet';

  const wasteRemovedText =
    (resolvedCampaign.total_waste_kg || 0) > 0
      ? Number(resolvedCampaign.total_waste_kg || 0).toFixed(2)
      : 'Not linked yet';

  return (
    <>
      <div className={styles.modalOverlay} style={{ zIndex: 210 }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
        <div className={taskStyles.detailModal} style={{ maxWidth: 820 }}>
          <div className={taskStyles.detailHeader}>
            <div className={taskStyles.detailHeaderLeft}>
              <div className={taskStyles.detailBadges}>
                <StatusBadge status={resolvedCampaign.status} />
              </div>
              <h2 className={taskStyles.detailTitle}>{resolvedCampaign.name}</h2>
              <p className={taskStyles.detailId}>ID: {resolvedCampaign.id}</p>
            </div>
            <button className={styles.btnIcon} onClick={onClose} title="Close">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          <div className={taskStyles.detailBody}>
            {loading && (
              <div className={styles.loading}>
                <div className={styles.spinner} />
                <span>Loading campaign details…</span>
              </div>
            )}
            {error && <div className={styles.error}>{error}</div>}

            {!loading && (
              <>
                {resolvedCampaign.description && (
                  <div className={taskStyles.detailSection}>
                    <div className={taskStyles.detailSectionTitle}>Description</div>
                    <p className={taskStyles.detailText}>{resolvedCampaign.description}</p>
                  </div>
                )}

                <div className={taskStyles.detailSection}>
                  <div className={taskStyles.detailSectionTitle}>People</div>
                  <div className={taskStyles.peopleGrid}>
                    <div className={taskStyles.personRow}>
                      <span className={taskStyles.personRoleLabel}>Created by</span>
                      <PersonChip userId={resolvedCampaign.created_by} user={creator} onOpenProfile={setProfileUserId} />
                    </div>
                    {resolvedCampaign.approved_by && (
                      <div className={taskStyles.personRow}>
                        <span className={taskStyles.personRoleLabel}>Approved by</span>
                        <PersonChip userId={resolvedCampaign.approved_by} user={approver} onOpenProfile={setProfileUserId} />
                      </div>
                    )}
                  </div>
                </div>

                <div className={taskStyles.detailSection}>
                  <div className={taskStyles.detailSectionTitle}>Participants ({participants.length})</div>
                  {participants.length === 0 ? (
                    <p className={taskStyles.noPhotos}>No participants joined this campaign yet.</p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {participants.map((p) => (
                        <div
                          key={p.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 12,
                            padding: '8px 0',
                            borderBottom: '1px solid var(--col-border)',
                          }}
                        >
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <PersonChip userId={p.user_id} user={p.user} onOpenProfile={setProfileUserId} />
                            <div style={{ fontSize: '0.7rem', color: 'var(--col-text-dim)', marginTop: 6 }}>
                              Joined: {fmtDateTime(p.joined_at)}
                            </div>
                          </div>
                          <div style={{ textAlign: 'right', flexShrink: 0 }}>
                            <div style={{ fontSize: '0.98rem', fontWeight: 700, color: '#c8a96e' }}>{p.reports_submitted}</div>
                            <div style={{ fontSize: '0.6rem', color: 'var(--col-text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                              reports
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className={taskStyles.detailSection}>
                  <div className={taskStyles.detailSectionTitle}>Campaign Metrics</div>
                  <div className={taskStyles.detailGrid}>
                    <div className={taskStyles.detailField}>
                      <span className={taskStyles.fieldLabel}>Participants</span>
                      <span className={taskStyles.fieldValue}>{resolvedCampaign.participant_count || resolvedCampaign.total_participants || 0}</span>
                    </div>
                    <div className={taskStyles.detailField}>
                      <span className={taskStyles.fieldLabel}>Reports Linked</span>
                      <span className={taskStyles.fieldValue}>{reportsLinkedText}</span>
                    </div>
                    <div className={taskStyles.detailField}>
                      <span className={taskStyles.fieldLabel}>Cleanup Tasks</span>
                      <span className={taskStyles.fieldValue}>{cleanupTasksText}</span>
                    </div>
                    <div className={taskStyles.detailField}>
                      <span className={taskStyles.fieldLabel}>Waste Removed (kg)</span>
                      <span className={taskStyles.fieldValue}>{wasteRemovedText}</span>
                    </div>
                    <div className={taskStyles.detailField}>
                      <span className={taskStyles.fieldLabel}>Reports Source</span>
                      <span className={taskStyles.fieldValue}>{sourceLabel(dataSources?.reports)}</span>
                    </div>
                    <div className={taskStyles.detailField}>
                      <span className={taskStyles.fieldLabel}>Cleanup Source</span>
                      <span className={taskStyles.fieldValue}>{sourceLabel(dataSources?.cleanups)}</span>
                    </div>
                    <div className={taskStyles.detailField}>
                      <span className={taskStyles.fieldLabel}>Waste Source</span>
                      <span className={taskStyles.fieldValue}>{sourceLabel(dataSources?.waste_kg)}</span>
                    </div>
                  </div>
                </div>

                <div className={taskStyles.detailSection}>
                  <div className={taskStyles.detailSectionTitle}>Location</div>
                  <div className={taskStyles.detailGrid}>
                    <div className={taskStyles.detailField}>
                      <span className={taskStyles.fieldLabel}>Area Name</span>
                      <span className={taskStyles.fieldValue}>{resolvedAreaName}</span>
                    </div>
                    <div className={taskStyles.detailField}>
                      <span className={taskStyles.fieldLabel}>Address</span>
                      <span className={taskStyles.fieldValue}>{resolvedCampaign.address || 'Not available'}</span>
                    </div>
                    {hasLocation && (
                      <div className={taskStyles.detailField}>
                        <span className={taskStyles.fieldLabel}>Coordinates</span>
                        <span className={taskStyles.fieldValue}>
                          {resolvedCampaign.latitude!.toFixed(5)}, {resolvedCampaign.longitude!.toFixed(5)}
                        </span>
                      </div>
                    )}
                  </div>
                  {hasLocation ? (
                    <MapPreview lat={resolvedCampaign.latitude!} lon={resolvedCampaign.longitude!} label={resolvedCampaign.area_name || resolvedCampaign.name} />
                  ) : (
                    <div className={taskStyles.noMapMsg}>No coordinates recorded for this campaign.</div>
                  )}
                </div>

                <div className={taskStyles.detailSection}>
                  <div className={taskStyles.detailSectionTitle}>Timeline</div>
                  <div className={taskStyles.timeline}>
                    <TimelineItem label="Created" date={resolvedCampaign.created_at} active />
                    <TimelineItem label="Starts" date={resolvedCampaign.starts_at} active />
                    <TimelineItem label="Ends" date={resolvedCampaign.ends_at} active />
                    {resolvedCampaign.approved_at && (
                      <TimelineItem label="Approved" date={resolvedCampaign.approved_at} active />
                    )}
                    {resolvedCampaign.status === 'cancelled' && (
                      <TimelineItem label="Cancelled" date={resolvedCampaign.approved_at || resolvedCampaign.created_at} cancelled />
                    )}
                  </div>
                </div>

                {resolvedCampaign.rejection_reason && (
                  <div className={taskStyles.detailSection}>
                    <div className={taskStyles.detailSectionTitle}>Rejection Reason</div>
                    <div className={taskStyles.rejectedBox}>{resolvedCampaign.rejection_reason}</div>
                  </div>
                )}

                <div className={taskStyles.detailSection}>
                  <div className={taskStyles.detailSectionTitle}>Campaign Media ({media.length})</div>
                  {media.length > 0 ? (
                    <div className={taskStyles.photoGrid}>
                      {media.map((url, i) => (
                        <a key={`${url}-${i}`} href={url} target="_blank" rel="noopener noreferrer" className={taskStyles.photoThumb}>
                          <img src={url} alt={`Campaign media ${i + 1}`} />
                          <div className={taskStyles.photoOverlay}>View</div>
                        </a>
                      ))}
                    </div>
                  ) : (
                    <p className={taskStyles.noPhotos}>No banner or location photos attached.</p>
                  )}
                </div>
              </>
            )}
          </div>

          <div className={taskStyles.detailFooter}>
            <div style={{ display: 'flex', gap: 8, marginLeft: 'auto' }}>
              <button
                className={`${styles.btn} ${styles.btnDanger}`}
                disabled={deleting}
                onClick={() => onDelete(resolvedCampaign)}
              >
                {deleting ? 'Deleting…' : 'Delete Campaign'}
              </button>
              <button className={`${styles.btn} ${styles.btnGhost}`} onClick={onClose}>
                Close
              </button>
            </div>
          </div>
        </div>
      </div>

      {profileUserId && (
        <UserProfileModal userId={profileUserId} onClose={() => setProfileUserId(null)} />
      )}
    </>
  );
}

export default function AdminCampaignsPage() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<Record<string, string>>({});
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState<Record<string, string>>({});
  const [showRejectInput, setShowRejectInput] = useState<Record<string, boolean>>({});
  const [approveError, setApproveError] = useState<Record<string, string>>({});
  const [selectedCampaign, setSelectedCampaign] = useState<Campaign | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const url = statusFilter ? `/api/campaigns/admin/all?status=${statusFilter}` : '/api/campaigns/admin/all';
      const res = await fetch(url, { credentials: 'include' });
      if (!res.ok) {
        const fallback = await fetch('/api/campaigns?limit=100', { credentials: 'include' });
        if (!fallback.ok) throw new Error('Failed to load campaigns');
        const data = await fallback.json();
        setCampaigns(data.campaigns || []);
        return;
      }
      const data = await res.json();
      setCampaigns(data.campaigns || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load campaigns');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleDelete = async (campaign: Campaign, closeDetailAfter = false) => {
    if (!confirm(`Delete campaign "${campaign.name}"? It will be removed from active/public views.`)) return;
    setDeletingId(campaign.id);
    setDeleteError((prev) => {
      const next = { ...prev };
      delete next[campaign.id];
      return next;
    });
    try {
      const csrf = getCsrfToken();
      const res = await fetch(`/api/campaigns/${campaign.id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: csrf ? { 'X-CSRF-Token': csrf } : {},
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({ detail: 'Failed to delete campaign' }));
        throw new Error(j.detail || 'Failed to delete campaign');
      }
      if (closeDetailAfter) setSelectedCampaign(null);
      await load();
    } catch (e) {
      setDeleteError((prev) => ({ ...prev, [campaign.id]: e instanceof Error ? e.message : 'Failed' }));
    } finally {
      setDeletingId(null);
    }
  };

  const handleApprove = async (campaign: Campaign) => {
    setApprovingId(campaign.id);
    setApproveError((prev) => {
      const next = { ...prev };
      delete next[campaign.id];
      return next;
    });
    try {
      const csrf = getCsrfToken();
      const res = await fetch(`/api/campaigns/${campaign.id}/approve`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
        body: JSON.stringify({}),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({ detail: 'Failed to approve' }));
        throw new Error(j.detail || 'Failed to approve');
      }
      await load();
    } catch (e) {
      setApproveError((prev) => ({ ...prev, [campaign.id]: e instanceof Error ? e.message : 'Failed' }));
    } finally {
      setApprovingId(null);
    }
  };

  const handleReject = async (campaign: Campaign) => {
    const reason = rejectReason[campaign.id]?.trim();
    if (!reason) {
      setApproveError((prev) => ({ ...prev, [campaign.id]: 'Rejection reason is required' }));
      return;
    }

    setRejectingId(campaign.id);
    setApproveError((prev) => {
      const next = { ...prev };
      delete next[campaign.id];
      return next;
    });

    try {
      const csrf = getCsrfToken();
      const res = await fetch(`/api/campaigns/${campaign.id}/reject`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
        body: JSON.stringify({ reason }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({ detail: 'Failed to reject' }));
        throw new Error(j.detail || 'Failed to reject');
      }
      setShowRejectInput((prev) => {
        const next = { ...prev };
        delete next[campaign.id];
        return next;
      });
      setRejectReason((prev) => {
        const next = { ...prev };
        delete next[campaign.id];
        return next;
      });
      await load();
    } catch (e) {
      setApproveError((prev) => ({ ...prev, [campaign.id]: e instanceof Error ? e.message : 'Failed' }));
    } finally {
      setRejectingId(null);
    }
  };

  const counts = {
    total: campaigns.length,
    active: campaigns.filter((c) => c.status === 'active').length,
    upcoming: campaigns.filter((c) => c.status === 'upcoming').length,
    completed: campaigns.filter((c) => c.status === 'completed').length,
    cancelled: campaigns.filter((c) => c.status === 'cancelled').length,
    pending: campaigns.filter((c) => c.status === 'pending_approval').length,
  };

  const totalParticipants = campaigns.reduce((sum, c) => sum + (c.participant_count || c.total_participants || 0), 0);

  return (
    <div>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Cleanup Campaigns</h1>
        <p className={styles.pageSubtitle}>
          Reporter-created campaigns in portrait cards with full detail previews, participant profiles, and map context.
        </p>
      </div>

      {!loading && campaigns.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6,1fr)', gap: 10, marginBottom: 24 }}>
          {[
            { label: 'Total', value: counts.total, color: 'var(--col-text-muted)' },
            { label: 'Pending', value: counts.pending, color: '#fbbf24' },
            { label: 'Active', value: counts.active, color: '#34d399' },
            { label: 'Upcoming', value: counts.upcoming, color: '#60a5fa' },
            { label: 'Completed', value: counts.completed, color: '#94a3b8' },
            { label: 'Participants', value: totalParticipants, color: '#c8a96e' },
          ].map((s) => (
            <div key={s.label} style={{ background: 'var(--col-card)', border: '1px solid var(--col-border)', borderRadius: 8, padding: '12px 16px' }}>
              <div style={{ fontSize: '1.4rem', fontWeight: 700, color: s.color, lineHeight: 1, marginBottom: 3 }}>{s.value}</div>
              <div style={{ fontSize: '0.65rem', color: 'var(--col-text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', fontWeight: 600 }}>
                {s.label}
              </div>
            </div>
          ))}
        </div>
      )}

      {error && <div className={styles.error}>{error}</div>}

      <div style={{ display: 'flex', gap: 4, marginBottom: 20, flexWrap: 'wrap', alignItems: 'center' }}>
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.value}
            onClick={() => setStatusFilter(tab.value)}
            style={{
              padding: '5px 14px',
              borderRadius: 6,
              border: '1px solid',
              fontSize: '0.77rem',
              fontWeight: 600,
              cursor: 'pointer',
              borderColor: statusFilter === tab.value ? 'rgba(200,169,110,0.5)' : 'var(--col-border)',
              background: statusFilter === tab.value ? 'rgba(200,169,110,0.1)' : 'transparent',
              color: statusFilter === tab.value ? '#c8a96e' : 'var(--col-text-muted)',
            }}
          >
            {tab.label}
          </button>
        ))}
        <button
          onClick={load}
          style={{
            marginLeft: 'auto',
            padding: '5px 12px',
            borderRadius: 6,
            border: '1px solid var(--col-border)',
            background: 'transparent',
            color: 'var(--col-text-muted)',
            fontSize: '0.77rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 5,
          }}
        >
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
            <polyline points="23 4 23 10 17 10" />
            <polyline points="1 20 1 14 7 14" />
            <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
          </svg>
          Refresh
        </button>
      </div>

      {loading && (
        <div className={styles.loading}>
          <div className={styles.spinner} />
          <span>Loading campaigns…</span>
        </div>
      )}

      {!loading && !error && campaigns.length === 0 && (
        <div className={styles.empty}>
          <div className={styles.emptyIcon}>🏕️</div>
          <div className={styles.emptyTitle}>No campaigns found</div>
          <div className={styles.emptyText}>Reporter-created campaigns will appear here for admin review and moderation.</div>
        </div>
      )}

      {!loading && campaigns.length > 0 && (
        <div className={taskStyles.taskGrid}>
          {campaigns.map((campaign) => (
            <CampaignCard
              key={campaign.id}
              campaign={campaign}
              actionError={deleteError[campaign.id] || approveError[campaign.id]}
              deletingId={deletingId}
              approvingId={approvingId}
              rejectingId={rejectingId}
              showReject={!!showRejectInput[campaign.id]}
              rejectValue={rejectReason[campaign.id] || ''}
              onOpen={setSelectedCampaign}
              onApprove={handleApprove}
              onToggleReject={(c) => setShowRejectInput((prev) => ({ ...prev, [c.id]: !prev[c.id] }))}
              onReject={handleReject}
              onRejectValueChange={(id, value) => setRejectReason((prev) => ({ ...prev, [id]: value }))}
              onCancel={(c) => void handleDelete(c, false)}
            />
          ))}
        </div>
      )}

      {!loading && campaigns.length > 0 && (
        <p style={{ fontSize: '0.72rem', color: 'var(--col-text-dim)', marginTop: 16 }}>
          Campaign metrics in the detail popup are computed from stored campaign rows and linked DB records, with source labels shown for transparency.
        </p>
      )}

      {selectedCampaign && (
        <CampaignDetailModal
          campaign={selectedCampaign}
          onClose={() => setSelectedCampaign(null)}
          onDelete={(c) => void handleDelete(c, true)}
          deleting={deletingId === selectedCampaign.id}
        />
      )}

      <style>{`@keyframes _cspin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
