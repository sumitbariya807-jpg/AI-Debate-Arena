// Allowed browser origins for REST (CORS) and WebSocket upgrades.
// CORS_ORIGIN is comma-separated. Without it, only the local Vite dev
// server is allowed — never "*" (with credentials that would let any site
// call the API on a user's behalf).
export function allowedOrigins() {
  const configured = String(process.env.CORS_ORIGIN || '')
    .split(',')
    .map((o) => o.trim())
    .filter((o) => o && o !== '*');
  return configured.length ? configured : ['http://localhost:5173'];
}
