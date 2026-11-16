import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { z } from 'zod';
import { User } from '../models/User.js';
import { hashPassword, verifyPassword, dummyHash, MAX_PASSWORD_LENGTH } from '../utils/password.js';
import { signJwt } from '../utils/jwt.js';
import { createRateLimiter } from '../utils/rateLimit.js';

export const authRouter = Router();

// In-memory, per backend process (see utils/rateLimit.js).
// Per account name: slows password guessing against one account.
// Per IP: limits spraying many accounts / mass registration from one client.
export const loginLimiterByName = createRateLimiter({ windowMs: 15 * 60_000, max: 10 });
export const loginLimiterByIp = createRateLimiter({ windowMs: 15 * 60_000, max: 30 });
export const registerLimiterByIp = createRateLimiter({ windowMs: 60 * 60_000, max: 10 });

function tooMany(res, retryAfterMs, what) {
  const minutes = Math.max(1, Math.ceil(retryAfterMs / 60_000));
  res.set('Retry-After', String(Math.ceil(retryAfterMs / 1000)));
  return res.status(429).json({ error: `Too many ${what}. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.` });
}

authRouter.post('/register', asyncHandler(async (req, res) => {
  const limit = registerLimiterByIp.hit(req.ip);
  if (!limit.ok) return tooMany(res, limit.retryAfterMs, 'sign-up attempts');

  const schema = z.object({
    // Optional: blank is allowed (the form sends ''), otherwise 2–80 chars.
    fullName: z.string().trim().max(80)
      .refine((v) => v === '' || v.length >= 2, { message: 'Full name must be at least 2 characters' })
      .optional().default(''),
    username: z.string().min(3).max(30),
    email: z.string().email(),
    password: z.string().min(6).max(MAX_PASSWORD_LENGTH),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });

  const { fullName, username, email, password } = parsed.data;

  const existing = await User.findOne({ $or: [{ email }, { username }] });
  if (existing) return res.status(409).json({ error: 'User already exists' });

  const user = await User.create({
    fullName,
    username,
    email,
    passwordHash: await hashPassword(password),
    role: 'user'
  });

  const token = signJwt({ sub: user._id.toString(), role: user.role });
  return res.status(201).json({ token });
}));

authRouter.post('/login', asyncHandler(async (req, res) => {
  const schema = z.object({
    emailOrUsername: z.string().trim().min(3).max(254),
    password: z.string().min(1).max(MAX_PASSWORD_LENGTH)
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });

  const { emailOrUsername, password } = parsed.data;

  const byIp = loginLimiterByIp.hit(req.ip);
  if (!byIp.ok) return tooMany(res, byIp.retryAfterMs, 'login attempts');
  const byName = loginLimiterByName.hit(emailOrUsername.toLowerCase());
  if (!byName.ok) return tooMany(res, byName.retryAfterMs, 'login attempts for this account');

  const user = await User.findOne({ $or: [{ email: emailOrUsername }, { username: emailOrUsername }] });
  if (!user) {
    // Same work as a real check, so timing doesn't reveal which accounts exist.
    await verifyPassword(password, await dummyHash());
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

  const token = signJwt({ sub: user._id.toString(), role: user.role });
  return res.json({ token });
}));
