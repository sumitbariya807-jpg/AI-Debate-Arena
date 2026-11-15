import { apiFetch } from './client';

export async function fetchProfile() {
  const res = await apiFetch('/api/profile', { method: 'GET' });
  return res.user;
}

