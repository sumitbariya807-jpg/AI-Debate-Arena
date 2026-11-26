// Sends uncaught browser errors to the backend (/api/telemetry/errors), which
// stores them for the admin panel. Best effort: never throws, de-duplicates,
// and sends at most 10 reports per page load.
import { API_BASE_URL } from './env';
import { getToken } from '../auth/token';

const seen = new Set();
let sent = 0;

export function reportClientError(error, extra = {}) {
  try {
    const message = String(error?.message || error || 'Unknown error').slice(0, 500);
    const key = `${message}|${extra.kind || ''}`;
    if (seen.has(key) || sent >= 10) return;
    seen.add(key);
    sent++;
    const body = JSON.stringify({
      message,
      stack: String(error?.stack || '').slice(0, 4000),
      componentStack: String(extra.componentStack || '').slice(0, 2000),
      kind: extra.kind || 'error',
      path: window.location.pathname,
      userAgent: navigator.userAgent.slice(0, 300),
    });
    const token = getToken();
    fetch(`${API_BASE_URL.replace(/\/$/, '')}/api/telemetry/errors`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* reporting must never break the app */
  }
}

export function installGlobalErrorReporting() {
  window.addEventListener('error', (e) => reportClientError(e.error || e.message, { kind: 'error' }));
  window.addEventListener('unhandledrejection', (e) => reportClientError(e.reason, { kind: 'unhandledrejection' }));
}
