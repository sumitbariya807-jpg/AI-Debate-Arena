import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { login as apiLogin, register as apiRegister } from '../api/auth';
import { fetchProfile } from '../api/profile';
import { apiFetch } from '../api/client';
import { clearToken } from './token';

const AuthContext = createContext(null);

// The session is an httpOnly cookie, so the app learns whether it's signed
// in by asking the backend for the profile.
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  // Where protected pages send you after an intentional sign-out / deletion
  // (instead of the login page, which is for expired sessions)
  const [exitTo, setExitTo] = useState(null);

  useEffect(() => {
    let mounted = true;
    fetchProfile()
      .then((u) => mounted && setUser(u || null))
      .catch(() => mounted && setUser(null))
      .finally(() => mounted && setLoading(false));
    return () => {
      mounted = false;
    };
  }, []);

  async function login({ emailOrUsername, password }) {
    await apiLogin({ emailOrUsername, password });
    setExitTo(null);
    setUser(await fetchProfile());
  }

  async function register({ fullName, username, email, password, acceptTerms }) {
    await apiRegister({ fullName, username, email, password, acceptTerms });
    setExitTo(null);
    setUser(await fetchProfile());
  }

  const refreshUser = useCallback(async () => {
    try {
      setUser(await fetchProfile());
    } catch {
      // keep the current user on transient errors
    }
  }, []);

  // Clear the cookie on the server first: if the UI moved on while that
  // request was still in flight, its reply could land after a new login and
  // wipe the new session.
  async function logout(to = '/') {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    clearToken();
    setExitTo(to);
    setUser(null);
  }

  async function logoutEverywhere() {
    await apiFetch('/api/auth/logout-all', { method: 'POST' });
    setExitTo('/login');
    setUser(null);
  }

  /** After the account is deleted on the server. */
  function signedOut(to = '/') {
    setExitTo(to);
    setUser(null);
  }

  /** After password reset/change the backend sets a fresh cookie; reload the user. */
  async function adoptSession() {
    setUser(await fetchProfile());
  }

  const value = useMemo(() => ({
    user,
    role: user?.role || null,
    loading,
    login,
    register,
    logout,
    logoutEverywhere,
    adoptSession,
    refreshUser,
    signedOut,
    exitTo,
    setUser,
    isAuthenticated: Boolean(user),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [user, loading, exitTo, refreshUser]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
