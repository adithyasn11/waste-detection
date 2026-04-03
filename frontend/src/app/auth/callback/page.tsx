'use client';

import { useEffect, useState, Suspense } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import styles from '../auth.module.css';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
const TOKEN_KEY = 'wv_access_token';
const REFRESH_KEY = 'wv_refresh_token';

function CallbackContent() {
  const router = useRouter();
  const [error, setError] = useState('');

  useEffect(() => {
    async function handleCallback() {
      try {
        // Check query params first (?code=... — PKCE flow)
        const queryParams = new URLSearchParams(window.location.search);
        // Check hash fragment too (#code=... or #access_token=... — implicit/hash flow)
        const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));

        const errorParam = queryParams.get('error') || hashParams.get('error');
        if (errorParam) {
          const desc = queryParams.get('error_description') || hashParams.get('error_description');
          setError(desc || errorParam);
          return;
        }

        const code = queryParams.get('code') || hashParams.get('code');
        const accessToken = hashParams.get('access_token');

        if (code) {
          // PKCE flow — exchange code for session
          const { data, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
          if (exchangeError || !data.session) {
            setError(exchangeError?.message || 'Authentication failed.');
            return;
          }
          await finalize(data.session.access_token, data.session.refresh_token, data.user);
          return;
        }

        if (accessToken) {
          // Implicit/hash flow — set session directly
          const refreshToken = hashParams.get('refresh_token') || '';
          const { data, error: sessionError } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (sessionError || !data.session) {
            setError(sessionError?.message || 'Authentication failed.');
            return;
          }
          await finalize(data.session.access_token, data.session.refresh_token ?? '', data.user);
          return;
        }

        // Nothing in URL — Supabase may have already handled it via onAuthStateChange
        const { data: { session }, error: sessionErr } = await supabase.auth.getSession();
        if (sessionErr || !session) {
          setError('No authentication data received. Please try again.');
          return;
        }
        const { data: { user } } = await supabase.auth.getUser();
        await finalize(session.access_token, session.refresh_token ?? '', user);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Authentication failed. Please try again.');
      }
    }

    async function finalize(
      accessToken: string,
      refreshToken: string,
      user: { id: string; email?: string; user_metadata?: Record<string, string> } | null
    ) {
      localStorage.setItem(TOKEN_KEY, accessToken);
      if (refreshToken) localStorage.setItem(REFRESH_KEY, refreshToken);

      let role = 'user';
      let profileComplete = false;

      if (user) {
        try {
          const res = await fetch(`${API_URL}/auth/google/provision`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              access_token: accessToken,
              user_id: user.id,
              email: user.email || '',
              full_name: user.user_metadata?.full_name || user.user_metadata?.name || '',
            }),
          });
          if (res.ok) {
            const d = await res.json();
            role = d.role || 'user';
            profileComplete = d.profile_complete || false;
          }
        } catch { /* provision failed — use default role */ }
      }

      // Set the session cookie so the proxy knows the user is logged in
      const maxAge = 60 * 60 * 24 * 7;
      const secure = location.protocol === 'https:' ? '; Secure' : '';
      document.cookie = `wv_session=1; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`;

      // New user (profile_complete=false) → go set up profile
      if (!profileComplete) {
        router.replace('/complete-profile');
        return;
      }

      // Existing user → redirect to appropriate dashboard
      if (role === 'admin') router.replace('/admin');
      else if (role === 'reporter') router.replace('/submit');
      else router.replace('/map');
    }

    handleCallback();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (error) {
    return (
      <div className={styles.authPage}>
        <div className={styles.authGlow} />
        <div className={styles.authCard}>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '2.5rem', marginBottom: '16px', fontWeight: 700, color: 'var(--col-danger)' }}>!</div>
            <h2 className={styles.cardTitle} style={{ marginBottom: '10px' }}>Sign-in failed</h2>
            <p style={{ color: 'var(--col-text-muted)', fontSize: '0.9rem', marginBottom: '24px', lineHeight: 1.6 }}>
              {error}
            </p>
            <a href="/auth/login" className={styles.ghostBtn}>← Back to Login</a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.authPage}>
      <div className={styles.authGlow} />
      <div className={styles.authCard}>
        <div style={{ textAlign: 'center', padding: '8px 0' }}>
          <div className={styles.spinner} />
          <h2 className={styles.cardTitle} style={{ marginBottom: '8px' }}>Completing sign-in…</h2>
          <p style={{ color: 'var(--col-text-muted)', fontSize: '0.875rem' }}>
            Please wait while we set up your account.
          </p>
        </div>
      </div>
    </div>
  );
}

export default function CallbackPage() {
  return (
    <Suspense fallback={
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh' }}>
        Loading…
      </div>
    }>
      <CallbackContent />
    </Suspense>
  );
}
