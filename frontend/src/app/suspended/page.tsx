'use client';

import { useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import styles from '../auth/auth.module.css';

export default function SuspendedPage() {
  const { logout, user } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    setLoggingOut(true);
    // Clear suspended gate so they can log in again after being unsuspended
    document.cookie = 'wv_suspended=; path=/; max-age=0; samesite=lax';
    await logout();
    window.location.replace('/auth/login');
  };

  return (
    <div className={styles.authPage}>
      <div className={styles.authGlow} />
      <div className={styles.authCard}>
        <div style={{ textAlign: 'center', padding: '8px 0' }}>
          <div style={{
            width: 56, height: 56, borderRadius: '50%',
            background: 'rgba(239,68,68,0.12)', border: '2px solid rgba(239,68,68,0.35)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            margin: '0 auto 20px',
          }}>
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2.2">
              <circle cx="12" cy="12" r="10" />
              <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
            </svg>
          </div>

          <h2 className={styles.cardTitle} style={{ marginBottom: 10, color: '#ef4444' }}>
            Account Suspended
          </h2>

          {user?.full_name && (
            <p style={{ color: 'var(--col-text-muted)', fontSize: '0.85rem', marginBottom: 4 }}>
              {user.full_name} &middot; {user.email}
            </p>
          )}

          <p style={{ color: 'var(--col-text-muted)', fontSize: '0.88rem', lineHeight: 1.65, margin: '12px auto 28px', maxWidth: 340 }}>
            Your account has been suspended by an administrator and you cannot access the platform.
            <br /><br />
            If you believe this is a mistake, please contact support.
          </p>

          <button
            onClick={handleLogout}
            disabled={loggingOut}
            className={styles.submitBtn}
            style={{ width: 'auto', paddingLeft: 32, paddingRight: 32, opacity: loggingOut ? 0.6 : 1 }}
          >
            {loggingOut ? 'Signing out…' : 'Sign Out'}
          </button>
        </div>
      </div>
    </div>
  );
}
