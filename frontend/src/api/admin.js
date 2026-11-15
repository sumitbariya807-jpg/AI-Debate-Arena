import { apiFetch } from './client';

export async function fetchAdminUsers() {
  const res = await apiFetch('/api/admin/users', { method: 'GET' });
  return res.users;
}

export async function fetchAdminTopics() {
  const res = await apiFetch('/api/admin/topics', { method: 'GET' });
  return res.topics;
}

export async function fetchAdminStats() {
  const res = await apiFetch('/api/admin/stats', { method: 'GET' });
  return res;
}

