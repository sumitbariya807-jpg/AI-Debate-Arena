import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { authMiddleware } from '../middleware/auth.js';
import { User } from '../models/User.js';

export const profileRouter = Router();

profileRouter.get('/', authMiddleware, asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.sub).select('-passwordHash');
  res.json({ user });
}));

