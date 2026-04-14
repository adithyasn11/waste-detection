'use client';

import { useEffect, useState, useCallback } from 'react';
import { getCsrfToken } from '@/lib/auth-utils';
import styles from '../admin.module.css';
import taskStyles from './cleanup.module.css';

const API = '/api/admin';
const LIMIT = 20;

// ── Types ──────────────────────────────────────────────────────────────────

interface CleanupTask {
  id: string;
  title: string;
  description: string | null;
  location_name: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  created_by: string | null;
  submitted_by: string | null;
  confirmed_by: string | null;
  status: string;
  priority: string;
  rejected_reason: string | null;
  submitted_at: string | null;
  created_at: string;
  confirmed_at: string | null;
  completed_at: string | null;
  proof_photo_url: string | null;
  proof_photo_urls: string[] | null;
  garbage_photo_urls: string[] | null;
}

interface UserProfile {
  id: string;
  full_name: string | null;
  email: string | null;
  avatar_url: string | null;
  bio: string | null;
  location: string | null;
  organisation: string | null;
  phone: string | null;
  role: string;
  trust_tier: string | null;
  trust_points: number | null;
  reporter_verified: boolean;
  is_suspended: boolean;
  created_at: string;
}

// ── Constants ──────────────────────────────────────────────────────────────

