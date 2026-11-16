import { apiFetch } from './client';

// Returns { leaderboard, minDebates, unrankedPlayers }
export async function fetchLeaderboard() {
  return apiFetch('/api/leaderboard', { method: 'GET' });
}
