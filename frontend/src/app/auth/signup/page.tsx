'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { GoogleIcon } from '@/components/GoogleIcon';
import styles from '../auth.module.css';

const ROLES = [
  {
    value: 'user',
    icon: '👤',
    label: 'User',
    desc: 'Browse the map, view reports, give feedback',
  },
  {
    value: 'reporter',
    icon: '📷',
    label: 'Reporter',
    desc: 'Submit waste reports from the field with GPS',
  },
];

export default function SignupPage() {
  const { signup, loginWithGoogle } = useAuth();
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState('user');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setLoading(true);
    try {
      await signup(email, password, role, fullName);
      const stored = typeof window !== 'undefined' ? localStorage.getItem('wv_access_token') : null;
      if (stored) {
        if (role === 'reporter') router.replace('/submit');
        else router.replace('/map');
      } else {
        setSuccess('Account created! Please check your email to confirm before signing in.');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Signup failed');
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
            <span className={styles.cardLogoIcon}>⬡</span>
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
            <label className={styles.fieldLabel} htmlFor="fullName">Full Name</label>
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
            <input
              id="password"
              type="password"
              className={styles.fieldInput}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Min. 6 characters"
              autoComplete="new-password"
              required
            />
          </div>

          <div className={styles.field}>
            <label className={styles.fieldLabel} htmlFor="confirmPassword">Confirm Password</label>
            <input
              id="confirmPassword"
              type="password"
              className={styles.fieldInput}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repeat password"
              autoComplete="new-password"
              required
            />
          </div>

          {/* Role selector */}
          <p className={styles.roleLabel}>Choose your role</p>
          <div className={styles.roleGrid}>
            {ROLES.map((r) => (
              <div
                key={r.value}
                className={`${styles.roleCard} ${role === r.value ? styles.selected : ''}`}
                onClick={() => setRole(r.value)}
                role="radio"
                aria-checked={role === r.value}
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && setRole(r.value)}
              >
                <span className={styles.roleCardIcon}>{r.icon}</span>
                <div>
                  <div className={styles.roleCardText}>{r.label}</div>
                  <div className={styles.roleCardDesc}>{r.desc}</div>
                </div>
              </div>
            ))}
          </div>

          {error && (
            <div className={styles.errorBanner} role="alert">
              <span>⚠</span>
              <span>{error}</span>
            </div>
          )}
          {success && (
            <div className={styles.successBanner}>
              <span>✓</span>
              <span>{success}</span>
            </div>
          )}

          <button type="submit" className={styles.submitBtn} disabled={loading || googleLoading}>
            {loading ? 'Creating account…' : 'Create Account'}
          </button>
        </form>
      </div>
    </div>
  );
}
