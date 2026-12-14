// "Continue with Google / Microsoft" (OAuth 2.0 authorization code flow with
// PKCE, OpenID Connect). No extra dependencies: the ID token is taken straight
// from the provider's token endpoint over TLS, as OpenID Connect allows for the
// code flow, and its issuer, audience and expiry are still checked.
import crypto from 'node:crypto';
import { User } from '../models/User.js';
import { hashPassword } from '../utils/password.js';
import { EngineError } from './debateEngine.js';

// Microsoft personal accounts (outlook.com, hotmail.com, live.com) all use this tenant id.
const MSA_TENANT = '9188040d-6c67-4c5b-b112-36a304b66dad';

export const PROVIDERS = {
  google: {
    label: 'Google',
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
    token: 'https://oauth2.googleapis.com/token',
    clientId: () => process.env.GOOGLE_CLIENT_ID,
    clientSecret: () => process.env.GOOGLE_CLIENT_SECRET,
    validIssuer: (iss) => iss === 'https://accounts.google.com' || iss === 'accounts.google.com',
  },
  microsoft: {
    label: 'Microsoft',
    authorize: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    token: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    clientId: () => process.env.MICROSOFT_CLIENT_ID,
    clientSecret: () => process.env.MICROSOFT_CLIENT_SECRET,
    validIssuer: (iss, claims) => iss === `https://login.microsoftonline.com/${claims.tid}/v2.0`,
  },
};

export const isConfigured = (name) => Boolean(PROVIDERS[name]?.clientId() && PROVIDERS[name]?.clientSecret());
export const configuredProviders = () => Object.fromEntries(Object.keys(PROVIDERS).map((n) => [n, isConfigured(n)]));

export function redirectUri(base, name) {
  return `${base.replace(/\/$/, '')}/api/auth/oauth/${name}/callback`;
}

/** Builds the provider URL plus the secrets to keep in the signed state cookie. */
export function beginLogin(name, base) {
  const p = PROVIDERS[name];
  if (!p || !isConfigured(name)) throw new EngineError('NOT_FOUND', 'That sign-in option is not set up', 404);
  const state = crypto.randomBytes(24).toString('base64url');
  const verifier = crypto.randomBytes(48).toString('base64url');
  const nonce = crypto.randomBytes(16).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const params = new URLSearchParams({
    client_id: p.clientId(),
    redirect_uri: redirectUri(base, name),
    response_type: 'code',
    scope: 'openid email profile',
    state,
    nonce,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    prompt: 'select_account',
  });
  return { url: `${p.authorize}?${params}`, state, verifier, nonce };
}

function decodeJwtPayload(jwt) {
  const part = String(jwt || '').split('.')[1];
  if (!part) throw new Error('missing id_token');
  return JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
}

/** Exchanges the code and returns verified identity claims. */
export async function finishLogin(name, { code, verifier, nonce, base, _fetch = fetch }) {
  const p = PROVIDERS[name];
  const res = await _fetch(p.token, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri(base, name),
      client_id: p.clientId(),
      client_secret: p.clientSecret(),
      code_verifier: verifier,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.id_token) throw new EngineError('INVALID', `${p.label} sign-in failed (${body.error || res.status})`, 400);

  const c = decodeJwtPayload(body.id_token);
  const now = Math.floor(Date.now() / 1000);
  if (c.aud !== p.clientId() || !p.validIssuer(c.iss, c) || !c.exp || c.exp < now - 60 || (nonce && c.nonce !== nonce) || !c.sub) {
    throw new EngineError('INVALID', `${p.label} returned an invalid sign-in token`, 400);
  }
  const email = String(c.email || (name === 'microsoft' ? c.preferred_username : '') || '').trim().toLowerCase();
  // Only trust the email for linking when the provider vouches for it:
  // Google says so explicitly; Microsoft personal accounts own their address.
  const emailVerified = name === 'google' ? c.email_verified === true : c.tid === MSA_TENANT;
  return { provider: name, sub: String(c.sub), email, emailVerified, name: String(c.name || '').trim().slice(0, 80) };
}

async function freeUsername(seed) {
  const base = (seed.replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 24) || 'user').padEnd(3, '0');
  for (let i = 0; i < 20; i++) {
    const candidate = i === 0 ? base : `${base.slice(0, 24)}${crypto.randomInt(100, 9999)}`;
    if (!(await User.exists({ username: candidate }))) return candidate;
  }
  return `user${crypto.randomBytes(4).toString('hex')}`;
}

/**
 * Finds or creates the account for a provider identity.
 * Returns { user, created }. `allowCreate` lets callers apply sign-up limits.
 */
export async function userForIdentity(id, { allowCreate = () => true } = {}) {
  const linked = await User.findOne({ oauth: { $elemMatch: { provider: id.provider, sub: id.sub } } });
  if (linked) return { user: linked, created: false };

  if (id.email) {
    const existing = await User.findOne({ email: id.email });
    if (existing) {
      if (!id.emailVerified) {
        throw new EngineError('CONFLICT', `An account already uses ${id.email}. Log in with your password, then sign-in with ${PROVIDERS[id.provider].label} will work next time.`, 409);
      }
      await User.updateOne({ _id: existing._id }, { $push: { oauth: { provider: id.provider, sub: id.sub, linkedAt: new Date() } }, $set: { emailVerified: true } });
      return { user: await User.findById(existing._id), created: false };
    }
  }
  if (!id.email) throw new EngineError('INVALID', `${PROVIDERS[id.provider].label} did not share an email address, so an account can’t be created.`, 400);
  if (!allowCreate()) throw new EngineError('RATE_LIMITED', 'Too many sign-ups from this network. Try again later.', 429);

  const user = await User.create({
    username: await freeUsername(id.email.split('@')[0]),
    email: id.email,
    fullName: id.name,
    // No password: a random one nobody knows. "Forgot password" can set one later.
    passwordHash: await hashPassword(crypto.randomBytes(32).toString('base64url')),
    role: 'user',
    emailVerified: Boolean(id.emailVerified),
    termsAcceptedAt: new Date(),
    oauth: [{ provider: id.provider, sub: id.sub, linkedAt: new Date() }],
  });
  return { user, created: true };
}
