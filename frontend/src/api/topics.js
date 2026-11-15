import { apiFetch } from './client';

export async function fetchTopics() {
  const res = await apiFetch('/api/topics', { method: 'GET' });
  return res.topics;
}

export async function createTopic({ category, title, description }) {
  const res = await apiFetch('/api/topics', {
    method: 'POST',
    body: { category, title, description },
  });
  return res.topic;
}

// Admin: partial update of category / title / description
export async function updateTopic(id, changes) {
  const res = await apiFetch(`/api/topics/${id}`, { method: 'PATCH', body: changes });
  return res.topic;
}

export async function deleteTopic(id) {
  return apiFetch(`/api/topics/${id}`, { method: 'DELETE' });
}
