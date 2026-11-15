import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { authMiddleware } from '../middleware/auth.js';
import { Debate } from '../models/Debate.js';
import { Topic } from '../models/Topic.js';
import { isValidObjectId, validateObjectIdParam } from '../middleware/validateObjectId.js';

export const debatesRouter = Router();

debatesRouter.param('id', validateObjectIdParam);

debatesRouter.post('/', authMiddleware, asyncHandler(async (req, res) => {
  const { topicId } = req.body;
  if (!topicId) return res.status(400).json({ error: 'topicId required' });
  if (!isValidObjectId(topicId)) return res.status(400).json({ error: 'Invalid topicId' });
  const topicExists = await Topic.exists({ _id: topicId });
  if (!topicExists) return res.status(404).json({ error: 'Topic not found' });

  const debate = await Debate.create({
    userId: req.user.sub,
    topicId,
    rounds: []
  });

  res.status(201).json({ debate });
}));

debatesRouter.get('/mine', authMiddleware, asyncHandler(async (req, res) => {
  const debates = await Debate.find({ userId: req.user.sub }).sort({ createdAt: -1 }).limit(20).populate('topicId');
  res.json({ debates });
}));

debatesRouter.get('/:id', authMiddleware, asyncHandler(async (req, res) => {
  const debate = await Debate.findById(req.params.id).populate('topicId');
  if (!debate) return res.status(404).json({ error: 'Not found' });
  if (debate.userId.toString() !== req.user.sub && req.user.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
  res.json({ debate });
}));

// Complete debate → Judge scores and winner
// expects body from client after all rounds

debatesRouter.post('/:id/complete', authMiddleware, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { judgePayload } = req.body;

  const debate = await Debate.findById(id);
  if (!debate) return res.status(404).json({ error: 'Debate not found' });
  if (debate.userId.toString() !== req.user.sub) return res.status(403).json({ error: 'Forbidden' });

  // judgePayload: { logic, factAccuracy, persuasiveness, communication, overall, winner }
  debate.score = judgePayload?.score;
  debate.winner = judgePayload?.winner;
  debate.completedAt = new Date();

  await debate.save();
  res.json({ ok: true, debate });
}));

