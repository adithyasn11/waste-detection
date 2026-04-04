'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';

export default function PendingVerificationPage() {
  const { user, isLoading, logout, refreshSession } = useAuth();
  const router = useRouter();

  // If user is verified or not a reporter, redirect away
  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      router.replace('/auth/login');
      return;
    }
    // If admin verified the reporter, redirect to submit
    if (user.role === 'reporter' && user.reporter_verified && user.profile_complete) {
      router.replace('/submit');
      return;
    }
    // Non-reporters shouldn't be here
    if (user.role !== 'reporter') {
      router.replace('/map');
    }
  }, [user, isLoading, router]);

  async function handleCheckStatus() {
    await refreshSession();
  }

  async function handleLogout() {
    await logout();
    router.replace('/auth/login');
  }

  if (isLoading || !user) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh', background: 'var(--col-bg)' }}>
        <p style={{ color: 'var(--col-text-muted)' }}>Loading...</p>
      </div>
    );
  }

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '40px 16px',
      background: 'var(--col-bg)',
      backgroundImage: 'radial-gradient(rgba(255,255,255,0.03) 1px, transparent 1px)',
      backgroundSize: '32px 32px',
    }}>
      <div style={{
        width: '100%',
        maxWidth: '500px',
        background: 'var(--col-surface)',
        border: '1px solid var(--col-border-mid)',
        borderTop: '2px solid #f59e0b',
        borderRadius: 'var(--r-sm)',
        padding: '48px 36px',
        textAlign: 'center',
        animation: 'authFadeUp 0.35s ease both',
      }}>
        {/* Clock icon */}
        <div style={{
          fontSize: '3rem',
          marginBottom: '16px',
          lineHeight: 1,
        }}>
          <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ margin: '0 auto' }}>
            <circle cx="12" cy="12" r="10" />
            <polyline points="12 6 12 12 16 14" />
          </svg>
        </div>

        <h1 style={{
          fontSize: '1.5rem',
          fontWeight: 700,
          color: 'var(--col-text)',
          marginBottom: '12px',
        }}>
          Verification Pending
        </h1>

        <p style={{
          color: 'var(--col-text-muted)',
          fontSize: '0.95rem',
          lineHeight: 1.7,
          marginBottom: '8px',
        }}>
          Your reporter account has been submitted for admin verification.
          You will be able to access the platform once an administrator approves your account.
        </p>

        <p style={{
          color: 'var(--col-text-muted)',
          fontSize: '0.85rem',
          marginBottom: '32px',
        }}>
          Signed in as <strong style={{ color: 'var(--col-text)' }}>{user.email}</strong>
        </p>

        <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
          <button
            onClick={handleCheckStatus}
            style={{
              padding: '10px 24px',
              borderRadius: 'var(--r-sm)',
              border: '1px solid var(--col-primary)',
              background: 'var(--col-primary)',
              color: '#fff',
              fontWeight: 600,
              fontSize: '0.9rem',
              cursor: 'pointer',
            }}
          >
            Check Status
          </button>
          <button
            onClick={handleLogout}
            style={{
              padding: '10px 24px',
              borderRadius: 'var(--r-sm)',
              border: '1px solid var(--col-border-mid)',
              background: 'transparent',
              color: 'var(--col-text-muted)',
              fontWeight: 600,
              fontSize: '0.9rem',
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
