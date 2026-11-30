// Prepares a student and an admin account and saves signed-in browser state
// for them. The accounts are created once (through the real API) and reused
// on later runs by logging in, so the sign-up rate limit (10/hour per IP)
// isn't hit. Their credentials live in .auth/accounts.json (git-ignored).
// global-teardown.js wipes their data and progress after every run.
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

// E2E_COMPOSE lets CI point at its own compose project, e.g. "docker compose -p ada-ci-42"
const COMPOSE = (process.env.E2E_COMPOSE || 'docker compose').split(/\s+/);
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { APP_URL, API_URL } from './playwright.config.js';

const ACCOUNTS = '.auth/accounts.json';

async function post(path, body) {
  const res = await fetch(`${API_URL}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

async function register(prefix) {
  const username = `e2e_${prefix}_${crypto.randomBytes(3).toString('hex')}`;
  const password = `${crypto.randomBytes(12).toString('base64url')}A1!`;
  const r = await post('/api/auth/register', { fullName: `E2E ${prefix}`, username, email: `${username}@example.test`, password, acceptTerms: true });
  if (r.status !== 201) throw new Error(`Could not register ${username}: ${r.status} ${r.body.error || ''}`);
  return { username, password, token: r.body.token };
}

async function signIn(account, prefix) {
  if (account) {
    const r = await post('/api/auth/login', { emailOrUsername: account.username, password: account.password });
    if (r.status === 200) return { ...account, token: r.body.token };
    if (r.status === 429) throw new Error(`Login rate-limited for ${account.username}; wait a few minutes and retry.`);
  }
  return register(prefix); // first run, or the account was deleted
}

// Signed-in browser state = the httpOnly session cookie the backend sets.
// Cookies ignore ports, so one cookie for the host covers the app and API.
const state = (token) => ({
  cookies: [{ name: 'ada_session', value: token, domain: new URL(APP_URL).hostname, path: '/', httpOnly: true, secure: APP_URL.startsWith('https:'), sameSite: 'Lax', expires: Math.floor(Date.now() / 1000) + 6 * 86_400 }],
  origins: [],
});

export default async function globalSetup() {
  const health = await fetch(`${API_URL}/health`).catch(() => null);
  if (!health?.ok) throw new Error(`Backend not reachable at ${API_URL}. Start it with: docker compose up -d --wait`);

  mkdirSync('.auth', { recursive: true });
  const saved = existsSync(ACCOUNTS) ? JSON.parse(readFileSync(ACCOUNTS, 'utf8')) : {};
  const student = await signIn(saved.student, 'student');
  const admin = await signIn(saved.admin, 'admin');
  writeFileSync(ACCOUNTS, JSON.stringify({ student: { username: student.username, password: student.password }, admin: { username: admin.username, password: admin.password } }));

  // There's no API to self-promote (by design), so set the role in MongoDB
  execFileSync(COMPOSE[0], [...COMPOSE.slice(1), 'exec', '-T', 'mongo', 'mongosh', '--quiet', 'ai_debate_arena', '--eval', `db.users.updateOne({ username: '${admin.username}' }, { $set: { role: 'admin' } })`], { cwd: '..', stdio: 'pipe' });

  writeFileSync('.auth/student.json', JSON.stringify(state(student.token)));
  writeFileSync('.auth/admin.json', JSON.stringify(state(admin.token)));
}
