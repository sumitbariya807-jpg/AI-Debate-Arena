import { API_BASE_URL } from '../lib/env';
import { getToken } from '../auth/token';

function buildUrl(path) {
  const base = API_BASE_URL.replace(/\/$/, '');
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${base}${p}`;
}

export async function apiFetch(path, { method = 'GET', body, headers = {}, token, signal } = {}) {
  const t = token || getToken();
  const res = await fetch(buildUrl(path), {
    method,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      // Required by the backend for cookie-authenticated writes (CSRF guard)
      'X-ADA-Request': '1',
      ...(t ? { Authorization: `Bearer ${t}` } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal,
  });

  let data = null;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) data = await res.json().catch(() => null);
  else data = await res.text().catch(() => null);

  if (!res.ok) {
    const msg = (data && data.error) || (typeof data === 'string' ? data : null) || `Request failed: ${res.status}`;
    const err = new Error(msg);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

