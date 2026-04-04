'use client';

import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import type { CompleteProfilePayload } from '@/context/AuthContext';
import { Toast } from '@/components/Toast';
import styles from './complete-profile.module.css';

export default function CompleteProfilePage() {
  const { user, isLoading, completeProfile, refreshSession } = useAuth();
  const router = useRouter();

  const [role, setRole] = useState<'user' | 'reporter'>('user');
  const [fullName, setFullName] = useState('');  // Always start empty - user fills it here
  const [bio, setBio] = useState('');
  const [location, setLocation] = useState('');
  // Reporter-only
  const [organisation, setOrganisation] = useState('');
  const [phone, setPhone] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [showAccountCreatedToast, setShowAccountCreatedToast] = useState(false);
  const [hydrating, setHydrating] = useState(false);

  // If auth finished loading but user is null, try refreshing session (cookies may be set but state not hydrated)
  useEffect(() => {
    if (!isLoading && !user && !hydrating) {
      setHydrating(true);
      refreshSession().finally(() => setHydrating(false));
    }
  }, [isLoading, user, hydrating, refreshSession]);

  // Show account created toast only on first load
  useEffect(() => {
    const hasShownToast = sessionStorage.getItem('accountCreatedToastShown');
    if (!hasShownToast && !isLoading && user && !user.profile_complete) {
      setShowAccountCreatedToast(true);
      sessionStorage.setItem('accountCreatedToastShown', 'true');
    }
  }, [isLoading, user]);

  // Redirect reporters who already submitted for verification
  useEffect(() => {
    if (!isLoading && user) {
      if (user.role === 'reporter' && user.verification_requested && !user.reporter_verified) {
        router.replace('/pending-verification');
        return;
      }
      if (user.profile_complete) {
        router.replace(user.role === 'admin' ? '/admin' : user.role === 'reporter' ? '/submit' : '/map');
      }
    }
  }, [isLoading, user, router]);

  async function handleSave() {
    setError('');
    if (!fullName.trim()) {
      setError('Please enter your full name');
      return;
    }
    setSaving(true);
    try {
      const payload: CompleteProfilePayload = {
        role,
        full_name: fullName.trim(),
        bio: bio.trim() || undefined,
        location: location.trim() || undefined,
        // avatar_url removed - not in database schema
        organisation: role === 'reporter' ? (organisation.trim() || undefined) : undefined,
        phone: role === 'reporter' ? (phone.trim() || undefined) : undefined,
      };
      await completeProfile(payload);
      // Reporters need admin verification — redirect to pending page
      router.replace(role === 'reporter' ? '/pending-verification' : '/map');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setSaving(false);
    }
  }

  if (isLoading || hydrating) {
    return (
      <div className={styles.page}>
        <div className={styles.spinner} />
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <div className={styles.glow} />

      {showAccountCreatedToast && (
        <Toast
          message="Account created successfully! Complete your profile to get started."
          type="success"
          duration={4000}
          onClose={() => setShowAccountCreatedToast(false)}
        />
      )}

      <div className={styles.card}>
        {/* Header */}
        <div className={styles.header}>
          <div className={styles.logoMark}>
            <span className={styles.logoIcon}>W</span>
            Waste<span className={styles.logoAccent}>Vision</span>
            <span className={styles.logoBadge}>AI</span>
          </div>
          <h1 className={styles.title}>Set up your profile</h1>
          <p className={styles.subtitle}>
            {user?.email && <span className={styles.emailPill}>{user.email}</span>}
            Just a few details and you&apos;re in.
          </p>
        </div>

        <div className={styles.body}>
          {/* Role Selection - Side by Side */}
          <p className={styles.stepLabel}>Choose your role</p>
          <div className={styles.roleRow}>
            <button
              type="button"
              className={`${styles.roleBtn} ${role === 'user' ? styles.roleBtnActive : ''}`}
              onClick={() => setRole('user')}
            >
              <span className={styles.roleIcon}>USER</span>
              <span className={styles.roleTitle}>User</span>
              {role === 'user' && (
                <span className={styles.roleCheck}>
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="2 6 5 9 10 3"/></svg>
                </span>
              )}
            </button>
            <button
              type="button"
              className={`${styles.roleBtn} ${role === 'reporter' ? styles.roleBtnActive : ''}`}
              onClick={() => setRole('reporter')}
            >
              <span className={styles.roleIcon}>REPORT</span>
              <span className={styles.roleTitle}>Reporter</span>
              {role === 'reporter' && (
                <span className={styles.roleCheck}>
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="2 6 5 9 10 3"/></svg>
                </span>
              )}
            </button>
          </div>

          {/* Common fields */}
          <div className={styles.field}>
            <label className={styles.fieldLabel} htmlFor="fullName">
              Full Name <span className={styles.required}>*</span>
            </label>
            <input
              id="fullName"
              type="text"
              className={styles.fieldInput}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Jane Smith"
              autoComplete="name"
            />
          </div>

          <div className={styles.field}>
            <label className={styles.fieldLabel} htmlFor="location">Location</label>
            <input
              id="location"
              type="text"
              className={styles.fieldInput}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="City, Country"
              autoComplete="address-level2"
            />
          </div>

          <div className={styles.field}>
            <label className={styles.fieldLabel} htmlFor="bio">Bio</label>
            <textarea
              id="bio"
              className={`${styles.fieldInput} ${styles.fieldTextarea}`}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tell us a little about yourself…"
              rows={3}
              maxLength={280}
            />
            <span className={styles.charCount}>{bio.length}/280</span>
          </div>

          {/* Reporter-only fields */}
          {role === 'reporter' && (
            <>
              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="organisation">Organisation / Team</label>
                <input
                  id="organisation"
                  type="text"
                  className={styles.fieldInput}
                  value={organisation}
                  onChange={(e) => setOrganisation(e.target.value)}
                  placeholder="e.g. Green Earth NGO (optional)"
                />
              </div>

              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="phone">Contact Phone</label>
                <input
                  id="phone"
                  type="tel"
                  className={styles.fieldInput}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+1 555 000 0000 (optional)"
                  autoComplete="tel"
                />
              </div>
            </>
          )}

          {error && (
            <div className={styles.errorBanner} role="alert">
              <span>!</span> {error}
            </div>
          )}

          <button
            type="button"
            className={styles.primaryBtn}
            onClick={handleSave}
            disabled={saving}
          >
            {saving ? 'Saving…' : 'Complete Setup →'}
          </button>
        </div>
      </div>
    </div>
  );
}
