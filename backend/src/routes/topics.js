import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { Topic } from '../models/Topic.js';
import { authMiddleware } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/role.js';
import { validateObjectIdParam } from '../middleware/validateObjectId.js';

export const topicsRouter = Router();

topicsRouter.param('id', validateObjectIdParam);

// Public list
topicsRouter.get('/', asyncHandler(async (_req, res) => {
  const topics = await Topic.find({}).sort({ createdAt: -1 });
  res.json({ topics });
}));

// Admin CRUD
topicsRouter.post('/', authMiddleware, requireAdmin, asyncHandler(async (req, res) => {
  const { category, title } = req.body;
  if (!category || !title) return res.status(400).json({ error: 'category and title required' });

  const topic = await Topic.create({ category, title });
  res.status(201).json({ topic });
}));

topicsRouter.delete('/:id', authMiddleware, requireAdmin, asyncHandler(async (req, res) => {
  const deleted = await Topic.findByIdAndDelete(req.params.id);
  if (!deleted) return res.status(404).json({ error: 'Topic not found' });
  res.json({ ok: true });
}));

