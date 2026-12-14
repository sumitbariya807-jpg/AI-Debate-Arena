import { apiFetch } from './client';

// Returns { users, total, page, limit, pages }
export async function fetchAdminUsers({ q = '', role = 'all', page = 1, limit = 20 } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit), role });
  if (q.trim()) params.set('q', q.trim());
  return apiFetch(`/api/admin/users?${params}`, { method: 'GET' });
}

export async function setUserRole(id, role) {
  const res = await apiFetch(`/api/admin/users/${id}/role`, { method: 'PATCH', body: { role } });
  return res.user;
}

export async function fetchAdminTopics() {
  const res = await apiFetch('/api/admin/topics', { method: 'GET' });
  return res.topics;
}

export async function fetchAdminStats() {
  const res = await apiFetch('/api/admin/stats', { method: 'GET' });
  return res;
}

// Full picture of one user + account control
export const fetchUserOverview = (id) => apiFetch(`/api/admin/users/${id}/overview`);
export const blockUserAdmin = (id, reason) => apiFetch(`/api/admin/users/${id}/block`, { method: 'POST', body: { reason } });
export const deleteUserAdmin = (id) => apiFetch(`/api/admin/users/${id}`, { method: 'DELETE' });
