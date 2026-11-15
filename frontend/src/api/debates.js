import { apiFetch } from './client';

// position: 'for' | 'against' (server defaults to 'for'); maxRounds 1–5; roundTimeLimitSec 30–600
export async function createDebate({ topicId, position, maxRounds, roundTimeLimitSec }) {
  const res = await apiFetch('/api/debates', {
    method: 'POST',
    body: { topicId, position, maxRounds, roundTimeLimitSec },
  });
  return res.debate;
}

export async function fetchMyDebates() {
  const res = await apiFetch('/api/debates/mine', { method: 'GET' });
  return res.debates;
}

export async function fetchDebate(id) {
  const res = await apiFetch(`/api/debates/${id}`, { method: 'GET' });
  return res.debate;
}

// Ends the debate; the server judges it. Safe to call twice (returns the stored result).
export async function completeDebate(id) {
  const res = await apiFetch(`/api/debates/${id}/complete`, { method: 'POST', body: {} });
  return res.debate;
}

