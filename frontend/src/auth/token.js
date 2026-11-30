// Sessions now live in an httpOnly cookie set by the backend, which page
// scripts can't read (so an XSS bug can't steal it). Nothing is kept in
// localStorage any more; a token left there by an older version is removed.
const LEGACY_KEY = 'ai-debate-arena.token';

try {
  localStorage.removeItem(LEGACY_KEY);
} catch {
  // storage unavailable: nothing to clean up
}

/** Kept for callers that used to send the token; the cookie is used instead. */
export function getToken() {
  return null;
}

export function clearToken() {
  try {
    localStorage.removeItem(LEGACY_KEY);
  } catch {
    // ignore
  }
}
