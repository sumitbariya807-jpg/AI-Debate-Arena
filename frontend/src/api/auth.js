import { apiFetch } from './client';

export async function register({ fullName, username, email, password }) {
  return apiFetch('/api/auth/register', {
    method: 'POST',
    body: { fullName, username, email, password },
  });
}

export async function login({ emailOrUsername, password }) {
  return apiFetch('/api/auth/login', {
    method: 'POST',
    body: { emailOrUsername, password },
  });
}

