'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import styles from './profile.module.css';

function getInitials(name: string, email: string) {
  if (name) {
    return name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  }
  return email?.[0]?.toUpperCase() ?? 'U';
}

function roleBadgeClass(role: string, styles: Record<string, string>) {
  if (role === 'reporter') return `${styles.roleBadge} ${styles.roleBadgeReporter}`;
  if (role === 'admin') return `${styles.roleBadge} ${styles.roleBadgeAdmin}`;
  return `${styles.roleBadge} ${styles.roleBadgeUser}`;
}

function tierClass(tier: string, styles: Record<string, string>) {
  if (tier === 'silver') return `${styles.tierBadge} ${styles.tierSilver}`;
  if (tier === 'gold') return `${styles.tierBadge} ${styles.tierGold}`;
  return `${styles.tierBadge} ${styles.tierBronze}`;
}

export default function ProfilePage() {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/auth/login');
    }
  }, [user, isLoading, router]);

  if (isLoading || !user) {
    return (
      <div className={styles.loadingWrap}>
        <div className={styles.spinner} />
        <span>Loading profile…</span>
      </div>
    );
  }

  const initials = getInitials(user.full_name, user.email);
  const isPendingReporter = user.role === 'reporter' && !user.reporter_verified;
  const isVerifiedReporter = user.role === 'reporter' && user.reporter_verified;

  return (
    <div className={styles.page}>
      <div className={styles.inner}>

        {/* ── Header card ── */}
        <div className={styles.headerCard}>
          <div className={styles.avatarWrap}>
            {user.avatar_url ? (
              <img src={user.avatar_url} alt={user.full_name || 'Profile'} className={styles.avatarImg} />
            ) : (
              <div className={styles.avatarInitials}>{initials}</div>
            )}
            {isVerifiedReporter && (
              <div className={styles.verifiedBadge}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </div>
            )}
          </div>

          <div className={styles.headerInfo}>
            <div className={styles.displayName}>{user.full_name || user.email.split('@')[0]}</div>
            <div className={styles.emailRow}>{user.email}</div>
            <div className={styles.badgeRow}>
              {isPendingReporter ? (
                <span className={styles.pendingBadge}>Pending Verification</span>
              ) : (
                <span className={roleBadgeClass(user.role, styles)}>{user.role}</span>
              )}
              <span className={tierClass(user.trust_tier, styles)}>
                {user.trust_tier} tier
              </span>
            </div>
          </div>
        </div>

        {/* ── Reporter verification status ── */}
        {user.role === 'reporter' && (
          <div className={`${styles.verificationCard} ${isVerifiedReporter ? styles.verificationCardVerified : ''}`}>
            <div className={styles.verificationIcon}>
              {isVerifiedReporter ? (
                <svg viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M22 11.08V12a10 10 0 11-5.93-9.14" />
                  <polyline points="22 4 12 14.01 9 11.01" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" fill="none" stroke="#f59e0b" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
              )}
            </div>
            <div>
              <div className={`${styles.verificationTitle} ${isVerifiedReporter ? styles.verificationTitleVerified : ''}`}>
                {isVerifiedReporter ? 'Verified Reporter' : 'Verification Pending'}
              </div>
              <div className={styles.verificationDesc}>
                {isVerifiedReporter
                  ? 'Your reporter account has been verified. You have full access to submit and manage reports.'
                  : 'Your reporter account is under review. An admin will verify your credentials soon.'}
              </div>
            </div>
          </div>
        )}

        {/* ── Trust & Stats ── */}
        <div className={styles.card}>
          <div className={styles.cardTitle}>Trust & Activity</div>
          <div className={styles.statsRow}>
            <div className={styles.statBox}>
              <div className={styles.statValue}>{user.trust_points}</div>
              <div className={styles.statLabel}>Trust Points</div>
            </div>
            <div className={styles.statBox}>
              <div className={styles.statValue}>{user.trust_tier.charAt(0).toUpperCase() + user.trust_tier.slice(1)}</div>
              <div className={styles.statLabel}>Trust Tier</div>
            </div>
            <div className={styles.statBox}>
              <div className={styles.statValue}>{user.role === 'reporter' && isVerifiedReporter ? 'Active' : user.role === 'reporter' ? 'Pending' : 'Active'}</div>
              <div className={styles.statLabel}>Account Status</div>
            </div>
          </div>
        </div>

        {/* ── Personal Information ── */}
        <div className={styles.card}>
          <div className={styles.cardTitle}>Personal Information</div>
          <div className={styles.fieldGrid}>
            <div className={styles.field}>
              <div className={styles.fieldLabel}>Full Name</div>
              {user.full_name ? (
                <div className={styles.fieldValue}>{user.full_name}</div>
              ) : (
                <div className={styles.fieldEmpty}>Not set</div>
              )}
            </div>
            <div className={styles.field}>
              <div className={styles.fieldLabel}>Email</div>
              <div className={styles.fieldValue}>{user.email}</div>
            </div>
            <div className={styles.field}>
              <div className={styles.fieldLabel}>Location</div>
              {user.location ? (
                <div className={styles.fieldValue}>{user.location}</div>
              ) : (
                <div className={styles.fieldEmpty}>Not set</div>
              )}
            </div>
            {(user.role === 'reporter' || user.role === 'admin') && (
              <div className={styles.field}>
                <div className={styles.fieldLabel}>Phone</div>
                {user.phone ? (
                  <div className={styles.fieldValue}>{user.phone}</div>
                ) : (
                  <div className={styles.fieldEmpty}>Not set</div>
                )}
              </div>
            )}
            {user.bio && (
              <div className={`${styles.field} ${styles.fieldFull}`}>
                <div className={styles.fieldLabel}>Bio</div>
                <div className={styles.fieldValue}>{user.bio}</div>
              </div>
            )}
          </div>
        </div>

        {/* ── Reporter-specific info ── */}
        {user.role === 'reporter' && (
          <div className={styles.card}>
            <div className={styles.cardTitle}>Reporter Details</div>
            <div className={styles.fieldGrid}>
              <div className={styles.field}>
                <div className={styles.fieldLabel}>Organisation</div>
                {user.organisation ? (
                  <div className={styles.fieldValue}>{user.organisation}</div>
                ) : (
                  <div className={styles.fieldEmpty}>Not set</div>
                )}
              </div>
              <div className={styles.field}>
                <div className={styles.fieldLabel}>Verification Status</div>
                <div className={styles.fieldValue}>
                  {isVerifiedReporter ? 'Verified' : 'Pending admin review'}
                </div>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
