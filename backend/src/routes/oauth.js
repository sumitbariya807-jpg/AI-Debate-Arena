import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { signSession, setSessionCookie, parseCookies } from '../utils/session.js';
import { appUrl } from '../services/email.js';
import { PROVIDERS, configuredProviders, beginLogin, finishLogin, userForIdentity } from '../services/oauth.js';
import { registerLimiterByIp } from './auth.js';

export const oauthRouter = Router();

const STATE_COOKIE = 'ada_oauth';
const secure = () => process.env.COOKIE_SECURE === '1' || process.env.COOKIE_SECURE === 'true';
// Only same-site paths after sign-in (no open redirects)
const safeNext = (n) => (typeof n === 'string' && /^\/(?!\/)[A-Za-z0-9/_\-?=&.%]*$/.test(n) ? n : '/dashboard');
const fail = (res, message) => res.redirect(`${appUrl()}/login?oauth_error=${encodeURIComponent(message)}`);

oauthRouter.get('/providers', (_req, res) => res.json(configuredProviders()));

oauthRouter.get('/oauth/:provider', (req, res) => {
  const name = req.params.provider;
  if (!PROVIDERS[name]) return res.status(404).json({ error: 'Unknown sign-in provider' });
  let start;
  try {
    start = beginLogin(name, appUrl());
  } catch (e) {
    return fail(res, e.message);
  }
  const signed = jwt.sign({ p: name, s: start.state, v: start.verifier, n: start.nonce, next: safeNext(req.query.next) }, process.env.JWT_SECRET, { expiresIn: '10m' });
  res.cookie(STATE_COOKIE, signed, { httpOnly: true, sameSite: 'lax', secure: secure(), path: '/api/auth/oauth', maxAge: 10 * 60_000 });
  return res.redirect(start.url);
});

oauthRouter.get('/oauth/:provider/callback', asyncHandler(async (req, res) => {
  const name = req.params.provider;
  const raw = parseCookies(req.headers.cookie)[STATE_COOKIE];
  res.clearCookie(STATE_COOKIE, { httpOnly: true, sameSite: 'lax', secure: secure(), path: '/api/auth/oauth' });
  if (!PROVIDERS[name]) return fail(res, 'Unknown sign-in provider.');
  if (req.query.error) return fail(res, req.query.error === 'access_denied' ? 'Sign-in was cancelled.' : `${PROVIDERS[name].label} sign-in failed.`);

  let st;
  try {
    st = jwt.verify(raw || '', process.env.JWT_SECRET);
  } catch {
    return fail(res, 'Your sign-in took too long or came from another browser. Please try again.');
  }
  if (st.p !== name || !req.query.state || req.query.state !== st.s || typeof req.query.code !== 'string') {
    return fail(res, 'Sign-in could not be verified. Please try again.');
  }

  try {
    const identity = await finishLogin(name, { code: req.query.code, verifier: st.v, nonce: st.n, base: appUrl() });
    const { user } = await userForIdentity(identity, { allowCreate: () => registerLimiterByIp.hit(req.ip).ok });
    setSessionCookie(res, signSession(user));
    return res.redirect(`${appUrl()}${st.next}`);
  } catch (e) {
    if (!e?.code && !e?.status) console.error(`[oauth] ${name} callback failed:`, e?.message || e);
    return fail(res, e?.status && e.status < 500 ? e.message : `${PROVIDERS[name].label} sign-in failed. Please try again.`);
  }
}));
