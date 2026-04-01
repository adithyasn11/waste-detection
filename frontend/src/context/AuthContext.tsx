'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface AuthUser {
  id: string;
  email: string;
  role: 'user' | 'reporter' | 'admin';
  full_name: string;
  trust_tier: string;
  trust_points: number;
}

interface AuthState {
  user: AuthUser | null;
  token: string | null;
  isLoading: boolean;
}

interface AuthContextValue extends AuthState {
  login: (email: string, password: string) => Promise<AuthUser>;
  signup: (email: string, password: string, role: string, fullName?: string) => Promise<void>;
  logout: () => Promise<void>;
  forgotPassword: (email: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  refreshSession: () => Promise<boolean>;
}

// ── Context ───────────────────────────────────────────────────────────────────

const AuthContext = createContext<AuthContextValue | null>(null);

const TOKEN_KEY = 'wv_access_token';
const REFRESH_KEY = 'wv_refresh_token';

// ── Provider ──────────────────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({ user: null, token: null, isLoading: true });

  // On mount: restore session from localStorage, falling back to refresh token if needed
  useEffect(() => {
    const accessToken = typeof window !== 'undefined' ? localStorage.getItem(TOKEN_KEY) : null;
    const refreshToken = typeof window !== 'undefined' ? localStorage.getItem(REFRESH_KEY) : null;

    if (!accessToken && !refreshToken) {
      setState({ user: null, token: null, isLoading: false });
      return;
    }

    if (accessToken) {
      fetchMe(accessToken).catch(async () => {
        // Access token invalid — try silent refresh
        if (refreshToken) {
          const ok = await attemptRefresh(refreshToken);
          if (!ok) setState({ user: null, token: null, isLoading: false });
        } else {
          setState({ user: null, token: null, isLoading: false });
        }
      });
    } else if (refreshToken) {
      attemptRefresh(refreshToken).then((ok) => {
        if (!ok) setState({ user: null, token: null, isLoading: false });
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function fetchMe(token: string) {
    const res = await fetch(`${API_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      localStorage.removeItem(TOKEN_KEY);
      setState({ user: null, token: null, isLoading: false });
      throw new Error('Session invalid');
    }
    const user: AuthUser = await res.json();
    setState({ user, token, isLoading: false });
  }

  async function attemptRefresh(refreshToken: string): Promise<boolean> {
    try {
      const res = await fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
      if (!res.ok) {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(REFRESH_KEY);
        return false;
      }
      const data = await res.json();
      localStorage.setItem(TOKEN_KEY, data.access_token);
      localStorage.setItem(REFRESH_KEY, data.refresh_token);
      await fetchMe(data.access_token);
      return true;
    } catch {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(REFRESH_KEY);
      return false;
    }
  }

  async function login(email: string, password: string): Promise<AuthUser> {
    const res = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || 'Login failed');
    }
    const data = await res.json();
    const token: string = data.access_token;
    const user: AuthUser = data.user;
    localStorage.setItem(TOKEN_KEY, token);
    if (data.refresh_token) localStorage.setItem(REFRESH_KEY, data.refresh_token);
    setState({ user, token, isLoading: false });
    return user;
  }

  async function signup(email: string, password: string, role: string, fullName?: string) {
    const res = await fetch(`${API_URL}/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, role, full_name: fullName || '' }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || 'Signup failed');
    }
    const data = await res.json();
    // If Supabase email confirmation is OFF, a session is returned immediately
    if (data.access_token) {
      const token: string = data.access_token;
      const user: AuthUser = data.user;
      localStorage.setItem(TOKEN_KEY, token);
      if (data.refresh_token) localStorage.setItem(REFRESH_KEY, data.refresh_token);
      setState({ user, token, isLoading: false });
    }
    // If email confirmation is ON, session will be null — user needs to confirm email
  }

  async function logout() {
    const token = state.token;
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(REFRESH_KEY);
    setState({ user: null, token: null, isLoading: false });
    if (token) {
      await fetch(`${API_URL}/auth/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ access_token: token }),
      }).catch(() => {});
    }
  }

  async function forgotPassword(email: string) {
    const res = await fetch(`${API_URL}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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
    const refreshToken = typeof window !== 'undefined' ? localStorage.getItem(REFRESH_KEY) : null;
    if (!refreshToken) return false;
    return attemptRefresh(refreshToken);
  }

  return (
    <AuthContext.Provider value={{ ...state, login, signup, logout, forgotPassword, loginWithGoogle, refreshSession }}>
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
