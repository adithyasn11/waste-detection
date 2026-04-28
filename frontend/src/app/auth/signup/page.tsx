'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { GoogleIcon } from '@/components/GoogleIcon';
import { validatePasswordStrength, getPasswordStrength } from '@/lib/auth-utils';
import styles from '../auth.module.css';

/* ── Reuse the same SplitLayout from login ─────────────────────── */
function SplitLayout({ children, tagline }: { children: React.ReactNode; tagline: string }) {
  const principles = [
    { word: 'Detect',  note: 'AI-powered waste recognition', active: false },
    { word: 'Map',     note: 'Community pollution atlas',    active: true  },
    { word: 'Resolve', note: 'Coordinated field cleanup',   active: false },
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

/* ── Password strength bar ──────────────────────────────────────── */
function PwStrength({ password }: { password: string }) {
  const strength = useMemo(() => getPasswordStrength(password), [password]);
  if (!password) return null;
  return (
    <div style={{ marginTop: 8 }}>
      <div style={{ display: 'flex', gap: 3, marginBottom: 5 }}>
        {[1, 2, 3, 4].map(i => (
          <div key={i} style={{
            flex: 1, height: 2, borderRadius: 1,
            background: i <= strength.score ? strength.color : 'var(--col-border)',
            transition: 'background 0.25s',
          }} />
        ))}
      </div>
      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: strength.color, letterSpacing: '0.06em' }}>
        {strength.label}
      </span>
    </div>
  );
}

