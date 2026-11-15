import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { authMiddleware } from '../middleware/auth.js';
import { Debate, POSITIONS, ROUND_LIMITS, ROUND_TIME_LIMITS_SEC, oppositePosition, effectiveStatus } from '../models/Debate.js';
import { Topic } from '../models/Topic.js';
import { isValidObjectId, validateObjectIdParam } from '../middleware/validateObjectId.js';
import { createRateLimiter, rateLimitMiddleware } from '../utils/rateLimit.js';
import { debateState } from '../services/debateEngine.js';

export const debatesRouter = Router();

debatesRouter.param('id', validateObjectIdParam);

// Each debate can trigger up to maxRounds AI calls, so creation is limited too.
const createLimiter = createRateLimiter({ windowMs: 10 * 60_000, max: 20 });

const createSchema = z.object({
  topicId: z.string(),
  position: z.enum(POSITIONS).optional().default('for'),
  maxRounds: z.number().int().min(ROUND_LIMITS.min).max(ROUND_LIMITS.max).optional().default(ROUND_LIMITS.default),
  roundTimeLimitSec: z
    .number()
    .int()
    .min(ROUND_TIME_LIMITS_SEC.min)
    .max(ROUND_TIME_LIMITS_SEC.max)
    .optional()
    .default(ROUND_TIME_LIMITS_SEC.default),
});

function withState(debate) {
  const obj = debate.toObject ? debate.toObject() : debate;
  return { ...obj, status: effectiveStatus(obj), state: debateState(obj) };
}

debatesRouter.post('/', authMiddleware, rateLimitMiddleware(createLimiter, { message: 'Too many debates started. Please wait a few minutes.' }), asyncHandler(async (req, res) => {
  if (!req.body?.topicId) return res.status(400).json({ error: 'topicId required' });
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });

  const { topicId, position, maxRounds, roundTimeLimitSec } = parsed.data;
  if (!isValidObjectId(topicId)) return res.status(400).json({ error: 'Invalid topicId' });
  const topicExists = await Topic.exists({ _id: topicId });
  if (!topicExists) return res.status(404).json({ error: 'Topic not found' });

  const debate = await Debate.create({
    userId: req.user.sub,
    topicId,
    userPosition: position,
    aiPosition: oppositePosition(position),
    maxRounds,
    roundTimeLimitSec,
    status: 'active',
    currentRoundStartedAt: new Date(),
    rounds: [],
  });

  res.status(201).json({ debate: withState(debate) });
}));

debatesRouter.get('/mine', authMiddleware, asyncHandler(async (req, res) => {
  const debates = await Debate.find({ userId: req.user.sub }).sort({ createdAt: -1 }).limit(20).populate('topicId');
  res.json({ debates: debates.map(withState) });
}));

debatesRouter.get('/:id', authMiddleware, asyncHandler(async (req, res) => {
  const debate = await Debate.findById(req.params.id).populate('topicId');
  if (!debate) return res.status(404).json({ error: 'Not found' });
  if (debate.userId.toString() !== req.user.sub && req.user.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
  res.json({ debate: withState(debate) });
}));

// Complete debate → store judge scores and winner.
// NOTE: scores still come from the client heuristic until the server-side
// judge (Phase 3A step 4) lands. Rounds are now server-recorded.
debatesRouter.post('/:id/complete', authMiddleware, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { judgePayload } = req.body;

  const debate = await Debate.findById(id);
  if (!debate) return res.status(404).json({ error: 'Debate not found' });
  if (debate.userId.toString() !== req.user.sub) return res.status(403).json({ error: 'Forbidden' });
  if (effectiveStatus(debate) === 'completed') return res.status(409).json({ error: 'Debate already completed' });

  debate.score = judgePayload?.score;
  debate.winner = judgePayload?.winner;
  debate.status = 'completed';
  debate.completedAt = new Date();

  await debate.save();
  res.json({ ok: true, debate: withState(debate) });
}));
