import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';

export function RequireAuth() {
  const { isAuthenticated, loading, exitTo } = useAuth();
  const loc = useLocation();
  if (loading) return null;
  // Signed out on purpose: go where the sign-out asked, not to the login page
  if (!isAuthenticated && exitTo) return <Navigate to={exitTo} replace />;
  // Keep the query string so invite links (/join?code=…) survive logging in.
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: loc.pathname + loc.search }} />;
  return <Outlet />;
}

export function RequireAdmin() {
  const { role, loading, isAuthenticated, exitTo } = useAuth();
  const loc = useLocation();
  if (loading) return null;
  if (!isAuthenticated && exitTo) return <Navigate to={exitTo} replace />;
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  if (role !== 'admin') return <Navigate to="/" replace />;
  return <Outlet />;
}

