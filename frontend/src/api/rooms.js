import { apiFetch } from './client';

// Human vs Human rooms. Each call returns the room state for the current user.
export async function createRoom({ topicId, position, maxRounds, turnTimeLimitSec }) {
  const res = await apiFetch('/api/rooms', { method: 'POST', body: { topicId, position, maxRounds, turnTimeLimitSec } });
  return res.room;
}

export async function joinRoom(code) {
  const res = await apiFetch('/api/rooms/join', { method: 'POST', body: { code } });
  return res.room;
}

export async function fetchRoom(code) {
  const res = await apiFetch(`/api/rooms/${encodeURIComponent(code)}`, { method: 'GET' });
  return res.room;
}

export async function leaveRoom(code) {
  const res = await apiFetch(`/api/rooms/${encodeURIComponent(code)}/leave`, { method: 'POST', body: {} });
  return res.room;
}
