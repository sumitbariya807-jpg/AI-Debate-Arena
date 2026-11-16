import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';

export function RequireAuth() {
  const { isAuthenticated, loading } = useAuth();
  const loc = useLocation();
  if (loading) return null;
  // Keep the query string so invite links (/join?code=…) survive logging in.
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: loc.pathname + loc.search }} />;
  return <Outlet />;
}

export function RequireAdmin() {
  const { role, loading, isAuthenticated } = useAuth();
  const loc = useLocation();
  if (loading) return null;
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  if (role !== 'admin') return <Navigate to="/" replace />;
  return <Outlet />;
}

