import { apiFetch } from './client';

export async function register({ fullName, username, email, password, acceptTerms }) {
  return apiFetch('/api/auth/register', {
    method: 'POST',
    body: { fullName, username, email, password, acceptTerms },
  });
}

export async function login({ emailOrUsername, password }) {
  return apiFetch('/api/auth/login', {
    method: 'POST',
    body: { emailOrUsername, password },
  });
}

