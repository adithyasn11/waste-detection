'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import styles from '../auth.module.css';

export default function ForgotPasswordPage() {
  const { forgotPassword } = useAuth();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await forgotPassword(email);
      setSent(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to send reset email');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.authPage}>
      <div className={styles.authGlow} />
      <div className={styles.authCard}>
        {/* Back link */}
        <Link href="/auth/login" className={styles.backLink}>
          ← Back to login
        </Link>

        {/* Logo */}
        <div className={styles.cardLogo}>
          <span className={styles.cardLogoMark}>
            <span className={styles.cardLogoIcon}>W</span>
            Waste<span className={styles.cardLogoAccent}>Vision</span>
            <span className={styles.cardLogoBadge}>AI</span>
          </span>
        </div>

        {sent ? (
          <div className={styles.sentState}>
            <span className={styles.sentIcon}>📬</span>
            <p className={styles.sentTitle}>Check your inbox</p>
            <p className={styles.sentBody}>
              A password reset link was sent to <strong>{email}</strong>.
              <br />
              Don&apos;t see it? Check your spam folder.
            </p>
            <Link href="/auth/login" className={styles.ghostBtn}>
              ← Back to Login
            </Link>
          </div>
        ) : (
          <>
            <h1 className={styles.cardTitle}>Reset password</h1>
            <p className={styles.cardSubtitle}>
              Enter your email and we&apos;ll send you a reset link.
            </p>

            <form onSubmit={handleSubmit}>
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

              {error && (
                <div className={styles.errorBanner} role="alert">
                  <span>!</span>
                  <span>{error}</span>
                </div>
              )}

              <button type="submit" className={styles.submitBtn} disabled={loading}>
                {loading ? 'Sending…' : 'Send Reset Link'}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
