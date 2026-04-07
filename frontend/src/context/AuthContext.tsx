'use client';

import React, { createContext, useContext, useEffect, useState, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { getCsrfToken } from '@/lib/auth-utils';

const API_URL = '/api';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface AuthUser {
  id: string;
  email: string;
  role: 'user' | 'reporter' | 'admin';
  full_name: string;
  trust_tier: string;
  trust_points: number;
  profile_complete: boolean;
  reporter_verified: boolean;
  verification_requested: boolean;
  avatar_url?: string;
  bio?: string;
  location?: string;
  organisation?: string;
  phone?: string;
}

export interface CompleteProfilePayload {
  role: 'user' | 'reporter';
  full_name?: string;
  bio?: string;
  location?: string;
  avatar_url?: string;
  organisation?: string;
  phone?: string;
}

interface AuthState {
  user: AuthUser | null;
  isLoading: boolean;
}

interface AuthContextValue extends AuthState {
  login: (email: string, password: string) => Promise<AuthUser>;
  signup: (email: string, password: string, role: string) => Promise<void>;
  logout: () => Promise<void>;
  forgotPassword: (email: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  refreshSession: () => Promise<boolean>;
  completeProfile: (payload: CompleteProfilePayload) => Promise<void>;
  setUser: (user: AuthUser) => void;
}

// ── Context ───────────────────────────────────────────────────────────────────

const AuthContext = createContext<AuthContextValue | null>(null);

// ── Provider ──────────────────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({ user: null, isLoading: true });
  const initRan = useRef(false);

  // Simple setState wrapper — always safe because React ignores updates on unmounted components
  function safeSetState(newState: AuthState) {
    setState(newState);
  }

  // Fetch current user info using HttpOnly cookies (automatically included)
  // Returns the user on success, null on 401/network error, or throws 'suspended' on 403
  async function fetchMe(): Promise<AuthUser | null> {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(`${API_URL}/auth/me`, {
        credentials: 'include',
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!res.ok) {
        if (res.status === 403) throw new Error('suspended');
        return null;
      }
      return await res.json();
    } catch (e) {
      if (e instanceof Error && e.message === 'suspended') throw e;
      return null;
    }
  }

  // Attempt to refresh session using HttpOnly refresh_token cookie
  async function attemptRefresh(): Promise<boolean> {
    // First try backend cookie-based refresh
    try {
      const res = await fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'X-CSRF-Token': getCsrfToken() || '' },
        credentials: 'include',
      });
      if (res.ok) {
        const user = await fetchMe();
        if (user) {
          safeSetState({ user, isLoading: false });
          return true;
        }
      }
    } catch { /* fall through */ }

    // Fallback: use Supabase JS client session (covers Google OAuth where
    // the refresh token cookie may be missing after a page reload)
    try {
      const { data, error } = await supabase.auth.getSession();
      if (error || !data.session) return false;

      const session = data.session;
      // Re-provision HttpOnly cookies via backend
      const provisionRes = await fetch(`${API_URL}/auth/google/provision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          access_token: session.access_token,
          refresh_token: session.refresh_token,
          user_id: session.user.id,
          email: session.user.email || '',
          full_name: (session.user.user_metadata?.full_name as string) ||
                     (session.user.user_metadata?.name as string) || '',
        }),
      });
      if (!provisionRes.ok) return false;

      const d = await provisionRes.json();
      safeSetState({
        user: {
          id: d.user.id,
          email: d.user.email,
          role: d.user.role || 'user',
          full_name: d.user.full_name || '',
          trust_tier: d.user.trust_tier || 'bronze',
          trust_points: d.user.trust_points || 0,
          profile_complete: d.user.profile_complete || false,
          reporter_verified: d.user.reporter_verified || false,
          verification_requested: d.user.verification_requested || false,
        },
        isLoading: false,
      });
      return true;
    } catch {
      return false;
    }
  }

  // On mount: check if user is logged in
  useEffect(() => {
    if (initRan.current) return;
    initRan.current = true;

    let cancelled = false;

    async function initAuth() {
      try {
        const user = await fetchMe();
        if (cancelled) return;
        if (user) {
          safeSetState({ user, isLoading: false });
          return;
        }
        // Token expired (401) — try refresh
        const refreshed = await attemptRefresh();
        if (cancelled) return;
        if (!refreshed) {
          safeSetState({ user: null, isLoading: false });
        }
      } catch (e) {
        if (cancelled) return;
        // Account suspended — clear session, don't try refresh
        if (e instanceof Error && e.message === 'suspended') {
          try {
            await fetch(`${API_URL}/auth/logout`, {
              method: 'POST',
              headers: { 'X-CSRF-Token': getCsrfToken() || '' },
              credentials: 'include',
            });
          } catch { /* best effort */ }
        }
        safeSetState({ user: null, isLoading: false });
      }
    }

    initAuth();

    return () => {
      cancelled = true;
      // Reset so StrictMode's remount re-runs initAuth
      initRan.current = false;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function login(email: string, password: string): Promise<AuthUser> {
    const res = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || 'Login failed');
    }
    const data = await res.json();
    // Backend sets HttpOnly cookies; we just get user info from response
    const user: AuthUser = data.user;
    safeSetState({ user, isLoading: false });
    return user;
  }

  async function signup(email: string, password: string, role: string) {
    const res = await fetch(`${API_URL}/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email, password, role }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || 'Signup failed');
    }
    const data = await res.json();
    // If Supabase email confirmation is OFF, cookies are set and user is returned
    if (data.user) {
      const user: AuthUser = data.user;
      safeSetState({ user, isLoading: false });
    }
    // If email confirmation is ON, session will be null — user needs to confirm email
  }

  async function logout() {
    // Clear local state immediately
    safeSetState({ user: null, isLoading: false });
    
    // Backend clears HttpOnly cookies
    try {
      const res = await fetch(`${API_URL}/auth/logout`, {
        method: 'POST',
        headers: {
          'X-CSRF-Token': getCsrfToken() || '',
        },
        credentials: 'include',
      });
      if (!res.ok) {
        console.warn('Backend logout failed, but local session cleared');
      }
    } catch {
      console.warn('Backend logout failed, but local session cleared');
    }
  }

  async function forgotPassword(email: string) {
    const res = await fetch(`${API_URL}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || 'Password reset failed');
    }
  }

  async function loginWithGoogle() {
    // Use Supabase JS client directly so the PKCE code_verifier is stored
    // in the browser's localStorage — the backend cannot do this for us.
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
        scopes: 'email profile',
      },
    });
    if (error) throw new Error(error.message);
    // signInWithOAuth redirects the browser — execution stops here on success
  }

  async function refreshSession(): Promise<boolean> {
    return attemptRefresh();
  }

  async function completeProfile(payload: CompleteProfilePayload): Promise<void> {
    if (!state.user) throw new Error('Not authenticated');

    const res = await fetch(`${API_URL}/auth/complete-profile`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': getCsrfToken() || '',
      },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const text = await res.text();
      let detail = 'Profile completion failed';
      try { detail = JSON.parse(text).detail || detail; } catch {}
      throw new Error(detail);
    }
    const isReporter = payload.role === 'reporter';
    const updatedUser: AuthUser = {
      ...state.user!,
      role: payload.role,
      full_name: payload.full_name || state.user!.full_name,
      bio: payload.bio,
      location: payload.location,
      organisation: payload.organisation,
      phone: payload.phone,
      profile_complete: !isReporter,
      verification_requested: isReporter,
      reporter_verified: false,
    };
    safeSetState({ user: updatedUser, isLoading: false });
  }

  function setUser(user: AuthUser) {
    safeSetState({ user, isLoading: false });
  }

  const contextValue: AuthContextValue = {
    ...state,
    login,
    signup,
    logout,
    forgotPassword,
    loginWithGoogle,
    refreshSession,
    completeProfile,
    setUser,
  };

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
}

// ── Hook ──────────────────────────────────────────────────────────────────────

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
