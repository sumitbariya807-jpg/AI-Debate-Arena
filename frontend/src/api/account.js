import { apiFetch } from './client';
import { API_BASE_URL } from '../lib/env';

export const forgotPassword = (email) => apiFetch('/api/auth/forgot', { method: 'POST', body: { email } });
export const resetPassword = (token, password) => apiFetch('/api/auth/reset', { method: 'POST', body: { token, password } });
export const verifyEmail = (token) => apiFetch('/api/auth/verify', { method: 'POST', body: { token } });
export const resendVerification = () => apiFetch('/api/auth/verify/resend', { method: 'POST', body: {} });
export const changePassword = (currentPassword, newPassword) => apiFetch('/api/me/password', { method: 'PATCH', body: { currentPassword, newPassword } });
export const acceptTerms = () => apiFetch('/api/me/consent', { method: 'POST', body: {} });
export const deleteAccount = (password) => apiFetch('/api/me', { method: 'DELETE', body: { password, confirm: 'DELETE' } });

/** Downloads the JSON export as a file. */
export async function downloadMyData() {
  const res = await fetch(`${API_BASE_URL.replace(/\/$/, '')}/api/me/export`, { credentials: 'include' });
  if (!res.ok) throw new Error('Could not export your data');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ai-debate-arena-data-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
