'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import styles from '../auth.module.css';

function SplitLayout({ children, tagline }: { children: React.ReactNode; tagline: string }) {
  const principles = [
    { word: 'Detect',  note: 'AI-powered waste recognition', active: false },
    { word: 'Map',     note: 'Community pollution atlas',    active: false },
    { word: 'Resolve', note: 'Coordinated field cleanup',   active: true  },
  ];
  return (
    <div className={styles.split}>
      <aside className={styles.panel}>
        <div className={styles.panelLogo}>
          <span className={styles.panelLogoDiamond} />
          <span className={styles.panelLogoWord}>WasteVision</span>
          <span className={styles.panelLogoAI}>AI</span>
        </div>
        <div className={styles.panelCenter}>
          <div className={styles.panelDiamond}>
            <div className={styles.panelDiamondOuter} />
            <div className={styles.panelDiamondInner} />
            <div className={styles.panelDiamondDot} />
          </div>
          <div className={styles.panelTaglineBlock}>
            <div className={styles.panelTaglineRule} />
            <p className={styles.panelTagline}>{tagline}</p>
            <div className={styles.panelTaglineRuleBottom} />
          </div>
          <div className={styles.panelPrinciples}>
            {principles.map(({ word, note, active }) => (
              <div key={word} className={styles.panelPrinciple}>
                <span className={styles.panelPrincipleWord} style={{ color: active ? 'var(--col-primary)' : 'var(--col-text)', opacity: active ? 0.85 : 0.28 }}>
                  {word}
                </span>
                <span className={styles.panelPrincipleNote}>{note}</span>
              </div>
            ))}
          </div>
        </div>
        <div className={styles.panelBottom}>
          {[0.2, 0.5, 0.2].map((op, i) => <div key={i} className={styles.panelBottomLine} style={{ opacity: op }} />)}
          <div className={styles.panelBottomText}>FREE · OPEN SOURCE · YOLOv8</div>
        </div>
      </aside>
      <div className={styles.formSide}>
        <div className={styles.formInner}>{children}</div>
      </div>
    </div>
  );
}

export default function ForgotPasswordPage() {
  const { forgotPassword } = useAuth();
  const router = useRouter();
  const [email,   setEmail]   = useState('');
  const [error,   setError]   = useState('');
  const [loading, setLoading] = useState(false);
  const [sent,    setSent]    = useState(false);

  const handleSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!email) { setError('Required'); return; }
    if (!/\S+@\S+\.\S+/.test(email)) { setError('Invalid email address'); return; }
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
    <SplitLayout tagline="We'll get you back in.">
      {!sent ? (
        <>
          <div className={styles.formHeading}>
            <div className={styles.formHeadingBar} />
            <h1 className={styles.formTitle}>Reset password</h1>
            <p className={styles.formSub}>Enter your email and we&apos;ll send a reset link.</p>
          </div>

          <form onSubmit={handleSubmit} noValidate>
            <div className={styles.field}>
              <label className={styles.fieldLabel}>Email</label>
              <input
                type="email"
                className={`${styles.fieldInput} ${error ? styles.fieldInputError : ''}`}
                placeholder="you@example.com"
                value={email}
                onChange={e => { setEmail(e.target.value); setError(''); }}
                autoComplete="email"
              />
              {error && <span className={styles.fieldError}>{error}</span>}
            </div>

            <div style={{ marginTop: 20 }}>
              <button type="submit" className={styles.submitBtn} disabled={loading}>
                {loading ? 'Sending…' : 'Send Reset Link'}
              </button>
            </div>
          </form>

          <div style={{ textAlign: 'center', marginTop: 22 }}>
            <button className={styles.backBtn} onClick={() => router.push('/auth/login')}>
              ← Back to sign in
            </button>
          </div>
        </>
      ) : (
        <div>
          <div className={styles.sentBar} />
          <div className={styles.sentCircle}>
            <svg width="24" height="19" viewBox="0 0 24 19" fill="none">
              <path
                d="M2 9.5L9 16.5L22 2"
                stroke="var(--col-primary)"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{
                  strokeDasharray: 35,
                  strokeDashoffset: 0,
                  animation: 'wv-checkDraw 0.55s ease 0.15s both',
                }}
              />
            </svg>
          </div>
          <h2 className={styles.sentTitle}>Check your inbox</h2>
          <p className={styles.sentBody}>
            We sent a reset link to<br />
            <strong style={{ color: 'var(--col-text)', fontWeight: 500 }}>{email}</strong>
          </p>
          <button className={styles.backBtn} onClick={() => router.push('/auth/login')}>
            ← Back to sign in
          </button>
        </div>
      )}
    </SplitLayout>
  );
}
