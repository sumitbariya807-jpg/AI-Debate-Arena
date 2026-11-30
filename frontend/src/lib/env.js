// Where the API and WebSockets live. Set at build time (VITE_* build args).
// VITE_API_BASE_URL="/" means "same origin as the page": the frontend's
// nginx forwards /api and /ws to the backend (used on Render), so the
// session cookie stays first-party. WebSockets then follow the page's own
// host and scheme (wss:// on https).
const rawApi = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001';
const sameOrigin = rawApi.startsWith('/');

export const API_BASE_URL = sameOrigin ? '' : rawApi;
export const WS_BASE_URL =
  import.meta.env.VITE_WS_BASE_URL && !import.meta.env.VITE_WS_BASE_URL.startsWith('/')
    ? import.meta.env.VITE_WS_BASE_URL
    : sameOrigin
      ? `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}`
      : rawApi.replace(/^http/, 'ws');
