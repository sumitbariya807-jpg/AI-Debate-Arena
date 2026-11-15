import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { authMiddleware } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/role.js';
import { User } from '../models/User.js';
import { Topic } from '../models/Topic.js';
import { Debate } from '../models/Debate.js';

export const adminRouter = Router();

adminRouter.use(authMiddleware);
adminRouter.use(requireAdmin);

adminRouter.get('/users', asyncHandler(async (_req, res) => {
  const users = await User.find({}).select('_id username email role createdAt');
  res.json({ users });
}));

adminRouter.get('/topics', asyncHandler(async (_req, res) => {
  const topics = await Topic.find({}).sort({ createdAt: -1 });
  res.json({ topics });
}));

adminRouter.get('/stats', asyncHandler(async (_req, res) => {
  const totalDebates = await Debate.countDocuments({ completedAt: { $ne: null } });
  const totalUsers = await User.countDocuments({});
  res.json({ totalDebates, totalUsers });
}));

