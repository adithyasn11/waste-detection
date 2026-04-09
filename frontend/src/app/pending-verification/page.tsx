'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';

export default function PendingVerificationPage() {
  const { user, isLoading, setUser } = useAuth();
  const [checking, setChecking] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    if (isLoading) return;
    if (!user) { window.location.replace('/auth/login'); return; }
    // Verified reporter → send to portal
    if (user.role === 'reporter' && user.reporter_verified) {
      window.location.replace('/reporter');
      return;
    }
    // Non-reporter shouldn't be here
    if (user.role !== 'reporter') {
      window.location.replace(user.role === 'admin' ? '/admin' : '/map');
    }
  }, [isLoading, user]);

  async function handleCheckStatus() {
    setChecking(true);
    setStatusMsg('');
    try {
      const res = await fetch('/api/auth/me', { credentials: 'include' });
      if (!res.ok) { setStatusMsg('Session expired. Please sign in again.'); return; }
      const data = await res.json();
      if (data.reporter_verified) {
        setUser({ ...data, profile_complete: true });
        window.location.replace('/reporter');
      } else {
        setStatusMsg('Still pending — an administrator must approve your account.');
      }
    } catch {
      setStatusMsg('Could not reach server. Try again shortly.');
    } finally {
      setChecking(false);
    }
  }

  if (isLoading || !user) {
    return (
      <div style={{ display:'flex', alignItems:'center', justifyContent:'center', minHeight:'100vh', background:'var(--col-bg)' }}>
        <style>{`@keyframes wvSpin { to { transform: rotate(360deg) } }`}</style>
        <div style={{ width:20, height:20, border:'2px solid rgba(255,255,255,0.08)', borderTopColor:'#1a56db', borderRadius:'50%', animation:'wvSpin 0.7s linear infinite' }} />
      </div>
    );
  }

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'var(--col-bg)',
      padding: '40px 16px',
    }}>
      <div style={{
        width: '100%',
        maxWidth: '480px',
        background: 'var(--col-surface)',
        border: '1px solid var(--col-border)',
        borderTop: '2px solid #f59e0b',
        borderRadius: '8px',
        padding: '36px 32px',
      }}>
        {/* Icon */}
        <div style={{
          width: 48, height: 48,
          borderRadius: '10px',
          background: 'rgba(217,119,6,0.1)',
          border: '1px solid rgba(217,119,6,0.2)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          marginBottom: 20, color: '#f59e0b',
        }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <polyline points="12 6 12 12 16 14" />
          </svg>
        </div>

        <h1 style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--col-text)', letterSpacing: '-0.02em', marginBottom: 8 }}>
          Verification Pending
        </h1>
        <p style={{ fontSize: '0.85rem', color: 'var(--col-text-muted)', lineHeight: 1.65, marginBottom: 6 }}>
          Your reporter account has been submitted for admin review. You&apos;ll gain full access once an administrator approves your account.
        </p>
        {user?.email && (
          <p style={{ fontSize: '0.78rem', color: 'var(--col-text-dim)', marginBottom: 28 }}>
            Signed in as <strong style={{ color: 'var(--col-text-muted)', fontWeight: 600 }}>{user.email}</strong>
          </p>
        )}

        {/* What you'll unlock */}
        <div style={{
          background: 'rgba(255,255,255,0.02)',
          border: '1px solid var(--col-border)',
          borderRadius: 6,
          padding: '14px 16px',
          marginBottom: 24,
        }}>
          <p style={{ fontSize: '0.63rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--col-text-dim)', marginBottom: 10 }}>
            Once approved, you unlock
          </p>
          {[
            'Submit field reports with AI detection',
            'Video scan for waste patterns',
            'Hotspot analysis & watch zones',
            'Live map, cleanup jobs & campaigns',
            'Personal impact tracking',
          ].map((item) => (
            <div key={item} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0' }}>
              <span style={{ width: 4, height: 4, borderRadius: '50%', background: 'rgba(26,86,219,0.5)', flexShrink: 0 }} />
              <span style={{ fontSize: '0.8rem', color: 'var(--col-text-muted)' }}>{item}</span>
            </div>
          ))}
        </div>

        {statusMsg && (
          <div style={{
            fontSize: '0.82rem', color: '#f59e0b', marginBottom: 16,
            padding: '10px 14px',
            background: 'rgba(217,119,6,0.08)',
            border: '1px solid rgba(217,119,6,0.18)',
            borderRadius: 6,
          }}>
            {statusMsg}
          </div>
        )}

        <div style={{ display: 'flex', gap: 10 }}>
          <button
            onClick={handleCheckStatus}
            disabled={checking}
            style={{
              padding: '9px 20px', borderRadius: 6, border: 'none',
              background: '#1a56db', color: '#fff',
              fontSize: '0.82rem', fontWeight: 600, fontFamily: 'inherit',
              cursor: checking ? 'wait' : 'pointer',
              opacity: checking ? 0.6 : 1,
            }}
          >
            {checking ? 'Checking…' : 'Check Status'}
          </button>
          <button
            onClick={() => window.location.replace('/auth/login')}
            style={{
              padding: '9px 18px', borderRadius: 6,
              border: '1px solid var(--col-border)',
              background: 'transparent', color: 'var(--col-text-muted)',
              fontSize: '0.82rem', fontWeight: 500, fontFamily: 'inherit',
              cursor: 'pointer',
            }}
          >
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}
