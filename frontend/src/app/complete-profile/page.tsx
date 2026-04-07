'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import type { CompleteProfilePayload } from '@/context/AuthContext';
import { Toast } from '@/components/Toast';
import styles from './complete-profile.module.css';

export default function CompleteProfilePage() {
  const { completeProfile, logout, setUser } = useAuth();
  const router = useRouter();

  const [ready, setReady] = useState(false);
  const [userEmail, setUserEmail] = useState('');

  const [role, setRole] = useState<'user' | 'reporter'>('user');
  const [fullName, setFullName] = useState('');
  const [bio, setBio] = useState('');
  const [location, setLocation] = useState('');
  const [organisation, setOrganisation] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [showToast, setShowToast] = useState(false);

  // One-time check: ask the backend what state the user is in
  useEffect(() => {
    let cancelled = false;

    async function check() {
      try {
        const res = await fetch('/api/auth/me', { credentials: 'include' });
        if (!res.ok) {
          window.location.replace('/auth/login');
          return;
        }
        const data = await res.json();
        if (cancelled) return;

        // Already done → dashboard
        if (data.profile_complete) {
          window.location.replace(
            data.role === 'admin' ? '/admin' : data.role === 'reporter' ? '/submit' : '/map'
          );
          return;
        }
        // Reporter already submitted → pending page
        if (data.role === 'reporter' && data.verification_requested) {
          window.location.replace('/pending-verification');
          return;
        }
        // Needs to fill out form
        setUserEmail(data.email);
        setUser(data);
        setShowToast(true);
        setReady(true);
      } catch {
        window.location.replace('/auth/login');
      }
    }

    check();
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
        organisation: role === 'reporter' ? (organisation.trim() || undefined) : undefined,
        phone: role === 'reporter' ? (phone.trim() || undefined) : undefined,
      };
      await completeProfile(payload);
      if (role === 'reporter') {
        router.replace('/pending-verification');
      } else {
        router.replace('/map');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
      setSaving(false);
    }
  }

  if (!ready) {
    return (
      <div className={styles.page}>
        <div className={styles.spinner} />
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <div className={styles.glow} />
      {showToast && (
        <Toast
          message="Account created successfully! Complete your profile to get started."
          type="success"
          duration={4000}
          onClose={() => setShowToast(false)}
        />
      )}
      <div className={styles.card}>
        <div className={styles.header}>
          <div className={styles.logoMark}>
            <span className={styles.logoIcon}>W</span>
            Waste<span className={styles.logoAccent}>Vision</span>
            <span className={styles.logoBadge}>AI</span>
          </div>
          <h1 className={styles.title}>Set up your profile</h1>
          <p className={styles.subtitle}>
            {userEmail && <span className={styles.emailPill}>{userEmail}</span>}
            Just a few details and you&apos;re in.
          </p>
        </div>
        <div className={styles.body}>
          <p className={styles.stepLabel}>Choose your role</p>
          <div className={styles.roleRow}>
            <button type="button" className={`${styles.roleBtn} ${role === 'user' ? styles.roleBtnActive : ''}`} onClick={() => setRole('user')}>
              <span className={styles.roleIcon}>USER</span>
              <span className={styles.roleTitle}>User</span>
              {role === 'user' && <span className={styles.roleCheck}><svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="2 6 5 9 10 3"/></svg></span>}
            </button>
            <button type="button" className={`${styles.roleBtn} ${role === 'reporter' ? styles.roleBtnActive : ''}`} onClick={() => setRole('reporter')}>
              <span className={styles.roleIcon}>REPORT</span>
              <span className={styles.roleTitle}>Reporter</span>
              {role === 'reporter' && <span className={styles.roleCheck}><svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="2 6 5 9 10 3"/></svg></span>}
            </button>
          </div>
          <div className={styles.field}>
            <label className={styles.fieldLabel} htmlFor="fullName">Full Name <span className={styles.required}>*</span></label>
            <input id="fullName" type="text" className={styles.fieldInput} value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Jane Smith" autoComplete="name" />
          </div>
          <div className={styles.field}>
            <label className={styles.fieldLabel} htmlFor="location">Location</label>
            <input id="location" type="text" className={styles.fieldInput} value={location} onChange={(e) => setLocation(e.target.value)} placeholder="City, Country" autoComplete="address-level2" />
          </div>
          <div className={styles.field}>
            <label className={styles.fieldLabel} htmlFor="bio">Bio</label>
            <textarea id="bio" className={`${styles.fieldInput} ${styles.fieldTextarea}`} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Tell us a little about yourself…" rows={3} maxLength={280} />
            <span className={styles.charCount}>{bio.length}/280</span>
          </div>
          {role === 'reporter' && (
            <>
              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="organisation">Organisation / Team</label>
                <input id="organisation" type="text" className={styles.fieldInput} value={organisation} onChange={(e) => setOrganisation(e.target.value)} placeholder="e.g. Green Earth NGO (optional)" />
              </div>
              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="phone">Contact Phone</label>
                <input id="phone" type="tel" className={styles.fieldInput} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+1 555 000 0000 (optional)" autoComplete="tel" />
              </div>
            </>
          )}
          {error && <div className={styles.errorBanner} role="alert"><span>!</span> {error}</div>}
          <button type="button" className={styles.primaryBtn} onClick={handleSave} disabled={saving}>
            {saving ? 'Saving…' : 'Complete Setup →'}
          </button>
        </div>
      </div>
    </div>
  );
}
