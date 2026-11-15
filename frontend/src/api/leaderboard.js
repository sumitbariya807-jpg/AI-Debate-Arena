import { apiFetch } from './client';

export async function fetchLeaderboard() {
  const res = await apiFetch('/api/leaderboard', { method: 'GET' });
  return res.leaderboard;
}

