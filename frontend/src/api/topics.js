import { apiFetch } from './client';

export async function fetchTopics() {
  const res = await apiFetch('/api/topics', { method: 'GET' });
  return res.topics;
}

export async function createTopic({ category, title }) {
  const res = await apiFetch('/api/topics', {
    method: 'POST',
    body: { category, title },
  });
  return res.topic;
}

export async function deleteTopic(id) {
  return apiFetch(`/api/topics/${id}`, { method: 'DELETE' });
}

