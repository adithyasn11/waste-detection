'use client';

import { useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import styles from '../auth/auth.module.css';

export default function VerificationRevokedPage() {
  const { logout, user } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    setLoggingOut(true);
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
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
              <line x1="12" y1="9" x2="12" y2="13"/>
              <line x1="12" y1="17" x2="12.01" y2="17"/>
            </svg>
          </div>

          <h2 className={styles.cardTitle} style={{ marginBottom: 10, color: '#ef4444' }}>
            Verification Revoked
          </h2>

          {user?.full_name && (
            <p style={{ color: 'var(--col-text-muted)', fontSize: '0.85rem', marginBottom: 4 }}>
              {user.full_name} &middot; {user.email}
            </p>
          )}

          <p style={{ color: 'var(--col-text-muted)', fontSize: '0.88rem', lineHeight: 1.65, margin: '12px auto 28px', maxWidth: 340 }}>
            Your reporter verification has been revoked by an administrator. You no longer have access to reporter features.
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
