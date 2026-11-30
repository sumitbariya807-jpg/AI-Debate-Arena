import crypto from 'crypto';
import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { authMiddleware } from '../middleware/auth.js';
import { z } from 'zod';
import { User } from '../models/User.js';
import { hashPassword, verifyPassword, dummyHash, MAX_PASSWORD_LENGTH } from '../utils/password.js';
import { createRateLimiter } from '../utils/rateLimit.js';
import { signSession, setSessionCookie, clearSessionCookie } from '../utils/session.js';
import { sendEmail, appUrl } from '../services/email.js';

export const authRouter = Router();

// In-memory, per backend process (see utils/rateLimit.js).
// Per account name: slows password guessing against one account.
// Per IP: limits spraying many accounts / mass registration from one client.
export const loginLimiterByName = createRateLimiter({ windowMs: 15 * 60_000, max: 10 });
export const loginLimiterByIp = createRateLimiter({ windowMs: 15 * 60_000, max: 30 });
// REGISTER_LIMIT_PER_HOUR: raise only for test stacks (CI/e2e create many accounts)
export const registerLimiterByIp = createRateLimiter({ windowMs: 60 * 60_000, max: Number(process.env.REGISTER_LIMIT_PER_HOUR) || 10 });
// Emails: per address and per IP, so nobody can flood an inbox
const emailLimiterByAddress = createRateLimiter({ windowMs: 60 * 60_000, max: 3 });
const emailLimiterByIp = createRateLimiter({ windowMs: 60 * 60_000, max: 10 });
const tokenLimiterByIp = createRateLimiter({ windowMs: 15 * 60_000, max: 20 });

const RESET_TTL_MS = 30 * 60_000;
const VERIFY_TTL_MS = 48 * 60 * 60_000;
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const newToken = () => crypto.randomBytes(32).toString('base64url');

function tooMany(res, retryAfterMs, what) {
  const minutes = Math.max(1, Math.ceil(retryAfterMs / 60_000));
  res.set('Retry-After', String(Math.ceil(retryAfterMs / 1000)));
  return res.status(429).json({ error: `Too many ${what}. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.` });
}

/** Sets the session cookie and also returns the token (for API clients). */
function startSession(res, user, status = 200) {
  const token = signSession(user);
  setSessionCookie(res, token);
  return res.status(status).json({ token });
}

async function sendVerification(user) {
  const token = newToken();
  await User.updateOne({ _id: user._id }, { $set: { emailVerifyTokenHash: sha256(token), emailVerifyExpires: new Date(Date.now() + VERIFY_TTL_MS) } });
  const link = `${appUrl()}/verify-email?token=${token}`;
  await sendEmail({
    to: user.email,
    kind: 'verify',
    link,
    subject: 'Confirm your email for AI Debate Arena',
    text: `Hi ${user.fullName || user.username},\n\nConfirm your email address by opening this link (valid for 48 hours):\n${link}\n\nIf you didn't create an account, you can ignore this email.`,
  });
}

const passwordField = z.string().min(8, 'Password must be at least 8 characters').max(MAX_PASSWORD_LENGTH);

