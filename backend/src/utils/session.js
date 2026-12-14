// Sessions. Browsers get the JWT in an httpOnly cookie (scripts on the page
// can't read it, so an XSS bug can't steal it). API clients and tests may
// still send "Authorization: Bearer <jwt>". Each token carries the user's
// tokenVersion; bumping it (password change/reset, "sign out everywhere")
// invalidates every older token at once.
import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { isValidObjectId } from '../middleware/validateObjectId.js';

export const SESSION_COOKIE = 'ada_session';
export const SESSION_DAYS = 7;
export const CSRF_HEADER = 'x-ada-request';

export function signSession(user) {
  return jwt.sign({ sub: String(user._id), role: user.role, tv: user.tokenVersion || 0 }, process.env.JWT_SECRET, { expiresIn: `${SESSION_DAYS}d` });
}

const secureCookies = () => process.env.COOKIE_SECURE === '1' || process.env.COOKIE_SECURE === 'true';

export function setSessionCookie(res, token) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: secureCookies(),
    path: '/',
    maxAge: SESSION_DAYS * 86_400_000,
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE, { httpOnly: true, sameSite: 'lax', secure: secureCookies(), path: '/' });
}

export function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    if (!k) continue;
    try {
      out[k] = decodeURIComponent(part.slice(i + 1).trim());
    } catch {
      out[k] = part.slice(i + 1).trim();
    }
  }
  return out;
}

/** { token, via: 'bearer' | 'cookie' } or null */
export function tokenFromRequest(req) {
  const h = req.headers?.authorization;
  if (h?.startsWith('Bearer ')) return { token: h.slice(7), via: 'bearer' };
  const c = parseCookies(req.headers?.cookie)[SESSION_COOKIE];
  return c ? { token: c, via: 'cookie' } : null;
}

/** Verifies a token and loads the current user. Returns { user } or { error }. */
export async function resolveSession(token) {
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return { error: 'Invalid token' };
  }
  if (!isValidObjectId(payload?.sub)) return { error: 'Invalid token' };
  const user = await User.findById(payload.sub).select('_id role tokenVersion proctor.blockedAt').lean();
  if (!user) return { error: 'Account no longer exists' };
  if ((payload.tv || 0) !== (user.tokenVersion || 0)) return { error: 'Session expired. Please log in again.' };
  return { user: { sub: String(user._id), role: user.role, blocked: Boolean(user.proctor?.blockedAt) } };
}