const STATUS_TABS = [
  { value: '', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'assigned', label: 'Assigned' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

const STATUS_COLOR: Record<string, string> = {
  pending: '#f59e0b',
  assigned: '#60a5fa',
  in_progress: '#60a5fa',
  completed: '#22c55e',
  cancelled: '#9ca3af',
};

const PRIORITY_COLOR: Record<string, string> = {
  low: '#4ade80',
  medium: '#fbbf24',
  high: '#fb923c',
  critical: '#f87171',
};

// ── Helpers ────────────────────────────────────────────────────────────────

function statusBadge(status: string) {
  const map: Record<string, string> = {
    pending: styles.badgePending,
    assigned: styles.badgeInProgress,
    in_progress: styles.badgeInProgress,
    completed: styles.badgeCompleted,
    cancelled: styles.badgeCancelled,
  };
  return (
    <span className={`${styles.badge} ${map[status] || ''}`}>
      {status.replace(/_/g, ' ')}
    </span>
  );
}

function priorityBadge(priority: string) {
  const map: Record<string, string> = {
    low: styles.badgeLow,
    medium: styles.badgeMedium,
    high: styles.badgeHigh,
    critical: styles.badgeCritical,
  };
  return <span className={`${styles.badge} ${map[priority] || ''}`}>{priority}</span>;
}

function roleBadge(role: string) {
  const map: Record<string, string> = {
    admin: styles.badgeAdmin,
    reporter: styles.badgeReporter,
    user: styles.badgeUser,
  };
  return <span className={`${styles.badge} ${map[role] || ''}`}>{role}</span>;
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

function formatDate(dateStr: string | null): string {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleString('en-US', {
    year: 'numeric', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

function initials(name: string | null, email: string | null): string {
  if (name) {
    const parts = name.trim().split(' ');
    return parts.length >= 2
      ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
      : name.slice(0, 2).toUpperCase();
  }
  if (email) return email.slice(0, 2).toUpperCase();
  return '??';
}

// ── User Profile Modal ────────────────────────────────────────────────────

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
        const res = await fetch(`${API}/users/${userId}`, { credentials: 'include' });
        if (!res.ok) throw new Error('User not found');
        const data = await res.json();
        if (!cancelled) setProfile(data);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [userId]);

  return (
    <div
      className={taskStyles.profileOverlay}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className={taskStyles.profileModal}>
        <div className={taskStyles.profileHeader}>
          <span className={taskStyles.profileHeaderTitle}>User Profile</span>
          <button className={styles.btnIcon} onClick={onClose} title="Close">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {loading && (
          <div className={taskStyles.profileLoading}>
            <div className={styles.spinner} /><span>Loading profile…</span>
          </div>
        )}
        {error && <div className={taskStyles.profileError}>{error}</div>}

        {profile && !loading && (
          <div className={taskStyles.profileBody}>
            {/* Avatar + name */}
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

            {/* Details grid */}
            <div className={taskStyles.profileGrid}>
              <ProfileField label="User ID" value={profile.id} mono />
              <ProfileField label="Role" value={profile.role} />
              <ProfileField label="Trust Tier" value={profile.trust_tier || '—'} />
              <ProfileField label="Trust Points" value={profile.trust_points != null ? String(profile.trust_points) : '—'} />
              <ProfileField label="Organisation" value={profile.organisation || '—'} />
              <ProfileField label="Phone" value={profile.phone || '—'} />
              <ProfileField label="Location" value={profile.location || '—'} />
              <ProfileField label="Member Since" value={formatDate(profile.created_at)} />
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

function ProfileField({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className={taskStyles.profileField}>
      <span className={taskStyles.profileFieldLabel}>{label}</span>
      <span className={`${taskStyles.profileFieldValue} ${mono ? taskStyles.mono : ''}`}>{value}</span>
    </div>
  );
}

// ── Task Card ─────────────────────────────────────────────────────────────

function TaskCard({ task, onClick }: { task: CleanupTask; onClick: () => void }) {
  const heroPhoto = task.garbage_photo_urls?.[0] || task.proof_photo_url || task.proof_photo_urls?.[0];
  const statusColor = STATUS_COLOR[task.status] || '#9ca3af';
  const priorityColor = PRIORITY_COLOR[task.priority] || '#fbbf24';
  const photoCount = (task.garbage_photo_urls?.length || 0) +
    (task.proof_photo_urls?.length || 0) +
    (task.proof_photo_url ? 1 : 0);

  return (
    <div
      className={taskStyles.taskCard}
      onClick={onClick}
      style={{ '--status-color': statusColor } as React.CSSProperties}
    >
      <div className={taskStyles.statusBar} style={{ background: statusColor }} />
      <div className={taskStyles.cardHero}>
        {heroPhoto ? (
          <img src={heroPhoto} alt="Garbage site" className={taskStyles.heroImg} />
        ) : (
          <div className={taskStyles.heroPlaceholder}>
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
              <polyline points="9,22 9,12 15,12 15,22" />
            </svg>
            <span>No photo</span>
          </div>
        )}
        {photoCount > 1 && (
          <div className={taskStyles.photoBadge}>+{photoCount - 1} photos</div>
        )}
        <div className={taskStyles.priorityPip} style={{ background: priorityColor }} title={`Priority: ${task.priority}`} />
      </div>

      <div className={taskStyles.cardContent}>
        <div className={taskStyles.cardBadges}>
          {statusBadge(task.status)}
          {priorityBadge(task.priority ?? 'medium')}
        </div>
        <h3 className={taskStyles.cardTitle}>{task.title || 'Untitled Task'}</h3>
        {task.description && (
          <p className={taskStyles.cardDesc}>{task.description}</p>
        )}
        <div className={taskStyles.cardMeta}>
          {(task.address || task.location_name) && (
            <div className={taskStyles.metaRow}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0118 0z" />
                <circle cx="12" cy="10" r="3" />
              </svg>
              <span>{task.address || task.location_name}</span>
            </div>
          )}
          <div className={taskStyles.metaRow}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12,6 12,12 16,14" />
            </svg>
            <span>{timeAgo(task.created_at)}</span>
          </div>
        </div>
      </div>
      <div className={taskStyles.cardViewHint}>Click to view details →</div>
    </div>
  );
}

// ── Timeline Item ─────────────────────────────────────────────────────────

function TimelineItem({
  label, date, active, cancelled,
}: { label: string; date: string | null; active?: boolean; cancelled?: boolean }) {
  return (
    <div className={taskStyles.timelineItem}>
      <div className={`${taskStyles.timelineDot} ${cancelled ? taskStyles.timelineDotCancelled : active ? taskStyles.timelineDotActive : ''}`} />
      <div className={taskStyles.timelineContent}>
        <span className={taskStyles.timelineLabel}>{label}</span>
        {date && <span className={taskStyles.timelineDate}>{formatDate(date)}</span>}
      </div>
    </div>
  );
}

// ── PersonChip ─────────────────────────────────────────────────────────────

function PersonChip({
  userId,
  onOpenProfile,
}: {
  userId: string | null;
  onOpenProfile: (id: string) => void;
}) {
  const [name, setName] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    setLoading(true);
    fetch(`${API}/users/${userId}`, { credentials: 'include' })
      .then((r) => r.ok ? r.json() : null)
      .then((d) => {
        if (!cancelled) setName(d?.full_name || d?.email || null);
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [userId]);

  if (!userId) return <span className={taskStyles.fieldValueEmpty}>—</span>;

  return (
    <button
      className={taskStyles.personChip}
      onClick={() => onOpenProfile(userId)}
      title="View profile"
    >
      <span className={taskStyles.personChipAvatar}>
        {loading ? '…' : (name ? name.slice(0, 1).toUpperCase() : '?')}
      </span>
      <span className={taskStyles.personChipName}>
        {loading ? 'Loading…' : (name || userId.slice(0, 12) + '…')}
      </span>
      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
        <path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6" />
        <polyline points="15,3 21,3 21,9" /><line x1="10" y1="14" x2="21" y2="3" />
      </svg>
    </button>
  );
}

// ── Map Preview ────────────────────────────────────────────────────────────

function MapPreview({ lat, lon, label }: { lat: number; lon: number; label?: string | null }) {
  const delta = 0.008;
  const bbox = `${lon - delta},${lat - delta},${lon + delta},${lat + delta}`;
  const src = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat},${lon}`;

  return (
    <div className={taskStyles.mapWrap}>
      <iframe
        src={src}
        title={label || 'Location Map'}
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

// ── Detail Modal ─────────────────────────────────────────────────────────

function DetailModal({
  task,
  onClose,
  onCancel,
  onDelete,
  actionLoading,
}: {
  task: CleanupTask;
  onClose: () => void;
  onCancel: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  actionLoading: string | null;
}) {
  const [profileUserId, setProfileUserId] = useState<string | null>(null);

  const garbagePhotos = task.garbage_photo_urls || [];
  const proofPhotos = [...new Set([
    ...(task.proof_photo_urls || []),
    ...(task.proof_photo_url ? [task.proof_photo_url] : []),
  ])];

  const hasLocation = task.latitude != null && task.longitude != null;

  return (
    <>
      <div
        className={styles.modalOverlay}
        style={{ zIndex: 200 }}
        onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      >
        <div className={taskStyles.detailModal}>
          {/* Header */}
          <div className={taskStyles.detailHeader}>
            <div className={taskStyles.detailHeaderLeft}>
              <div className={taskStyles.detailBadges}>
                {statusBadge(task.status)}
                {priorityBadge(task.priority ?? 'medium')}
              </div>
              <h2 className={taskStyles.detailTitle}>{task.title || 'Untitled Task'}</h2>
              <p className={taskStyles.detailId}>ID: {task.id}</p>
            </div>
            <button className={styles.btnIcon} onClick={onClose} title="Close">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          {/* Scrollable body */}
          <div className={taskStyles.detailBody}>

            {/* Description */}
            {task.description && (
              <div className={taskStyles.detailSection}>
                <div className={taskStyles.detailSectionTitle}>Description</div>
                <p className={taskStyles.detailText}>{task.description}</p>
              </div>
            )}

            {/* People — with clickable chips */}
            <div className={taskStyles.detailSection}>
              <div className={taskStyles.detailSectionTitle}>People</div>
              <div className={taskStyles.peopleGrid}>
                <div className={taskStyles.personRow}>
                  <span className={taskStyles.personRoleLabel}>Created by</span>
                  <PersonChip userId={task.created_by} onOpenProfile={setProfileUserId} />
                </div>
                <div className={taskStyles.personRow}>
                  <span className={taskStyles.personRoleLabel}>Submitted by</span>
                  <PersonChip userId={task.submitted_by} onOpenProfile={setProfileUserId} />
                </div>
                {task.confirmed_by && (
                  <div className={taskStyles.personRow}>
                    <span className={taskStyles.personRoleLabel}>Confirmed by</span>
                    <PersonChip userId={task.confirmed_by} onOpenProfile={setProfileUserId} />
                  </div>
                )}
              </div>
            </div>

            {/* Location + Map */}
            <div className={taskStyles.detailSection}>
              <div className={taskStyles.detailSectionTitle}>Location</div>
              <div className={taskStyles.detailGrid}>
                <div className={taskStyles.detailField}>
                  <span className={taskStyles.fieldLabel}>Location Name</span>
                  <span className={taskStyles.fieldValue}>{task.location_name || '—'}</span>
                </div>
                <div className={taskStyles.detailField}>
                  <span className={taskStyles.fieldLabel}>Address</span>
                  <span className={taskStyles.fieldValue}>{task.address || '—'}</span>
                </div>
                {hasLocation && (
                  <div className={taskStyles.detailField}>
                    <span className={taskStyles.fieldLabel}>Coordinates</span>
                    <span className={taskStyles.fieldValue}>
                      {task.latitude!.toFixed(5)}, {task.longitude!.toFixed(5)}
                    </span>
                  </div>
                )}
              </div>
              {hasLocation && (
                <MapPreview lat={task.latitude!} lon={task.longitude!} label={task.location_name} />
              )}
              {!hasLocation && (
                <div className={taskStyles.noMapMsg}>No coordinates recorded for this task.</div>
              )}
            </div>

            {/* Timeline */}
            <div className={taskStyles.detailSection}>
              <div className={taskStyles.detailSectionTitle}>Timeline</div>
              <div className={taskStyles.timeline}>
                <TimelineItem label="Created" date={task.created_at} active />
                {task.submitted_at && <TimelineItem label="Submitted" date={task.submitted_at} active />}
                {task.confirmed_at && <TimelineItem label="Confirmed" date={task.confirmed_at} active />}
                {task.completed_at && <TimelineItem label="Completed" date={task.completed_at} active />}
                {task.status === 'cancelled' && <TimelineItem label="Cancelled" date={null} cancelled />}
              </div>
            </div>

            {/* Rejection reason */}
            {task.rejected_reason && (
              <div className={taskStyles.detailSection}>
                <div className={taskStyles.detailSectionTitle}>Rejection Reason</div>
                <div className={taskStyles.rejectedBox}>{task.rejected_reason}</div>
              </div>
            )}

            {/* Garbage Photos */}
            {garbagePhotos.length > 0 && (
              <div className={taskStyles.detailSection}>
                <div className={taskStyles.detailSectionTitle}>
                  Garbage Site Photos ({garbagePhotos.length})
                </div>
                <div className={taskStyles.photoGrid}>
                  {garbagePhotos.map((url, i) => (
                    <a key={i} href={url} target="_blank" rel="noopener noreferrer" className={taskStyles.photoThumb}>
                      <img src={url} alt={`Garbage ${i + 1}`} />
                      <div className={taskStyles.photoOverlay}>View</div>
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* Proof Photos */}
            {proofPhotos.length > 0 && (
              <div className={taskStyles.detailSection}>
                <div className={taskStyles.detailSectionTitle}>
                  Proof of Cleanup ({proofPhotos.length})
                </div>
                <div className={taskStyles.photoGrid}>
                  {proofPhotos.map((url, i) => (
                    <a key={i} href={url} target="_blank" rel="noopener noreferrer" className={taskStyles.photoThumb}>
                      <img src={url} alt={`Proof ${i + 1}`} />
                      <div className={taskStyles.photoOverlay}>View</div>
                    </a>
                  ))}
                </div>
              </div>
            )}

            {garbagePhotos.length === 0 && proofPhotos.length === 0 && (
              <div className={taskStyles.detailSection}>
                <div className={taskStyles.detailSectionTitle}>Photos</div>
                <p className={taskStyles.noPhotos}>No photos attached to this task.</p>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className={taskStyles.detailFooter}>
            <button className={`${styles.btn} ${styles.btnGhost}`} onClick={onClose}>
              Close
            </button>
            <div style={{ display: 'flex', gap: 8 }}>
              {!['completed', 'cancelled'].includes(task.status) && (
                <button
                  className={`${styles.btn} ${styles.btnWarning}`}
                  disabled={!!actionLoading}
                  onClick={() => onCancel(task.id)}
                >
                  {actionLoading === task.id + '_cancel' ? 'Cancelling…' : 'Cancel Task'}
                </button>
              )}
              <button
                className={`${styles.btn} ${styles.btnDanger}`}
                disabled={!!actionLoading}
                onClick={() => onDelete(task.id)}
              >
                {actionLoading === task.id + '_delete' ? 'Deleting…' : 'Delete Task'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Profile popup — rendered on top of detail modal */}
      {profileUserId && (
        <UserProfileModal userId={profileUserId} onClose={() => setProfileUserId(null)} />
      )}
    </>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────

export default function AdminCleanupPage() {
  const [tasks, setTasks] = useState<CleanupTask[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [selected, setSelected] = useState<CleanupTask | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const qs = new URLSearchParams();
      qs.set('limit', String(LIMIT));
      qs.set('offset', String(offset));
      if (statusFilter) qs.set('status', statusFilter);
      const res = await fetch(`${API}/cleanup?${qs}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to load cleanup tasks');
      const data = await res.json();
      setTasks(data.tasks || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [offset, statusFilter]);

  useEffect(() => { load(); }, [load]);

  const handleCancel = async (id: string) => {
    setActionLoading(id + '_cancel');
    try {
      const csrf = getCsrfToken();
      const res = await fetch(`${API}/cleanup/${id}/cancel`, {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
        },
      });
      if (!res.ok) throw new Error('Cancel failed');
      setTasks((prev) => prev.map((t) => t.id === id ? { ...t, status: 'cancelled' } : t));
      setSelected((s) => s?.id === id ? { ...s, status: 'cancelled' } : s);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed');
    } finally {
      setActionLoading(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Permanently delete this cleanup task?')) return;
    setActionLoading(id + '_delete');
    try {
      const csrf = getCsrfToken();
      const res = await fetch(`${API}/cleanup/${id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: csrf ? { 'X-CSRF-Token': csrf } : {},
      });
      if (!res.ok) throw new Error('Delete failed');
      setTasks((prev) => prev.filter((t) => t.id !== id));
      setSelected((s) => s?.id === id ? null : s);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Delete failed');
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Cleanup Tasks</h1>
        <p className={styles.pageSubtitle}>Monitor and manage reporter-created cleanup operations</p>
      </div>

      {error && <div className={styles.error}>{error}</div>}

      <div className={styles.filterTabs}>
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.value}
            className={`${styles.filterTab} ${statusFilter === tab.value ? styles.filterTabActive : ''}`}
            onClick={() => { setStatusFilter(tab.value); setOffset(0); }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className={styles.loading}>
          <div className={styles.spinner} />
          <span>Loading tasks…</span>
        </div>
      ) : tasks.length === 0 ? (
        <div className={styles.empty}>
          <div className={styles.emptyIcon}>
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1">
              <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />
            </svg>
          </div>
          <div className={styles.emptyTitle}>No cleanup tasks</div>
          <div className={styles.emptyText}>Cleanup tasks created by reporters will appear here</div>
        </div>
      ) : (
        <>
          <div className={taskStyles.taskGrid}>
            {tasks.map((t) => (
              <TaskCard key={t.id} task={t} onClick={() => setSelected(t)} />
            ))}
          </div>

          <div className={taskStyles.paginationRow}>
            <span className={styles.paginationInfo}>
              Showing {offset + 1}–{offset + tasks.length}
            </span>
            <div className={styles.paginationBtns}>
              <button
                className={`${styles.btn} ${styles.btnSmall} ${styles.btnGhost}`}
                disabled={offset === 0}
                onClick={() => setOffset(Math.max(0, offset - LIMIT))}
              >
                Previous
              </button>
              <button
                className={`${styles.btn} ${styles.btnSmall} ${styles.btnGhost}`}
                disabled={tasks.length < LIMIT}
                onClick={() => setOffset(offset + LIMIT)}
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}

      {selected && (
        <DetailModal
          task={selected}
          onClose={() => setSelected(null)}
          onCancel={handleCancel}
          onDelete={handleDelete}
          actionLoading={actionLoading}
        />
      )}
    </div>
  );
}
