import { tokenFromRequest, resolveSession, CSRF_HEADER } from '../utils/session.js';

// Verifies the session (cookie or Bearer token), then loads the user so the
// CURRENT role is used. The role inside the token is ignored: a demoted or
// deleted account loses access immediately, and a bumped tokenVersion
// (password change, reset, "sign out everywhere") invalidates old tokens.
export async function authMiddleware(req, res, next) {
  const found = tokenFromRequest(req);
  if (!found) return res.status(401).json({ error: 'Missing token' });
  // Cookie sessions need a custom header on writes. Other sites can't add
  // custom headers to cross-site requests without CORS approval, so this
  // blocks CSRF on top of the SameSite=Lax cookie.
  if (found.via === 'cookie' && !['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.headers[CSRF_HEADER] !== '1') {
    return res.status(403).json({ error: 'Missing request header', code: 'CSRF' });
  }
  try {
    const { user, error } = await resolveSession(found.token);
    if (error) return res.status(401).json({ error });
    req.user = user;
    return next();
  } catch (err) {
    // Express 4 doesn't catch async errors; hand DB failures to the error handler.
    return next(err);
  }
}