authRouter.post('/register', asyncHandler(async (req, res) => {
  const limit = registerLimiterByIp.hit(req.ip);
  if (!limit.ok) return tooMany(res, limit.retryAfterMs, 'sign-up attempts');

  const schema = z.object({
    // Optional: blank is allowed (the form sends ''), otherwise 2–80 chars.
    fullName: z.string().trim().max(80)
      .refine((v) => v === '' || v.length >= 2, { message: 'Full name must be at least 2 characters' })
      .optional().default(''),
    username: z.string().trim().min(3).max(30).regex(/^[A-Za-z0-9_.-]+$/, 'Letters, numbers, _ . - only'),
    email: z.string().trim().toLowerCase().email(),
    password: passwordField,
    acceptTerms: z.literal(true, { errorMap: () => ({ message: 'Please accept the Terms and Privacy Policy' }) }),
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
    role: 'user',
    termsAcceptedAt: new Date(),
  });
  // In the background: a slow or broken mail server must not block sign-up
  sendVerification(user).catch((err) => console.error('[auth] verification email failed:', err?.message || err));
  return startSession(res, user, 201);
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

  const user = await User.findOne({ $or: [{ email: emailOrUsername.toLowerCase() }, { email: emailOrUsername }, { username: emailOrUsername }] });
  if (!user) {
    // Same work as a real check, so timing doesn't reveal which accounts exist.
    await verifyPassword(password, await dummyHash());
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

  return startSession(res, user);
}));

// Ends this browser's session
authRouter.post('/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

// Ends every session of this account, on all devices
authRouter.post('/logout-all', authMiddleware, asyncHandler(async (req, res) => {
  await User.updateOne({ _id: req.user.sub }, { $inc: { tokenVersion: 1 } });
  clearSessionCookie(res);
  res.json({ ok: true });
}));

// ---------------------------------------------------------------- password reset
// Always answers the same way, so it can't be used to find registered emails.
authRouter.post('/forgot', asyncHandler(async (req, res) => {
  const parsed = z.object({ email: z.string().trim().toLowerCase().email() }).safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'Enter a valid email address' });
  const byIp = emailLimiterByIp.hit(req.ip);
  if (!byIp.ok) return tooMany(res, byIp.retryAfterMs, 'reset requests');
  const generic = { ok: true, message: 'If an account uses that email, we’ve sent a reset link. It expires in 30 minutes.' };
  if (!emailLimiterByAddress.hit(parsed.data.email).ok) return res.json(generic);

  const user = await User.findOne({ email: parsed.data.email }).lean();
  if (user) {
    const token = newToken();
    await User.updateOne({ _id: user._id }, { $set: { resetTokenHash: sha256(token), resetTokenExpires: new Date(Date.now() + RESET_TTL_MS) } });
    const link = `${appUrl()}/reset-password?token=${token}`;
    await sendEmail({
      to: user.email,
      kind: 'reset',
      link,
      subject: 'Reset your AI Debate Arena password',
      text: `Hi ${user.fullName || user.username},\n\nSomeone asked to reset your password. Open this link to choose a new one (valid for 30 minutes):\n${link}\n\nIf it wasn't you, ignore this email — your password won't change.`,
    });
  }
  res.json(generic);
}));

authRouter.post('/reset', asyncHandler(async (req, res) => {
  const limit = tokenLimiterByIp.hit(req.ip);
  if (!limit.ok) return tooMany(res, limit.retryAfterMs, 'attempts');
  const parsed = z.object({ token: z.string().min(20).max(200), password: passwordField }).safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten().fieldErrors.password?.[0] || 'Invalid request' });
  // Single use: the token is cleared in the same atomic update
  const user = await User.findOneAndUpdate(
    { resetTokenHash: sha256(parsed.data.token), resetTokenExpires: { $gt: new Date() } },
    { $set: { passwordHash: await hashPassword(parsed.data.password), resetTokenHash: null, resetTokenExpires: null, emailVerified: true }, $inc: { tokenVersion: 1 } },
    { new: true }
  );
  if (!user) return res.status(400).json({ error: 'This reset link is invalid or has expired. Request a new one.', code: 'TOKEN_INVALID' });
  return startSession(res, user); // signs out every other session (tokenVersion bumped)
}));

// ---------------------------------------------------------------- email verification
authRouter.post('/verify', asyncHandler(async (req, res) => {
  const limit = tokenLimiterByIp.hit(req.ip);
  if (!limit.ok) return tooMany(res, limit.retryAfterMs, 'attempts');
  const parsed = z.object({ token: z.string().min(20).max(200) }).safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'Invalid link' });
  const user = await User.findOneAndUpdate(
    { emailVerifyTokenHash: sha256(parsed.data.token), emailVerifyExpires: { $gt: new Date() } },
    { $set: { emailVerified: true, emailVerifyTokenHash: null, emailVerifyExpires: null } },
    { new: true }
  );
  if (!user) return res.status(400).json({ error: 'This link is invalid or has expired. Send a new one from your profile.', code: 'TOKEN_INVALID' });
  res.json({ ok: true, email: user.email });
}));

authRouter.post('/verify/resend', authMiddleware, asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.sub).lean();
  if (!user) return res.status(404).json({ error: 'Account not found' });
  if (user.emailVerified) return res.json({ ok: true, alreadyVerified: true });
  if (!emailLimiterByAddress.hit(user.email).ok) return res.status(429).json({ error: 'We’ve sent a few emails already. Please wait an hour.' });
  await sendVerification(user);
  res.json({ ok: true });
}));
