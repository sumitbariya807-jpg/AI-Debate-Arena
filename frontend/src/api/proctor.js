import { apiFetch } from './client';

export const fetchProctorStatus = () => apiFetch('/api/proctor/status');
export const postProctorEvent = (event) => apiFetch('/api/proctor/events', { method: 'POST', body: event });

// admin
export const fetchProctorOverview = () => apiFetch('/api/admin/proctor');
export const fetchUserProctorEvents = (id) => apiFetch(`/api/admin/users/${id}/proctor-events`).then((r) => r.events);
export const unblockUser = (id) => apiFetch(`/api/admin/users/${id}/unblock`, { method: 'POST' });
