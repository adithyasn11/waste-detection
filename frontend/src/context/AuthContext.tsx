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

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Check if the browser has any auth cookie at all (avoids a 401 round-trip).
 * NOTE: wv_access_token and wv_refresh_token are HttpOnly and NOT readable by JS.
 * We use wv_role (non-HttpOnly) as the presence indicator instead.
 * wv_csrf_token is also non-HttpOnly and can serve as a fallback.
 */
function hasAuthCookie(): boolean {
  if (typeof document === 'undefined') return false;
  return document.cookie.includes('wv_role=') || document.cookie.includes('wv_csrf_token=');
}

/** Build AuthUser from the /google/provision or /auth/me response data. */
function toAuthUser(d: Record<string, unknown>): AuthUser {
  return {
    id: d.id as string,
    email: d.email as string,
    role: (d.role as AuthUser['role']) || 'user',
    full_name: (d.full_name as string) || '',
    trust_tier: (d.trust_tier as string) || 'bronze',
    trust_points: (d.trust_points as number) || 0,
    profile_complete: !!d.profile_complete,
    reporter_verified: !!d.reporter_verified,
    verification_requested: !!d.verification_requested,
    avatar_url: d.avatar_url as string | undefined,
    bio: d.bio as string | undefined,
    location: d.location as string | undefined,
    organisation: d.organisation as string | undefined,
    phone: d.phone as string | undefined,
  };
}

// ── Provider ──────────────────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({ user: null, isLoading: true });
  const initRan = useRef(false);

  function safeSetState(newState: AuthState) {
    setState(newState);
  }

  // ── fetchMe: only called when we know a cookie exists ──────────────────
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
      return toAuthUser(await res.json());
    } catch (e) {
      if (e instanceof Error && e.message === 'suspended') throw e;
      return null;
    }
  }

  // ── attemptRefresh: cookie-based first, then Supabase JS fallback ──────
  async function attemptRefresh(): Promise<boolean> {
    // 1) Try backend cookie-based refresh.
    // wv_refresh_token is HttpOnly so JS can't read it — the browser will send it
    // automatically via credentials:'include', let the backend decide.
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

    // 2) Fallback: Supabase JS client session (Google OAuth stores tokens in localStorage)
    try {
      // refreshSession() forces Supabase to use the refresh token from localStorage,
      // giving us a fresh access_token even if the old one expired.
      const { data: refreshData, error: refreshError } = await supabase.auth.refreshSession();
      const session = refreshData?.session;
      if (refreshError || !session) {
        // No valid Supabase session at all — user is truly logged out
        return false;
      }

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
      safeSetState({ user: toAuthUser(d.user), isLoading: false });
      return true;
    } catch {
      return false;
    }
  }

  // ── Init on mount ──────────────────────────────────────────────────────
  useEffect(() => {
    if (initRan.current) return;
    initRan.current = true;

    let cancelled = false;

    async function initAuth() {
      try {
        // Fast path: if no auth cookie at all, skip the /auth/me call entirely.
        // This eliminates the 401 console errors for unauthenticated visitors.
        if (!hasAuthCookie()) {
          // But check Supabase JS localStorage — Google OAuth sessions survive page reloads
          const { data } = await supabase.auth.getSession();
          if (!data.session) {
            if (!cancelled) safeSetState({ user: null, isLoading: false });
            return;
          }
          // Has a Supabase session but no cookies — re-provision
          if (!cancelled) {
            const refreshed = await attemptRefresh();
            if (!cancelled && !refreshed) {
              safeSetState({ user: null, isLoading: false });
            }
          }
          return;
        }

        // Has auth cookie — try fetching user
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
        // Account suspended
        if (e instanceof Error && e.message === 'suspended') {
          try {
            await fetch(`${API_URL}/auth/logout`, {
              method: 'POST',
              headers: { 'X-CSRF-Token': getCsrfToken() || '' },
              credentials: 'include',
            });
          } catch { /* best effort */ }
          await supabase.auth.signOut();
        }
        safeSetState({ user: null, isLoading: false });
      }
    }

    initAuth();

    return () => {
      cancelled = true;
      // Note: We intentionally do NOT reset initRan.current here.
      // Resetting it would cause double-initialization on strict mode remounts,
      // which could lead to race conditions with the async auth flow.
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Auth actions ───────────────────────────────────────────────────────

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
    const user = toAuthUser(data.user);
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
    if (data.user) {
      const user = toAuthUser(data.user);
      safeSetState({ user, isLoading: false });
    }
  }

  async function logout() {
    safeSetState({ user: null, isLoading: false });

    // Clear Supabase JS session (localStorage) so stale tokens don't linger
    try { await supabase.auth.signOut(); } catch { /* best effort */ }

    // Clear HttpOnly cookies via backend
    try {
      await fetch(`${API_URL}/auth/logout`, {
        method: 'POST',
        headers: { 'X-CSRF-Token': getCsrfToken() || '' },
        credentials: 'include',
      });
    } catch { /* best effort */ }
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
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
        scopes: 'email profile',
        queryParams: {
          prompt: 'select_account',
          access_type: 'offline',
        },
      },
    });
    if (error) throw new Error(error.message);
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
