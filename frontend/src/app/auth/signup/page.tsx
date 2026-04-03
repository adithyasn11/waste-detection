'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { GoogleIcon } from '@/components/GoogleIcon';
import { validatePasswordStrength, getPasswordStrength } from '@/lib/auth-utils';
import styles from '../auth.module.css';

export default function SignupPage() {
  const { signup, loginWithGoogle } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Real-time match state — only show when both fields have content
  const confirmTouched = confirmPassword.length > 0;
  const passwordsMatch = password === confirmPassword;
  const showMatchError = confirmTouched && !passwordsMatch;
  const showMatchOk    = confirmTouched && passwordsMatch && confirmPassword.length >= 8;

  // Password strength validation
  const passwordValidation = useMemo(() => validatePasswordStrength(password), [password]);
  const passwordStrength = useMemo(() => getPasswordStrength(password), [password]);
  const showStrength = password.length > 0;

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    // Validate password strength
    if (!passwordValidation.isValid) {
      setError(passwordValidation.errors[0]);
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setLoading(true);
    try {
      // Call AuthContext signup which updates state
      await signup(email, password, 'user');
      // If we get here, signup succeeded and user state is updated
      // Now redirect to profile completion
      router.replace('/complete-profile');
    } catch (err: unknown) {
      // If error, it means signup failed or email verification is required
      const errorMessage = err instanceof Error ? err.message : 'Signup failed';
      if (errorMessage.includes('email') || errorMessage.includes('verify')) {
        setSuccess('Account created! Check your email to confirm, then sign in to complete your profile.');
      } else {
        setError(errorMessage);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignup = async () => {
    setGoogleLoading(true);
    setError('');
    try {
      await loginWithGoogle();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed');
      setGoogleLoading(false);
    }
  };

  return (
    <div className={styles.authPage}>
      <div className={styles.authGlow} />
      <div className={styles.authCard}>
        {/* Logo */}
        <div className={styles.cardLogo}>
          <span className={styles.cardLogoMark}>
            <span className={styles.cardLogoIcon}>W</span>
            Waste<span className={styles.cardLogoAccent}>Vision</span>
            <span className={styles.cardLogoBadge}>AI</span>
          </span>
        </div>

        <h1 className={styles.cardTitle}>Create account</h1>
        <p className={styles.cardSubtitle}>
          Already have one?{' '}
          <Link href="/auth/login">Sign in</Link>
        </p>

        {/* Google OAuth */}
        <button
          type="button"
          className={styles.googleBtn}
          onClick={handleGoogleSignup}
          disabled={googleLoading || loading}
        >
          <GoogleIcon size={18} />
          {googleLoading ? 'Redirecting…' : 'Sign up with Google'}
        </button>

        <div className={styles.divider}>or sign up with email</div>

        <form onSubmit={handleSignup}>
          <div className={styles.field}>
            <label className={styles.fieldLabel} htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              className={styles.fieldInput}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              required
            />
          </div>

          <div className={styles.field}>
            <label className={styles.fieldLabel} htmlFor="password">Password</label>
            <div className={styles.passwordWrap}>
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                className={`${styles.fieldInput} ${styles.fieldInputWithToggle}`}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min. 8 characters"
                autoComplete="new-password"
                required
              />
              <button
                type="button"
                className={styles.eyeBtn}
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                tabIndex={-1}
              >
                {showPassword ? (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>
                    <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
                    <line x1="1" y1="1" x2="23" y2="23"/>
                  </svg>
                ) : (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                    <circle cx="12" cy="12" r="3"/>
                  </svg>
                )}
              </button>
            </div>
            {/* Password strength indicator */}
            {showStrength && (
              <div style={{ marginTop: '8px' }}>
                <div style={{ display: 'flex', gap: '3px', marginBottom: '4px' }}>
                  {[1, 2, 3, 4, 5].map((level) => (
                    <div
                      key={level}
                      style={{
                        flex: 1,
                        height: '4px',
                        borderRadius: '2px',
                        backgroundColor: level <= passwordStrength.score ? passwordStrength.color : 'rgba(255,255,255,0.1)',
                        transition: 'background-color 0.2s',
                      }}
                    />
                  ))}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem' }}>
                  <span style={{ color: passwordStrength.color }}>{passwordStrength.label}</span>
                  {!passwordValidation.isValid && (
                    <span style={{ color: 'var(--col-text-muted)' }}>
                      {passwordValidation.errors[0]}
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className={styles.field}>
            <div className={styles.fieldLabelRow}>
              <label className={styles.fieldLabel} htmlFor="confirmPassword">Confirm Password</label>
              {showMatchOk    && <span className={styles.matchOk}>Matches</span>}
              {showMatchError && <span className={styles.matchErr}>No match</span>}
            </div>
            <div className={styles.passwordWrap}>
              <input
                id="confirmPassword"
                type={showConfirm ? 'text' : 'password'}
                className={`${styles.fieldInput} ${styles.fieldInputWithToggle} ${showMatchError ? styles.fieldInputError : ''} ${showMatchOk ? styles.fieldInputOk : ''}`}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat password"
                autoComplete="new-password"
                required
              />
              <button
                type="button"
                className={styles.eyeBtn}
                onClick={() => setShowConfirm((v) => !v)}
                aria-label={showConfirm ? 'Hide password' : 'Show password'}
                tabIndex={-1}
              >
                {showConfirm ? (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>
                    <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
                    <line x1="1" y1="1" x2="23" y2="23"/>
                  </svg>
                ) : (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                    <circle cx="12" cy="12" r="3"/>
                  </svg>
                )}
              </button>
            </div>
          </div>

          {error && (
            <div className={styles.errorBanner} role="alert">
              <span>!</span>
              <span>{error}</span>
            </div>
          )}
          {success && (
            <div className={styles.successBanner}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: '1px' }}><polyline points="20 6 9 17 4 12"/></svg>
              <span>{success}</span>
            </div>
          )}

          <button type="submit" className={styles.submitBtn} disabled={loading || googleLoading}>
            {loading ? 'Creating account…' : 'Create Account'}
          </button>
        </form>

        <p className={styles.footerLink} style={{ marginTop: '16px', fontSize: '0.78rem', lineHeight: 1.6 }}>
          You&apos;ll set up your profile on the next step after creating your account.
        </p>
      </div>
    </div>
  );
}
