import { Router } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { authMiddleware } from '../middleware/auth.js';
import { User, AVATAR_COLORS } from '../models/User.js';
import { Room } from '../models/Room.js';
import { progressSummary } from '../services/progress.js';
import { debateDna, careerReadiness } from '../services/practice.js';
import { roomState } from '../services/roomEngine.js';
import { exportUserData, deleteUserAccount } from '../services/account.js';
import { aiUsageToday, AiUsage } from '../middleware/aiQuota.js';
import { hashPassword, verifyPassword, MAX_PASSWORD_LENGTH } from '../utils/password.js';
import { signSession, setSessionCookie, clearSessionCookie } from '../utils/session.js';

export const meRouter = Router();
meRouter.use(authMiddleware);

meRouter.get('/progress', asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.sub).lean();
  res.json({ progress: progressSummary(user) });
}));

meRouter.get('/dna', asyncHandler(async (req, res) => {
  res.json({ dna: await debateDna(req.user.sub) });
}));

meRouter.get('/career', asyncHandler(async (req, res) => {
  res.json({ career: await careerReadiness(req.user.sub) });
}));

// Human vs Human history for the dashboard
meRouter.get('/rooms', asyncHandler(async (req, res) => {
  const uid = new mongoose.Types.ObjectId(req.user.sub);
  const rooms = await Room.find({ $or: [{ hostId: uid }, { guestId: uid }], status: { $in: ['active', 'judging', 'completed', 'abandoned'] } })
    .sort({ updatedAt: -1 })
    .limit(20);
  res.json({ rooms: rooms.map((r) => roomState(r, req.user.sub)) });
}));

const profileSchema = z.object({
  fullName: z.string().trim().max(80).optional(),
  bio: z.string().trim().max(280).optional(),
  avatarColor: z.enum(AVATAR_COLORS).optional(),
  targetRole: z.string().trim().max(60).optional(),
});

meRouter.patch('/profile', asyncHandler(async (req, res) => {
  const parsed = profileSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });
  if (parsed.data.fullName && parsed.data.fullName.length === 1) return res.status(400).json({ error: 'Full name must be at least 2 characters' });
  const user = await User.findByIdAndUpdate(req.user.sub, { $set: parsed.data }, { new: true, runValidators: true }).select('-passwordHash');
  res.json({ user });
}));

meRouter.get('/ai-usage', asyncHandler(async (req, res) => res.json(await aiUsageToday(req.user.sub))));

// ---------------------------------------------------------------- privacy & account
// Download everything stored about me (JSON file)
meRouter.get('/export', asyncHandler(async (req, res) => {
  const data = await exportUserData(req.user.sub);
  res.set('Content-Disposition', `attachment; filename="ai-debate-arena-data-${new Date().toISOString().slice(0, 10)}.json"`);
  res.json(data);
}));

// Record acceptance of the Terms & Privacy Policy (for accounts made before they existed)
meRouter.post('/consent', asyncHandler(async (req, res) => {
  await User.updateOne({ _id: req.user.sub, termsAcceptedAt: null }, { $set: { termsAcceptedAt: new Date() } });
  res.json({ ok: true });
}));

meRouter.patch('/password', asyncHandler(async (req, res) => {
  const parsed = z.object({ currentPassword: z.string().min(1).max(MAX_PASSWORD_LENGTH), newPassword: z.string().min(8, 'New password must be at least 8 characters').max(MAX_PASSWORD_LENGTH) }).safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: Object.values(parsed.error.flatten().fieldErrors)[0]?.[0] || 'Invalid input' });
  const user = await User.findById(req.user.sub);
  if (!user || !(await verifyPassword(parsed.data.currentPassword, user.passwordHash))) return res.status(401).json({ error: 'Current password is wrong' });
  user.passwordHash = await hashPassword(parsed.data.newPassword);
  user.tokenVersion = (user.tokenVersion || 0) + 1; // sign out other devices
  await user.save();
  const token = signSession(user);
  setSessionCookie(res, token);
  res.json({ ok: true, token });
}));

// Permanently delete my account and data. Requires the password and the word DELETE.
meRouter.delete('/', asyncHandler(async (req, res) => {
  const parsed = z.object({ password: z.string().min(1).max(MAX_PASSWORD_LENGTH), confirm: z.literal('DELETE') }).safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'Type DELETE and enter your password to confirm' });
  const user = await User.findById(req.user.sub);
  if (!user || !(await verifyPassword(parsed.data.password, user.passwordHash))) return res.status(401).json({ error: 'Password is wrong' });
  if (user.role === 'admin' && (await User.countDocuments({ role: 'admin' })) <= 1) {
    return res.status(409).json({ error: 'You are the only admin. Make someone else an admin first.' });
  }
  const result = await deleteUserAccount(user._id);
  clearSessionCookie(res);
  res.json({ ok: true, ...result });
}));
