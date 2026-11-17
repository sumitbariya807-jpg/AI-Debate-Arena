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
