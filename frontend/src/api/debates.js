import { apiFetch } from './client';

export async function createDebate({ topicId }) {
  const res = await apiFetch('/api/debates', { method: 'POST', body: { topicId } });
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

export async function completeDebate(id, { judgePayload }) {
  const res = await apiFetch(`/api/debates/${id}/complete`, {
    method: 'POST',
    body: { judgePayload },
  });
  return res.debate;
}

