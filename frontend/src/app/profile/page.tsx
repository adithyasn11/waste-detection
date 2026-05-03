'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import PageLoader from '@/components/PageLoader';
import styles from './profile.module.css';

// ── Helpers ───────────────────────────────────────────────────────────────────

function getInitials(name: string, email: string) {
  if (name) return name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  return email?.[0]?.toUpperCase() ?? 'U';
}

function roleBadgeClass(role: string, s: Record<string, string>) {
  if (role === 'reporter') return `${s.roleBadge} ${s.roleBadgeReporter}`;
  if (role === 'admin')    return `${s.roleBadge} ${s.roleBadgeAdmin}`;
  return `${s.roleBadge} ${s.roleBadgeUser}`;
}

function tierClass(tier: string, s: Record<string, string>) {
  if (tier === 'silver') return `${s.tierBadge} ${s.tierSilver}`;
  if (tier === 'gold')   return `${s.tierBadge} ${s.tierGold}`;
  return `${s.tierBadge} ${s.tierBronze}`;
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function ProfilePage() {
  const { user, isLoading, updateProfile } = useAuth();
  const router = useRouter();

  // ── edit state
  const [isEditing, setIsEditing]   = useState(false);
  const [saving, setSaving]         = useState(false);
  const [saveError, setSaveError]   = useState('');
  const [saveSuccess, setSaveSuccess] = useState(false);

  // ── form fields
  const [fullName, setFullName]       = useState('');
  const [bio, setBio]                 = useState('');
  const [location, setLocation]       = useState('');
  const [phone, setPhone]             = useState('');
  const [organisation, setOrganisation] = useState('');

  // ── avatar
  const [avatarFile, setAvatarFile]       = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isLoading && !user) router.replace('/auth/login');
  }, [user, isLoading, router]);

  // Prime form when user loads or edit opens
  useEffect(() => {
    if (user && isEditing) {
      setFullName(user.full_name || '');
      setBio(user.bio || '');
      setLocation(user.location || '');
      setPhone(user.phone || '');
      setOrganisation(user.organisation || '');
      setAvatarFile(null);
      setAvatarPreview(null);
      setSaveError('');
      setSaveSuccess(false);
    }
  }, [user, isEditing]);

  // Revoke object URL on unmount / change
  useEffect(() => () => { if (avatarPreview) URL.revokeObjectURL(avatarPreview); }, [avatarPreview]);

  const handleAvatarChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (!f.type.startsWith('image/')) { setSaveError('Avatar must be an image file.'); return; }
    if (f.size > 10 * 1024 * 1024)   { setSaveError('Avatar must be under 10 MB.'); return; }
    setSaveError('');
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    setAvatarFile(f);
    setAvatarPreview(URL.createObjectURL(f));
    // clear the input so re-selecting the same file triggers onChange again
    e.target.value = '';
  }, [avatarPreview]);

  const handleCancel = () => {
    setIsEditing(false);
    setAvatarFile(null);
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    setAvatarPreview(null);
  };

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);
    setSaveError('');
    setSaveSuccess(false);
    try {
      await updateProfile({
        full_name:    fullName.trim()    || undefined,
        bio:          bio.trim()         || undefined,
        location:     location.trim()    || undefined,
        phone:        phone.trim()       || undefined,
        organisation: organisation.trim()|| undefined,
        avatarFile:   avatarFile         || undefined,
      });
      setSaveSuccess(true);
      setIsEditing(false);
      setAvatarFile(null);
      setAvatarPreview(null);
      setTimeout(() => setSaveSuccess(false), 3500);
    } catch (err: unknown) {
      setSaveError(err instanceof Error ? err.message : 'Update failed. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  if (isLoading || !user) return <PageLoader visible={true} />;

  const initials        = getInitials(user.full_name, user.email);
  const isPendingReporter = user.role === 'reporter' && !user.reporter_verified;
  const isVerifiedReporter = user.role === 'reporter' && user.reporter_verified;
  const isReporterOrAdmin  = user.role === 'reporter' || user.role === 'admin';
  const displayAvatar   = avatarPreview || user.avatar_url;

  return (
    <div className={styles.page}>
      <div className={styles.inner}>

        {/* ── Header card ── */}
        <div className={styles.headerCard}>

          {/* Avatar */}
          <div className={styles.avatarWrap}>
            {displayAvatar ? (
              <img src={displayAvatar} alt={user.full_name || 'Profile'} className={styles.avatarImg} />
            ) : (
              <div className={styles.avatarInitials}>{initials}</div>
            )}
            {isVerifiedReporter && !isEditing && (
              <div className={styles.verifiedBadge}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </div>
            )}
            {isEditing && (
              <button
                type="button"
                className={styles.avatarEditBtn}
                onClick={() => avatarInputRef.current?.click()}
                title="Change photo"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z"/>
                  <circle cx="12" cy="13" r="4"/>
                </svg>
                {avatarFile ? 'Change' : 'Photo'}
              </button>
            )}
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={handleAvatarChange}
            />
            {avatarFile && isEditing && (
              <div className={styles.avatarFilename}>{avatarFile.name}</div>
            )}
          </div>

          {/* Name / email / badges */}
          <div className={styles.headerInfo}>
            {isEditing ? (
              <input
                className={styles.nameInput}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your full name"
                maxLength={100}
              />
            ) : (
              <div className={styles.displayName}>{user.full_name || user.email.split('@')[0]}</div>
            )}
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
              {avatarFile && isEditing && (
                <span className={styles.avatarChangedBadge}>Photo ready to save</span>
              )}
            </div>
          </div>

          {/* Edit / Save / Cancel buttons */}
          <div className={styles.headerActions}>
            {!isEditing ? (
              <button className={styles.editBtn} onClick={() => setIsEditing(true)}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/>
                  <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/>
                </svg>
                Edit Profile
              </button>
            ) : (
              <div className={styles.saveRow}>
                <button className={styles.cancelBtn} onClick={handleCancel} disabled={saving}>
                  Cancel
                </button>
                <button className={styles.saveBtn} onClick={handleSave} disabled={saving}>
                  {saving ? (
                    <>
                      <span className={styles.savingSpinner} />
                      Saving…
                    </>
                  ) : 'Save Changes'}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* ── Feedback banners ── */}
        {saveSuccess && (
          <div className={styles.successBanner}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12"/>
            </svg>
            Profile updated successfully.
          </div>
        )}
        {saveError && (
          <div className={styles.errorBanner}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
            </svg>
            {saveError}
            <button className={styles.bannerClose} onClick={() => setSaveError('')}>×</button>
          </div>
        )}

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

        {/* ── Trust & Activity ── */}
        <div className={styles.card}>
          <div className={styles.cardTitle}>Trust &amp; Activity</div>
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
              <div className={styles.statValue}>
                {user.role === 'reporter' && isVerifiedReporter ? 'Active' : user.role === 'reporter' ? 'Pending' : 'Active'}
              </div>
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
              {isEditing ? (
                <input className={styles.fieldInput} value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Your full name" maxLength={100} />
              ) : user.full_name ? (
                <div className={styles.fieldValue}>{user.full_name}</div>
              ) : (
                <div className={styles.fieldEmpty}>Not set</div>
              )}
            </div>

            <div className={styles.field}>
              <div className={styles.fieldLabel}>Email</div>
              <div className={styles.fieldValue}>{user.email}</div>
              <div className={styles.fieldHint}>Email cannot be changed here</div>
            </div>

            <div className={styles.field}>
              <div className={styles.fieldLabel}>Location</div>
              {isEditing ? (
                <input className={styles.fieldInput} value={location} onChange={(e) => setLocation(e.target.value)} placeholder="City, Country" maxLength={200} />
              ) : user.location ? (
                <div className={styles.fieldValue}>{user.location}</div>
              ) : (
                <div className={styles.fieldEmpty}>Not set</div>
              )}
            </div>

            {isReporterOrAdmin && (
              <div className={styles.field}>
                <div className={styles.fieldLabel}>Phone</div>
                {isEditing ? (
                  <input className={styles.fieldInput} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+1 234 567 8900" maxLength={30} />
                ) : user.phone ? (
                  <div className={styles.fieldValue}>{user.phone}</div>
                ) : (
                  <div className={styles.fieldEmpty}>Not set</div>
                )}
              </div>
            )}

            <div className={`${styles.field} ${styles.fieldFull}`}>
              <div className={styles.fieldLabel}>Bio</div>
              {isEditing ? (
                <textarea
                  className={styles.fieldTextarea}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Tell others a bit about yourself…"
                  maxLength={500}
                  rows={3}
                />
              ) : user.bio ? (
                <div className={styles.fieldValue}>{user.bio}</div>
              ) : (
                <div className={styles.fieldEmpty}>Not set</div>
              )}
            </div>

          </div>
        </div>

        {/* ── Reporter-specific info ── */}
        {user.role === 'reporter' && (
          <div className={styles.card}>
            <div className={styles.cardTitle}>Reporter Details</div>
            <div className={styles.fieldGrid}>

              <div className={styles.field}>
                <div className={styles.fieldLabel}>Organisation</div>
                {isEditing ? (
                  <input className={styles.fieldInput} value={organisation} onChange={(e) => setOrganisation(e.target.value)} placeholder="Your organisation or NGO" maxLength={200} />
                ) : user.organisation ? (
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

        {/* ── Mobile save bar (sticky bottom) — visible only when editing ── */}
        {isEditing && (
          <div className={styles.mobileSaveBar}>
            {saveError && (
              <div className={styles.mobileSaveError}>{saveError}</div>
            )}
            <div className={styles.mobileSaveBtns}>
              <button className={styles.cancelBtn} onClick={handleCancel} disabled={saving}>Cancel</button>
              <button className={styles.saveBtn} onClick={handleSave} disabled={saving}>
                {saving ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
