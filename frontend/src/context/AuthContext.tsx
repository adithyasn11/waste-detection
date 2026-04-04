'use client';

import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { getCsrfToken } from '@/lib/auth-utils';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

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
}

// ── Context ───────────────────────────────────────────────────────────────────

const AuthContext = createContext<AuthContextValue | null>(null);

// ── Provider ──────────────────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({ user: null, isLoading: true });
  
  // Refs for cleanup and preventing state updates after unmount
  const mountedRef = useRef(true);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Safe setState that checks if component is still mounted
  const safeSetState = useCallback((newState: AuthState) => {
    if (mountedRef.current) {
      setState(newState);
    }
  }, []);

  // Abort any pending requests
  const abortPendingRequests = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  // Create new abort controller for requests
  const createAbortController = useCallback(() => {
    abortPendingRequests();
    abortControllerRef.current = new AbortController();
    return abortControllerRef.current;
  }, [abortPendingRequests]);

  // Fetch current user info using HttpOnly cookies (automatically included)
  async function fetchMe(signal?: AbortSignal): Promise<AuthUser | null> {
    const res = await fetch(`${API_URL}/auth/me`, {
      credentials: 'include',
      signal,
    });
    if (!res.ok) {
      // If suspended, force logout to clear cookies
      if (res.status === 403) {
        try {
          await fetch(`${API_URL}/auth/logout`, {
            method: 'POST',
            headers: { 'X-CSRF-Token': getCsrfToken() || '' },
            credentials: 'include',
          });
        } catch { /* best effort */ }
      }
      safeSetState({ user: null, isLoading: false });
      return null;
    }
    const user: AuthUser = await res.json();
    safeSetState({ user, isLoading: false });
    return user;
  }

  // Attempt to refresh session using HttpOnly refresh_token cookie
  async function attemptRefresh(signal?: AbortSignal): Promise<boolean> {
    try {
      const res = await fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        headers: {
          'X-CSRF-Token': getCsrfToken() || '',
        },
        credentials: 'include',
        signal,
      });
      if (!res.ok) {
        safeSetState({ user: null, isLoading: false });
        return false;
      }
      // Cookies are automatically updated by the browser
      // Re-fetch user info to update state
      const user = await fetchMe(signal);
      return user !== null;
    } catch (err) {
      if ((err as Error).name === 'AbortError') return false;
      safeSetState({ user: null, isLoading: false });
      return false;
    }
  }

  // On mount: check if user is logged in by calling /auth/me
  useEffect(() => {
    mountedRef.current = true;
    const controller = createAbortController();

    const initAuth = async () => {
      try {
        // Try to fetch user info — cookies are automatically included
        const user = await fetchMe(controller.signal);
        if (!user) {
          // No valid session — try silent refresh
          const refreshed = await attemptRefresh(controller.signal);
          if (!refreshed) {
            safeSetState({ user: null, isLoading: false });
          }
        }
      } catch {
        safeSetState({ user: null, isLoading: false });
      }
    };

    initAuth();

    // Cleanup on unmount
    return () => {
      mountedRef.current = false;
      abortPendingRequests();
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
      const err = await res.json();
      throw new Error(err.detail || 'Profile completion failed');
    }
    // Re-fetch the user so state has the updated role + profile_complete=true
    await fetchMe();
  }

  // For backward compatibility, expose a null token (HttpOnly cookies handle auth)
  const contextValue: AuthContextValue = {
    ...state,
    login,
    signup,
    logout,
    forgotPassword,
    loginWithGoogle,
    refreshSession,
    completeProfile,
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
