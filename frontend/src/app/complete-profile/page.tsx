'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import type { CompleteProfilePayload } from '@/context/AuthContext';
import { Toast } from '@/components/Toast';
import styles from './complete-profile.module.css';

export default function CompleteProfilePage() {
  const { user, isLoading, completeProfile } = useAuth();
  const router = useRouter();

  const [ready, setReady] = useState(false);
  const [userEmail, setUserEmail] = useState('');

  const [role, setRole] = useState<'user' | 'reporter'>('user');
  const [fullName, setFullName] = useState('');
  const [bio, setBio] = useState('');
  const [location, setLocation] = useState('');
  const [organisation, setOrganisation] = useState('');
  const [phone, setPhone] = useState('');
  const [idNumber, setIdNumber] = useState('');

  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [idImageFile, setIdImageFile] = useState<File | null>(null);
  const [idImagePreview, setIdImagePreview] = useState('');

  const avatarRef = useRef<HTMLInputElement>(null);
  const idImageRef = useRef<HTMLInputElement>(null);

  const [saving, setSaving] = useState(false);
  const [uploadStep, setUploadStep] = useState('');
  const [error, setError] = useState('');
  const [showToast, setShowToast] = useState(false);

  useEffect(() => {
    if (isLoading) return;
    if (!user) { window.location.replace('/auth/login'); return; }
    if (user.profile_complete) {
      window.location.replace(
        user.role === 'admin' ? '/admin' : user.role === 'reporter' ? '/reporter' : '/map'
      );
      return;
    }
    if (user.role === 'reporter' && user.verification_requested && !user.reporter_verified) {
      window.location.replace('/pending-verification');
      return;
    }
    const email = user.email;
    const t = setTimeout(() => { setUserEmail(email); setShowToast(true); setReady(true); }, 0);
    return () => clearTimeout(t);
  }, [isLoading, user]);

  function onAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) { setError('Profile photo must be under 5 MB'); return; }
    setAvatarFile(f);
    setAvatarPreview(URL.createObjectURL(f));
    setError('');
  }

  function onIdImageChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 10 * 1024 * 1024) { setError('ID document must be under 10 MB'); return; }
    setIdImageFile(f);
    setIdImagePreview(URL.createObjectURL(f));
    setError('');
  }

  async function handleSave() {
    setError('');
    if (!fullName.trim()) { setError('Full name is required'); return; }
    if (role === 'reporter') {
      if (!idNumber.trim()) { setError('ID / badge number is required for reporters'); return; }
      if (!idImageFile) { setError('ID document photo is required for reporters'); return; }
    }

    setSaving(true);
    try {
      // Show contextual progress step
      if (avatarFile && role === 'reporter' && idImageFile) {
        setUploadStep('Uploading profile photo & ID…');
      } else if (avatarFile) {
        setUploadStep('Uploading profile photo…');
      } else if (role === 'reporter' && idImageFile) {
        setUploadStep('Uploading ID document…');
      } else {
        setUploadStep('Saving profile…');
      }

      const payload: CompleteProfilePayload = {
        role,
        full_name: fullName.trim(),
        bio: bio.trim() || undefined,
        location: location.trim() || undefined,
        organisation: role === 'reporter' ? (organisation.trim() || undefined) : undefined,
        phone: role === 'reporter' ? (phone.trim() || undefined) : undefined,
        id_number: role === 'reporter' ? idNumber.trim() : undefined,
        avatarFile: avatarFile ?? undefined,
        idImageFile: role === 'reporter' ? (idImageFile ?? undefined) : undefined,
      };

      await completeProfile(payload);
      setUploadStep('Done! Redirecting…');
      router.replace(role === 'reporter' ? '/pending-verification' : '/map');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      setSaving(false);
      setUploadStep('');
    }
  }

  if (!ready) {
    return (
      <div className={styles.page}>
        <div className={styles.loadingCenter}>
          <div className={styles.spinner} />
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      {showToast && (
        <Toast
          message="Account created! Complete your profile to continue."
          type="success"
          duration={4000}
          onClose={() => setShowToast(false)}
        />
      )}

      <div className={styles.layout}>
        {/* Left panel */}
        <div className={styles.leftPanel}>
          <div className={styles.brand}>
            <span className={styles.brandW}>W</span>
            <span className={styles.brandName}>WasteVision</span>
            <span className={styles.brandBadge}>AI</span>
          </div>
          <h1 className={styles.leftTitle}>Set up your<br />profile</h1>
          <p className={styles.leftSub}>Choose your role and fill in a few details to get started with the platform.</p>

          <div className={styles.roleCards}>
            <button
              type="button"
              className={`${styles.roleCard} ${role === 'user' ? styles.roleCardActive : ''}`}
              onClick={() => setRole('user')}
            >
              <div className={styles.roleCardIcon}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/></svg>
              </div>
              <div className={styles.roleCardText}>
                <span className={styles.roleCardTitle}>User</span>
                <span className={styles.roleCardDesc}>Browse the map, view waste reports and hotspots</span>
              </div>
              <div className={`${styles.roleCardCheck} ${role === 'user' ? styles.roleCardCheckActive : ''}`}>
                {role === 'user' && <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="2 6 5 9 10 3"/></svg>}
              </div>
            </button>

            <button
              type="button"
              className={`${styles.roleCard} ${role === 'reporter' ? styles.roleCardActive : ''}`}
              onClick={() => setRole('reporter')}
            >
              <div className={styles.roleCardIcon}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 17l-6.2 4.3 2.4-7.4L2 9.4h7.6z"/></svg>
              </div>
              <div className={styles.roleCardText}>
                <span className={styles.roleCardTitle}>Reporter</span>
                <span className={styles.roleCardDesc}>Submit waste reports and take on cleanup jobs</span>
              </div>
              <div className={`${styles.roleCardCheck} ${role === 'reporter' ? styles.roleCardCheckActive : ''}`}>
                {role === 'reporter' && <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="2 6 5 9 10 3"/></svg>}
              </div>
            </button>
          </div>

          {role === 'reporter' && (
            <div className={styles.verifyNote}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><path d="M12 8v4m0 4h.01"/></svg>
              Reporter accounts require admin verification before activation. You&apos;ll need to upload your ID.
            </div>
          )}
        </div>

        {/* Right panel — form */}
        <div className={styles.rightPanel}>
          <div className={styles.formHeader}>
            <span className={styles.emailBadge}>{userEmail}</span>
          </div>

          {/* Avatar */}
          <div className={styles.avatarRow}>
            <button type="button" className={styles.avatarBtn} onClick={() => avatarRef.current?.click()} title="Upload profile photo">
              {avatarPreview
                ? <img src={avatarPreview} alt="avatar" className={styles.avatarImg} /> // eslint-disable-line @next/next/no-img-element
                : (
                  <span className={styles.avatarInitial}>
                    {fullName ? fullName[0].toUpperCase() : <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/></svg>}
                  </span>
                )
              }
              <span className={styles.avatarOverlay}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
              </span>
            </button>
            <div className={styles.avatarMeta}>
              <span className={styles.avatarLabel}>Profile photo</span>
              <span className={styles.avatarHint}>Optional · JPG or PNG · max 5 MB</span>
            </div>
            <input ref={avatarRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={onAvatarChange} />
          </div>

          {/* Basic fields */}
          <div className={styles.fieldGroup}>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="fullName">Full Name <span className={styles.req}>*</span></label>
              <input id="fullName" type="text" className={styles.input} value={fullName} onChange={e => setFullName(e.target.value)} placeholder="Jane Smith" autoComplete="name" />
            </div>
            <div className={styles.fieldRow}>
              <div className={styles.field}>
                <label className={styles.label} htmlFor="location">Location</label>
                <input id="location" type="text" className={styles.input} value={location} onChange={e => setLocation(e.target.value)} placeholder="City, Country" />
              </div>
              <div className={styles.field}>
                <label className={styles.label} htmlFor="phone">Phone</label>
                <input id="phone" type="tel" className={styles.input} value={phone} onChange={e => setPhone(e.target.value)} placeholder="+1 555 000 0000" autoComplete="tel" />
              </div>
            </div>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="bio">Bio</label>
              <textarea id="bio" className={`${styles.input} ${styles.textarea}`} value={bio} onChange={e => setBio(e.target.value)} placeholder="Tell us a little about yourself…" rows={3} maxLength={280} />
              <span className={styles.charCount}>{bio.length}/280</span>
            </div>
          </div>

          {/* Reporter-only verification section */}
          {role === 'reporter' && (
            <div className={styles.verifySection}>
              <div className={styles.verifySectionHeader}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                Identity Verification
              </div>

              <div className={styles.field}>
                <label className={styles.label} htmlFor="organisation">Organisation / Team</label>
                <input id="organisation" type="text" className={styles.input} value={organisation} onChange={e => setOrganisation(e.target.value)} placeholder="e.g. Green Earth NGO (optional)" />
              </div>

              <div className={styles.field}>
                <label className={styles.label} htmlFor="idNumber">ID / Badge Number <span className={styles.req}>*</span></label>
                <input id="idNumber" type="text" className={styles.input} value={idNumber} onChange={e => setIdNumber(e.target.value)} placeholder="National ID, Employee ID, badge number…" />
              </div>

              <div className={styles.field}>
                <label className={styles.label}>ID Document Photo <span className={styles.req}>*</span></label>
                <button type="button" className={`${styles.idUploadBox} ${idImagePreview ? styles.idUploadBoxFilled : ''}`} onClick={() => idImageRef.current?.click()}>
                  {idImagePreview
                    ? (
                      <>
                        <img src={idImagePreview} alt="ID preview" className={styles.idPreviewImg} /> {/* eslint-disable-line @next/next/no-img-element */}
                        <span className={styles.idChangeOverlay}>Click to change</span>
                      </>
                    )
                    : (
                      <div className={styles.idUploadEmpty}>
                        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3"><rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="8" cy="12" r="2"/><path d="M14 10h4M14 14h4"/></svg>
                        <span className={styles.idUploadTitle}>Upload ID document</span>
                        <span className={styles.idUploadSub}>Passport, national ID, employee badge · JPG PNG PDF · max 10 MB</span>
                      </div>
                    )
                  }
                </button>
                <input ref={idImageRef} type="file" accept="image/*,.pdf" style={{ display: 'none' }} onChange={onIdImageChange} />
                <span className={styles.fieldNote}>Only visible to admins for verification. Never shared publicly.</span>
              </div>
            </div>
          )}

          {error && (
            <div className={styles.errorBox} role="alert">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><path d="M12 8v4m0 4h.01"/></svg>
              {error}
            </div>
          )}

          <button type="button" className={styles.submitBtn} onClick={handleSave} disabled={saving}>
            {saving
              ? <><span className={styles.btnSpinner} />{uploadStep || 'Saving…'}</>
              : <>{role === 'reporter' ? 'Submit for Verification →' : 'Complete Setup →'}</>
            }
          </button>

          {role === 'reporter' && !saving && (
            <p className={styles.submitNote}>Your account will be reviewed by an admin before you can submit reports.</p>
          )}
        </div>
      </div>
    </div>
  );
}
