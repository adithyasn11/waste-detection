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
  is_suspended?: boolean;
  verification_revoked?: boolean;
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
  organisation?: string;
  phone?: string;
  id_number?: string;
  avatar_url?: string;
  id_image_url?: string;
  // Raw files — backend will upload to S3 if provided
  avatarFile?: File;
  idImageFile?: File;
}

interface AuthState {
  user: AuthUser | null;
  isLoading: boolean;
}

export interface UpdateProfilePayload {
  full_name?: string;
  bio?: string;
  location?: string;
  phone?: string;
  organisation?: string;
  avatar_url?: string;
  avatarFile?: File;
}

interface AuthContextValue extends AuthState {
  login: (email: string, password: string) => Promise<AuthUser>;
  signup: (email: string, password: string, role: string) => Promise<void>;
  logout: () => Promise<void>;
  forgotPassword: (email: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  refreshSession: () => Promise<boolean>;
  completeProfile: (payload: CompleteProfilePayload) => Promise<void>;
  updateProfile: (payload: UpdateProfilePayload) => Promise<void>;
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
    is_suspended: !!d.is_suspended,
    verification_revoked: !!d.verification_revoked,
    avatar_url: d.avatar_url as string | undefined,
    bio: d.bio as string | undefined,
    location: d.location as string | undefined,
    organisation: d.organisation as string | undefined,
    phone: d.phone as string | undefined,
  };
}

