import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { z } from 'zod';
import { User } from '../models/User.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { signJwt } from '../utils/jwt.js';

export const authRouter = Router();

authRouter.post('/register', asyncHandler(async (req, res) => {
  const schema = z.object({
    // Optional: blank is allowed (the form sends ''), otherwise 2–80 chars.
    fullName: z.string().trim().max(80)
      .refine((v) => v === '' || v.length >= 2, { message: 'Full name must be at least 2 characters' })
      .optional().default(''),
    username: z.string().min(3).max(30),
    email: z.string().email(),
    password: z.string().min(6),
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
    emailOrUsername: z.string().min(3),
    password: z.string().min(1)
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });

  const { emailOrUsername, password } = parsed.data;

  const user = await User.findOne({ $or: [{ email: emailOrUsername }, { username: emailOrUsername }] });
  if (!user) return res.status(401).json({ error: 'Invalid credentials' });

  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

  const token = signJwt({ sub: user._id.toString(), role: user.role });
  return res.json({ token });
}));

