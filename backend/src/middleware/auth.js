import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { isValidObjectId } from './validateObjectId.js';

// Verifies the JWT, then loads the user so the CURRENT role is used.
// The role inside the token is ignored: tokens last 7 days, and a
// demoted or deleted account must lose access immediately.
export async function authMiddleware(req, res, next) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return res.status(401).json({ error: 'Missing token' });

  let payload;
  try {
    payload = jwt.verify(header.slice('Bearer '.length), process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: 'Invalid token' });
  }
  if (!isValidObjectId(payload?.sub)) return res.status(401).json({ error: 'Invalid token' });

  try {
    const user = await User.findById(payload.sub).select('_id role').lean();
    if (!user) return res.status(401).json({ error: 'Account no longer exists' });
    req.user = { sub: user._id.toString(), role: user.role };
    return next();
  } catch (err) {
    // Express 4 doesn't catch async errors; hand DB failures to the error handler.
    return next(err);
  }
}
