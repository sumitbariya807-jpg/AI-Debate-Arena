import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { login as apiLogin, register as apiRegister } from '../api/auth';
import { fetchProfile } from '../api/profile';
import { clearToken, getToken, setToken } from './token';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setTokenState] = useState(() => getToken());
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        if (!token) return;
        const u = await fetchProfile();
        if (mounted) setUser(u);
      } catch {
        if (mounted) {
          clearToken();
          setTokenState(null);
          setUser(null);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  async function login({ emailOrUsername, password }) {
    const res = await apiLogin({ emailOrUsername, password });
    setToken(res.token);
    setTokenState(res.token);
    const u = await fetchProfile();
    setUser(u);
  }

  async function register({ fullName, username, email, password }) {
    const res = await apiRegister({ fullName, username, email, password });
    setToken(res.token);
    setTokenState(res.token);
    const u = await fetchProfile();
    setUser(u);
  }

  async function refreshUser() {
    try {
      setUser(await fetchProfile());
    } catch {
      // keep the current user on transient errors
    }
  }

  function logout() {
    clearToken();
    setTokenState(null);
    setUser(null);
  }

  const value = useMemo(() => ({
    token,
    user,
    role: user?.role || null,
    loading,
    login,
    register,
    logout,
    refreshUser,
    isAuthenticated: Boolean(token),
  }), [token, user, loading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