export default function SignupPage() {
  const { signup, loginWithGoogle } = useAuth();
  const router = useRouter();

  const [name,    setName]    = useState('');
  const [email,   setEmail]   = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPw,  setShowPw]  = useState(false);
  const [showCf,  setShowCf]  = useState(false);
  const [role,    setRole]    = useState<'user' | 'reporter'>('user');
  const [agreed,  setAgreed]  = useState(false);
  const [errors,  setErrors]  = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [gLoading, setGLoading] = useState(false);
  const [success, setSuccess] = useState('');

  const passwordValidation = useMemo(() => validatePasswordStrength(password), [password]);

  const confirmTouched  = confirm.length > 0;
  const passwordsMatch  = password === confirm;
  const showMatchOk     = confirmTouched && passwordsMatch && confirm.length >= 8;
  const showMatchErr    = confirmTouched && !passwordsMatch;

  const validate = () => {
    const e: Record<string, string> = {};
    if (!name.trim())                          e.name = 'Required';
    if (!email)                                e.email = 'Required';
    else if (!/\S+@\S+\.\S+/.test(email))     e.email = 'Invalid email';
    if (!passwordValidation.isValid)           e.password = passwordValidation.errors[0];
    if (password !== confirm)                  e.confirm = 'Passwords do not match';
    if (!agreed)                               e.agreed = 'Please accept the terms to continue';
    return e;
  };

  const handleSignup = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setSuccess('');
    const e = validate();
    if (Object.keys(e).length) { setErrors(e); return; }
    setLoading(true);
    setErrors({});
    try {
      await signup(email, password, 'user');
      router.replace('/complete-profile');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Signup failed';
      if (msg.includes('email') || msg.includes('verify')) {
        setSuccess('Account created! Check your email to confirm, then sign in.');
      } else {
        setErrors({ form: msg });
      }
    } finally {
      setLoading(false);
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

  const ci = { padding: '9px 12px', fontSize: '13px' } as React.CSSProperties;

  return (
    <SplitLayout tagline="Join the community mapping environmental waste.">
      <div className={styles.formHeading}>
        <div className={styles.formHeadingBar} />
        <h1 className={styles.formTitle}>Create account</h1>
        <p className={styles.formSub}>Free forever · No credit card required</p>
      </div>

      <form onSubmit={handleSignup} noValidate>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>

          {/* Row 1: Name + Email */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div className={styles.field}>
              <label className={styles.fieldLabel}>Full Name</label>
              <input type="text" className={`${styles.fieldInput} ${errors.name ? styles.fieldInputError : ''}`}
                placeholder="Jane Smith" value={name} autoComplete="name" style={ci}
                onChange={e => { setName(e.target.value); setErrors(p => ({ ...p, name: '' })); }} />
              {errors.name && <span className={styles.fieldError}>{errors.name}</span>}
            </div>
            <div className={styles.field}>
              <label className={styles.fieldLabel}>Email</label>
              <input type="email" className={`${styles.fieldInput} ${errors.email ? styles.fieldInputError : ''}`}
                placeholder="you@example.com" value={email} autoComplete="email" style={ci}
                onChange={e => { setEmail(e.target.value); setErrors(p => ({ ...p, email: '' })); }} />
              {errors.email && <span className={styles.fieldError}>{errors.email}</span>}
            </div>
          </div>

          {/* Row 2: Password + Confirm */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div className={styles.field}>
              <label className={styles.fieldLabel}>Password</label>
              <div className={styles.passwordWrap}>
                <input type={showPw ? 'text' : 'password'}
                  className={`${styles.fieldInput} ${styles.fieldInputWithToggle} ${errors.password ? styles.fieldInputError : ''}`}
                  placeholder="Min. 8 chars" value={password} autoComplete="new-password" style={ci}
                  onChange={e => { setPassword(e.target.value); setErrors(p => ({ ...p, password: '' })); }} />
                <button type="button" className={styles.eyeBtn} onClick={() => setShowPw(v => !v)} tabIndex={-1}>
                  {showPw
                    ? <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
                    : <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                  }
                </button>
              </div>
              {errors.password
                ? <span className={styles.fieldError}>{errors.password}</span>
                : <PwStrength password={password} />
              }
            </div>
            <div className={styles.field}>
              <div className={styles.fieldLabelRow}>
                <label className={styles.fieldLabel}>Confirm</label>
                {showMatchOk  && <span className={styles.matchOk}>✓ Match</span>}
                {showMatchErr && <span className={styles.matchErr}>✗ No match</span>}
              </div>
              <div className={styles.passwordWrap}>
                <input type={showCf ? 'text' : 'password'}
                  className={`${styles.fieldInput} ${styles.fieldInputWithToggle} ${errors.confirm || showMatchErr ? styles.fieldInputError : ''} ${showMatchOk ? styles.fieldInputOk : ''}`}
                  placeholder="Repeat password" value={confirm} autoComplete="new-password" style={ci}
                  onChange={e => { setConfirm(e.target.value); setErrors(p => ({ ...p, confirm: '' })); }} />
                <button type="button" className={styles.eyeBtn} onClick={() => setShowCf(v => !v)} tabIndex={-1}>
                  {showCf
                    ? <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
                    : <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                  }
                </button>
              </div>
              {errors.confirm && <span className={styles.fieldError}>{errors.confirm}</span>}
            </div>
          </div>

          {/* Account type */}
          <div>
            <div className={styles.roleLabel}>Account Type</div>
            <div className={styles.roleGrid}>
              {[
                { id: 'user'    as const, label: 'Regular User',     desc: 'Browse map, submit photos.' },
                { id: 'reporter' as const, label: 'Field Reporter',   desc: 'Pro reports & cleanup jobs.', note: 'Requires verification' },
              ].map(r => (
                <div key={r.id} className={`${styles.roleCard} ${role === r.id ? styles.selected : ''}`} onClick={() => setRole(r.id)}>
                  <div className={styles.roleCardHeader}>
                    <div className={styles.roleRadio}>
                      {role === r.id && <div className={styles.roleRadioDot} />}
                    </div>
                    <span className={styles.roleCardLabel}>{r.label}</span>
                  </div>
                  <p className={styles.roleCardDesc}>{r.desc}</p>
                  {r.note && <div className={styles.roleCardNote}>{r.note}</div>}
                </div>
              ))}
            </div>
          </div>

          {/* Terms */}
          <div>
            <label className={styles.checkLabel}>
              <div
                className={`${styles.checkBox} ${agreed ? styles.checkBoxChecked : ''} ${errors.agreed ? styles.checkBoxError : ''}`}
                onClick={() => { setAgreed(v => !v); setErrors(p => ({ ...p, agreed: '' })); }}
              >
                {agreed && (
                  <svg width="8" height="6" viewBox="0 0 8 6" fill="none">
                    <path d="M1 3l2 2 4-4" stroke="#0E0C10" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </div>
              <span className={styles.checkText}>
                I agree to the{' '}
                <span className={styles.checkTextLink}>Terms of Service</span>
                {' '}and{' '}
                <span className={styles.checkTextLink}>Privacy Policy</span>
              </span>
            </label>
            {errors.agreed && <div style={{ marginTop: 5, fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--col-danger)' }}>{errors.agreed}</div>}
          </div>
        </div>

        {errors.form && (
          <div className={styles.errorBanner} style={{ marginTop: 14 }}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: 2 }}><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
            <span>{errors.form}</span>
          </div>
        )}
        {success && (
          <div className={styles.successBanner} style={{ marginTop: 14 }}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: 2 }}><polyline points="20 6 9 17 4 12"/></svg>
            <span>{success}</span>
          </div>
        )}

        <div style={{ marginTop: 16 }}>
          <button type="submit" className={styles.submitBtn} disabled={loading || gLoading} style={{ fontSize: 13 }}>
            {loading ? 'Creating account…' : 'Create Account'}
          </button>
        </div>
      </form>

      <div className={styles.divider}>
        <span className={styles.dividerText}>OR</span>
      </div>

      <button type="button" className={styles.googleBtn} onClick={handleGoogle} disabled={gLoading || loading}>
        <GoogleIcon size={17} />
        {gLoading ? 'Redirecting…' : 'Sign up with Google'}
      </button>

      <p className={styles.switchLink}>
        Already have an account?{' '}
        <button className={styles.switchLinkBtn} onClick={() => router.push('/auth/login')}>Sign in</button>
      </p>
    </SplitLayout>
  );
}
