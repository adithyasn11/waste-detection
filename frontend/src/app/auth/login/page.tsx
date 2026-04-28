'use client';

import { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import PageLoader from '@/components/PageLoader';
import { useAuth } from '@/context/AuthContext';
import { GoogleIcon } from '@/components/GoogleIcon';
import styles from '../auth.module.css';

/* ── Split layout shared component ─────────────────────────────── */
function SplitLayout({ children, tagline }: { children: React.ReactNode; tagline: string }) {
  const principles = [
    { word: 'Detect',  note: 'AI-powered waste recognition', active: true  },
    { word: 'Map',     note: 'Community pollution atlas',    active: false },
    { word: 'Resolve', note: 'Coordinated field cleanup',   active: false },
  ];

  return (
    <div className={styles.split}>
      {/* LEFT — brand panel */}
      <aside className={styles.panel}>
        {/* Logo */}
        <div className={styles.panelLogo}>
          <span className={styles.panelLogoDiamond} />
          <span className={styles.panelLogoWord}>WasteVision</span>
          <span className={styles.panelLogoAI}>AI</span>
        </div>

        {/* Center composition */}
        <div className={styles.panelCenter}>
          {/* Diamond ornament */}
          <div className={styles.panelDiamond}>
            <div className={styles.panelDiamondOuter} />
            <div className={styles.panelDiamondInner} />
            <div className={styles.panelDiamondDot} />
          </div>

          {/* Tagline */}
          <div className={styles.panelTaglineBlock}>
            <div className={styles.panelTaglineRule} />
            <p className={styles.panelTagline}>{tagline}</p>
            <div className={styles.panelTaglineRuleBottom} />
          </div>

          {/* Principles */}
          <div className={styles.panelPrinciples}>
            {principles.map(({ word, note, active }, i) => (
              <div key={word} className={styles.panelPrinciple}>
                <span
                  className={styles.panelPrincipleWord}
                  style={{
                    color: active ? 'var(--col-primary)' : 'var(--col-text)',
                    opacity: active ? 0.85 : 0.28,
                  }}
                >
                  {word}
                </span>
                <span className={styles.panelPrincipleNote}>{note}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom ruled lines */}
        <div className={styles.panelBottom}>
          {[0.2, 0.5, 0.2].map((op, i) => (
            <div key={i} className={styles.panelBottomLine} style={{ opacity: op }} />
          ))}
          <div className={styles.panelBottomText}>FREE · OPEN SOURCE · YOLOv8</div>
        </div>
      </aside>

      {/* RIGHT — form */}
      <div className={styles.formSide}>
        <div className={styles.formInner}>{children}</div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<PageLoader visible={true} />}>
      <LoginContent />
    </Suspense>
  );
}

function LoginContent() {
  const { login, loginWithGoogle } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw]     = useState(false);
  const [loading, setLoading]   = useState(false);
  const [gLoading, setGLoading] = useState(false);
  const [transitioning, setTransitioning] = useState(false);
  const [errors, setErrors]     = useState<Record<string, string>>({});
  const [shake, setShake]       = useState(false);

  const validate = () => {
    const e: Record<string, string> = {};
    if (!email)                            e.email = 'Required';
    else if (!/\S+@\S+\.\S+/.test(email)) e.email = 'Invalid email';
    if (!password) e.password = 'Required';
    return e;
  };

  const handleLogin = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const e = validate();
    if (Object.keys(e).length) {
      setErrors(e);
      setShake(true);
      setTimeout(() => setShake(false), 500);
      return;
    }
    setLoading(true);
    setTransitioning(false);
    setErrors({});
    let handingOffToRoute = false;
    try {
      const user = await login(email, password);
      if (!user.profile_complete) {
        handingOffToRoute = true;
        setTransitioning(true);
        router.replace('/complete-profile');
        return;
      }
      const next = searchParams.get('next');
      handingOffToRoute = true;
      setTransitioning(true);
      if (next?.startsWith('/')) router.replace(next);
      else if (user.role === 'admin') router.replace('/admin');
      else if (user.role === 'reporter') router.replace(user.reporter_verified ? '/reporter' : '/pending-verification');
      else router.replace('/');
    } catch (err: unknown) {
      setErrors({ form: err instanceof Error ? err.message : 'Login failed' });
      setShake(true);
      setTimeout(() => setShake(false), 500);
      setTransitioning(false);
    } finally {
      if (!handingOffToRoute) setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setGLoading(true);
    try { await loginWithGoogle(); }
    catch (err: unknown) {
      setErrors({ form: err instanceof Error ? err.message : 'Google sign-in failed' });
      setGLoading(false);
    }
  };

  return (
    <SplitLayout tagline="Welcome back. The environment needs you.">
      <PageLoader visible={transitioning} />
      {/* Heading */}
      <div className={styles.formHeading}>
        <div className={styles.formHeadingBar} />
        <h1 className={styles.formTitle}>Sign in</h1>
        <p className={styles.formSub}>Continue to WasteVision AI</p>
      </div>

      <form onSubmit={handleLogin} noValidate className={shake ? styles.shake : ''}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* Email */}
          <div className={styles.field}>
            <label className={styles.fieldLabel}>Email</label>
            <input
              type="email"
              className={`${styles.fieldInput} ${errors.email ? styles.fieldInputError : ''}`}
              placeholder="you@example.com"
              value={email}
              onChange={e => { setEmail(e.target.value); setErrors(p => ({ ...p, email: '' })); }}
              autoComplete="email"
            />
            {errors.email && <span className={styles.fieldError}>{errors.email}</span>}
          </div>

          {/* Password */}
          <div className={styles.field}>
            <div className={styles.fieldLabelRow}>
              <label className={styles.fieldLabel}>Password</label>
              <button type="button" className={styles.forgotBtn} onClick={() => router.push('/auth/forgot-password')}>
                Forgot password?
              </button>
            </div>
            <div className={styles.passwordWrap}>
              <input
                type={showPw ? 'text' : 'password'}
                className={`${styles.fieldInput} ${styles.fieldInputWithToggle} ${errors.password ? styles.fieldInputError : ''}`}
                placeholder="••••••••"
                value={password}
                onChange={e => { setPassword(e.target.value); setErrors(p => ({ ...p, password: '' })); }}
                autoComplete="current-password"
              />
              <button type="button" className={styles.eyeBtn} onClick={() => setShowPw(v => !v)} tabIndex={-1}>
                {showPw
                  ? <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
                  : <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                }
              </button>
            </div>
            {errors.password && <span className={styles.fieldError}>{errors.password}</span>}
          </div>
        </div>

        {errors.form && (
          <div className={styles.errorBanner} style={{ marginTop: 16 }}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: 2 }}><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
            <span>{errors.form}</span>
          </div>
        )}

        <div style={{ marginTop: 22 }}>
          <button type="submit" className={styles.submitBtn} disabled={loading || gLoading || transitioning}>
            {transitioning ? 'Entering…' : loading ? 'Signing in…' : 'Sign In'}
          </button>
        </div>
      </form>

      {/* OR divider */}
      <div className={styles.divider}>
        <span className={styles.dividerText}>OR</span>
      </div>

      {/* Google */}
      <button type="button" className={styles.googleBtn} onClick={handleGoogle} disabled={gLoading || loading || transitioning}>
        <GoogleIcon size={17} />
        {gLoading ? 'Redirecting…' : 'Continue with Google'}
      </button>

      {/* Switch */}
      <p className={styles.switchLink}>
        Don&apos;t have an account?{' '}
        <button className={styles.switchLinkBtn} onClick={() => router.push('/auth/signup')}>
          Sign up
        </button>
      </p>
    </SplitLayout>
  );
}