/** Mark browser as suspended and navigate to /suspended page. */
function goToSuspended() {
  document.cookie = 'wv_suspended=1; path=/; samesite=lax';
  if (window.location.pathname !== '/suspended') {
    window.location.replace('/suspended');
  }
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

  // ── attemptRefresh: Supabase JS first (Google OAuth), then cookie-based ─
  async function attemptRefresh(): Promise<boolean> {
    async function provision(session: { access_token: string; refresh_token: string; user: { id: string; email?: string; user_metadata?: Record<string, string> } }): Promise<boolean> {
      const res = await fetch(`${API_URL}/auth/google/provision`, {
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
      if (!res.ok) return false;
      const d = await res.json();
      const u = toAuthUser(d.user);
      if (u.is_suspended) { goToSuspended(); return false; }
      if (u.verification_revoked && window.location.pathname !== '/verification-revoked') {
        window.location.replace('/verification-revoked');
        return false;
      }
      safeSetState({ user: u, isLoading: false });
      return true;
    }

    // 1) Check if Supabase JS already has a live session (Google OAuth users).
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const existing = sessionData?.session;
      if (existing) {
        const ok = await provision(existing);
        if (ok) return true;
        // If provision failed (non-suspension reason), fall through to cookie refresh
      }
    } catch { /* fall through */ }

    // 2) Try backend cookie-based refresh (email/password users).
    try {
      const res = await fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'X-CSRF-Token': getCsrfToken() || '' },
        credentials: 'include',
      });
      if (res.ok) {
        const user = await fetchMe();
        if (user) {
          if (user.is_suspended) { goToSuspended(); return false; }
          safeSetState({ user, isLoading: false });
          return true;
        }
      }
    } catch { /* fall through */ }

    // 3) Force-refresh the Supabase JS session then re-provision.
    try {
      const { data: refreshData, error: refreshError } = await supabase.auth.refreshSession();
      const session = refreshData?.session;
      if (refreshError || !session) return false;
      return await provision(session);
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
        // Supabase may return OAuth hash tokens to "/" when callback URLs are
        // misconfigured. Forward to the callback route so the existing flow can
        // finalize session provisioning.
        if (typeof window !== 'undefined' && window.location.pathname !== '/auth/callback') {
          const hash = window.location.hash.replace(/^#/, '');
          const query = new URLSearchParams(window.location.search);
          const hashParams = new URLSearchParams(hash);
          const hasOAuthPayload =
            Boolean(hashParams.get('access_token')) ||
            Boolean(hashParams.get('error')) ||
            Boolean(query.get('code'));

          if (hasOAuthPayload) {
            window.location.replace(`/auth/callback${window.location.search}${window.location.hash}`);
            return;
          }
        }

        // Fast path: already known to be suspended — skip all API calls to
        // prevent a provision loop on every /suspended page reload.
        if (typeof document !== 'undefined' && document.cookie.includes('wv_suspended=1')) {
          if (!cancelled) {
            safeSetState({ user: null, isLoading: false });
            if (window.location.pathname !== '/suspended') {
              window.location.replace('/suspended');
            }
          }
          return;
        }

        // Fast path: if no auth cookie at all, skip the /auth/me call entirely.
        if (!hasAuthCookie()) {
          // Check Supabase JS localStorage — Google OAuth sessions survive page reloads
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
          if (user.is_suspended) { goToSuspended(); return; }
          if (user.verification_revoked && window.location.pathname !== '/verification-revoked') {
            window.location.replace('/verification-revoked');
            return;
          }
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
        if (e instanceof Error && e.message === 'suspended') {
          goToSuspended();
          safeSetState({ user: null, isLoading: false });
          return;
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
    if (user.is_suspended) {
      safeSetState({ user, isLoading: false });
      goToSuspended();
    } else {
      safeSetState({ user, isLoading: false });
    }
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

    // Clear the suspended gate cookie so the user can log in again after unsuspension
    document.cookie = 'wv_suspended=; path=/; max-age=0; samesite=lax';

    // Clear Supabase JS session (localStorage) so stale tokens don't linger
    try { await supabase.auth.signOut(); } catch { /* best effort */ }

    // Clear HttpOnly cookies via backend (also clears wv_suspended server-side)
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

    const csrf = getCsrfToken() || '';
    let avatarUrl = payload.avatar_url;
    let idImageUrl = payload.id_image_url;

    // ── Upload files to S3 via presigned URL ─────────────────────────────────
    // Step 1: ask our API route for a presigned PUT URL (tiny JSON request,
    //         no file bytes → no Vercel 4.5 MB body limit).
    // Step 2: PUT the file directly from the browser to S3.
    async function uploadFile(file: File, folder: string): Promise<string> {
      const res = await fetch(`/api/upload-asset?folder=${folder}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: file.name, contentType: file.type }),
      });
      if (!res.ok) {
        const contentType = res.headers.get('content-type') || '';
        let errMsg = `Upload failed (${res.status})`;
        if (contentType.includes('application/json')) {
          const err = await res.json().catch(() => ({}));
          errMsg = err.error || errMsg;
        }
        throw new Error(errMsg);
      }
      const { uploadUrl, publicUrl } = await res.json();
      const put = await fetch(uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type },
        body: file,
      });
      if (!put.ok) throw new Error(`S3 direct upload failed (${put.status})`);
      return publicUrl as string;
    }

    // Avatar upload is optional — don't block profile save if it fails
    if (payload.avatarFile) {
      try {
        avatarUrl = await uploadFile(payload.avatarFile, 'avatars');
      } catch (e) {
        console.warn('[completeProfile] Avatar upload failed (non-fatal):', e);
        // Continue without avatar — user can update it later from profile page
      }
    }

    // ID document is required for reporters — this IS blocking
    if (payload.idImageFile) {
      idImageUrl = await uploadFile(payload.idImageFile, 'id-documents');
    }

    // ── Send profile data as JSON to the backend ──────────────────────────────
    const res = await fetch(`${API_URL}/auth/complete-profile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
      credentials: 'include',
      body: JSON.stringify({
        role: payload.role,
        full_name: payload.full_name,
        bio: payload.bio,
        location: payload.location,
        organisation: payload.organisation,
        phone: payload.phone,
        id_number: payload.id_number,
        avatar_url: avatarUrl,
        id_image_url: idImageUrl,
      }),
    });
    if (!res.ok) {
      const contentType = res.headers.get('content-type') || '';
      let detail = 'Profile completion failed';
      if (contentType.includes('application/json')) {
        const body = await res.json().catch(() => ({}));
        detail = body.detail || detail;
      }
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
      avatar_url: avatarUrl || state.user?.avatar_url,
      profile_complete: !isReporter,
      verification_requested: isReporter,
      reporter_verified: false,
    };
    safeSetState({ user: updatedUser, isLoading: false });
  }

  async function updateProfile(payload: UpdateProfilePayload): Promise<void> {
    if (!state.user) throw new Error('Not authenticated');

    const csrf = getCsrfToken() || '';
    let avatarUrl = payload.avatar_url;

    async function uploadFile(file: File, folder: string): Promise<string> {
      const res = await fetch(`/api/upload-asset?folder=${folder}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: file.name, contentType: file.type }),
      });
      if (!res.ok) {
        const contentType = res.headers.get('content-type') || '';
        let errMsg = `Upload failed (${res.status})`;
        if (contentType.includes('application/json')) {
          const err = await res.json().catch(() => ({}));
          errMsg = err.error || errMsg;
        }
        throw new Error(errMsg);
      }
      const { uploadUrl, publicUrl } = await res.json();
      const put = await fetch(uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type },
        body: file,
      });
      if (!put.ok) throw new Error(`S3 direct upload failed (${put.status})`);
      return publicUrl as string;
    }

    if (payload.avatarFile) {
      avatarUrl = await uploadFile(payload.avatarFile, 'avatars');
    }

    const res = await fetch(`${API_URL}/auth/update-profile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
      credentials: 'include',
      body: JSON.stringify({
        full_name: payload.full_name,
        bio: payload.bio,
        location: payload.location,
        phone: payload.phone,
        organisation: payload.organisation,
        avatar_url: avatarUrl,
      }),
    });
    if (!res.ok) {
      const contentType = res.headers.get('content-type') || '';
      let detail = 'Profile update failed';
      if (contentType.includes('application/json')) {
        const body = await res.json().catch(() => ({}));
        detail = body.detail || detail;
      }
      throw new Error(detail);
    }

    const updatedUser: AuthUser = {
      ...state.user!,
      full_name: payload.full_name ?? state.user!.full_name,
      bio: payload.bio ?? state.user!.bio,
      location: payload.location ?? state.user!.location,
      phone: payload.phone ?? state.user!.phone,
      organisation: payload.organisation ?? state.user!.organisation,
      avatar_url: avatarUrl ?? state.user!.avatar_url,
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
    updateProfile,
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
