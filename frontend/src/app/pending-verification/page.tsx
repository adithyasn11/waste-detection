'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';

export default function PendingVerificationPage() {
  const { user, isLoading, logout, setUser } = useAuth();
  const [showPending, setShowPending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    if (isLoading) return;

    if (!user) {
      window.location.replace('/auth/login');
      return;
    }

    // Pending reporter — show this page
    // Must check this BEFORE other redirects to avoid loops
    if (user.role === 'reporter' && !user.reporter_verified) {
      setShowPending(true);
      return;
    }

    // Verified reporter — send to dashboard
    if (user.role === 'reporter' && user.reporter_verified) {
      window.location.replace('/submit');
      return;
    }

    // Anyone else shouldn't be here
    if (!user.profile_complete) {
      window.location.replace('/complete-profile');
    } else {
      window.location.replace(user.role === 'admin' ? '/admin' : '/map');
    }
  }, [isLoading, user]);

  async function handleCheckStatus() {
    setChecking(true);
    setStatusMsg('');
    try {
      const res = await fetch('/api/auth/me', { credentials: 'include' });
      if (!res.ok) { setStatusMsg('Session expired. Please log in again.'); return; }
      const data = await res.json();
      if (data.reporter_verified) {
        // Update auth context so navbar reflects the change immediately
        setUser({ ...data, profile_complete: true });
        window.location.replace('/submit');
      } else {
        setStatusMsg('Still pending — an admin needs to approve your account.');
      }
    } catch { setStatusMsg('Could not reach server.'); }
    finally { setChecking(false); }
  }

  async function handleLogout() {
    await logout();
    window.location.replace('/auth/login');
  }

  if (!showPending) {
    return (
      <div style={{
        display: 'flex', justifyContent: 'center', alignItems: 'center',
        minHeight: 'calc(100vh - 64px)', background: 'transparent',
      }}>
        <style>{`@keyframes wvSpin { to { transform: rotate(360deg) } }`}</style>
        <div style={{ textAlign: 'center' }}>
          <div style={{
            width: '32px', height: '32px',
            border: '2px solid rgba(255,255,255,0.1)', borderTopColor: '#1a56db',
            borderRadius: '50%', animation: 'wvSpin 0.8s linear infinite',
            margin: '0 auto 16px',
          }} />
          <p style={{ color: '#8a8a8a', fontSize: '0.9rem' }}>Verifying session...</p>
        </div>
      </div>
    );
  }

  return (
    <div style={{
      minHeight: 'calc(100vh - 64px)', display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: '40px 16px',
      backgroundImage: 'radial-gradient(rgba(255,255,255,0.03) 1px, transparent 1px)',
      backgroundSize: '32px 32px',
    }}>
      <div style={{
        width: '100%', maxWidth: '520px', background: '#111111',
        border: '1px solid rgba(255,255,255,0.13)', borderTop: '2px solid #f59e0b',
        borderRadius: '2px', padding: '48px 36px', textAlign: 'center',
      }}>
        <div style={{ marginBottom: '16px' }}>
          <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ margin: '0 auto', display: 'block' }}>
            <circle cx="12" cy="12" r="10" />
            <polyline points="12 6 12 12 16 14" />
          </svg>
        </div>
        <h1 style={{ fontSize: '1.5rem', fontWeight: 700, color: '#f0f0f0', marginBottom: '12px' }}>
          Verification Pending
        </h1>
        <p style={{ color: '#8a8a8a', fontSize: '0.95rem', lineHeight: 1.7, marginBottom: '8px' }}>
          Your reporter account has been submitted for admin verification.
          You will be able to access the platform once an administrator approves your account.
        </p>
        {user?.email && (
          <p style={{ color: '#8a8a8a', fontSize: '0.85rem', marginBottom: '16px' }}>
            Signed in as <strong style={{ color: '#f0f0f0' }}>{user.email}</strong>
          </p>
        )}

        {/* What you'll get access to */}
        <div style={{
          marginTop: '20px', marginBottom: '20px', padding: '16px',
          background: 'rgba(255,255,255,0.03)', borderRadius: '4px',
          border: '1px solid rgba(255,255,255,0.07)', textAlign: 'left',
        }}>
          <p style={{ color: '#8a8a8a', fontSize: '0.78rem', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: '10px' }}>
            Once approved, you will have access to:
          </p>
          {[
            ['Submit Reports', 'Upload images and submit field reports'],
            ['AI Detection', 'Run YOLOv8 waste detection on images'],
            ['Video Scan', 'Analyze video footage for waste'],
            ['Hotspot Analysis', 'View waste hotspot data and trends'],
            ['Live Map', 'See all reports on the interactive map'],
          ].map(([title, desc]) => (
            <div key={title} style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', padding: '6px 0' }}>
              <span style={{ color: 'rgba(245,158,11,0.5)', fontSize: '0.8rem', marginTop: '2px', flexShrink: 0 }}>○</span>
              <div>
                <span style={{ color: '#d4d4d4', fontSize: '0.85rem', fontWeight: 600 }}>{title}</span>
                <span style={{ color: '#6b6b6b', fontSize: '0.8rem', marginLeft: '6px' }}>— {desc}</span>
              </div>
            </div>
          ))}
        </div>

        {statusMsg && (
          <p style={{ color: '#f59e0b', fontSize: '0.85rem', marginBottom: '16px' }}>{statusMsg}</p>
        )}
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap', marginTop: '24px' }}>
          <button onClick={handleCheckStatus} disabled={checking} style={{
            padding: '10px 24px', borderRadius: '2px', border: '1px solid #1a56db',
            background: '#1a56db', color: '#fff', fontWeight: 600, fontSize: '0.9rem',
            cursor: checking ? 'wait' : 'pointer', opacity: checking ? 0.7 : 1,
            fontFamily: 'inherit',
          }}>
            {checking ? 'Checking...' : 'Check Status'}
          </button>
          <button onClick={handleLogout} style={{
            padding: '10px 24px', borderRadius: '2px', border: '1px solid rgba(255,255,255,0.13)',
            background: 'transparent', color: '#8a8a8a', fontWeight: 600, fontSize: '0.9rem',
            cursor: 'pointer', fontFamily: 'inherit',
          }}>
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}
