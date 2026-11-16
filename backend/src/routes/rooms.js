import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { authMiddleware } from '../middleware/auth.js';
import { User } from '../models/User.js';
import { SIDES, ROOM_ROUND_LIMITS, ROOM_TURN_TIME_SEC } from '../models/Room.js';
import { createRoom, joinRoom, getRoomForUser, leaveRoom, roomState, quickMatch } from '../services/roomEngine.js';
import { createRateLimiter, rateLimitMiddleware } from '../utils/rateLimit.js';

export const roomsRouter = Router();
roomsRouter.use(authMiddleware);

const createLimiter = createRateLimiter({ windowMs: 10 * 60_000, max: 10 });
const joinLimiter = createRateLimiter({ windowMs: 60_000, max: 20 }); // also slows code guessing
const quickLimiter = createRateLimiter({ windowMs: 10 * 60_000, max: 20 });

const createSchema = z.object({
  topicId: z.string(),
  position: z.enum([...SIDES, 'random']).optional().default('for'),
  maxRounds: z.number().int().min(ROOM_ROUND_LIMITS.min).max(ROOM_ROUND_LIMITS.max).optional().default(ROOM_ROUND_LIMITS.default),
  turnTimeLimitSec: z.number().int().min(ROOM_TURN_TIME_SEC.min).max(ROOM_TURN_TIME_SEC.max).optional().default(ROOM_TURN_TIME_SEC.default),
});

async function username(userId) {
  const u = await User.findById(userId).select('username').lean();
  return u?.username || 'Player';
}

roomsRouter.post('/', rateLimitMiddleware(createLimiter, { message: 'Too many rooms created. Please wait a few minutes.' }), asyncHandler(async (req, res) => {
  const parsed = createSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });
  const { topicId, maxRounds, turnTimeLimitSec } = parsed.data;
  const position = parsed.data.position === 'random' ? (Math.random() < 0.5 ? 'for' : 'against') : parsed.data.position;

  const room = await createRoom({ userId: req.user.sub, username: await username(req.user.sub), topicId, position, maxRounds, turnTimeLimitSec });
  res.status(201).json({ room: roomState(room, req.user.sub) });
}));

// Quick match: join someone already waiting, or open a room and wait.
// Body: { topicId? } — omit for any topic. Format is fixed (QUICK_MATCH_FORMAT).
roomsRouter.post('/quick', rateLimitMiddleware(quickLimiter, { message: 'Too many quick-match searches. Please wait a few minutes.' }), asyncHandler(async (req, res) => {
  const topicId = req.body?.topicId ? String(req.body.topicId) : null;
  const { room, matched } = await quickMatch({ userId: req.user.sub, username: await username(req.user.sub), topicId });
  res.status(matched ? 200 : 201).json({ room: roomState(room, req.user.sub), matched });
}));

roomsRouter.post('/join',rateLimitMiddleware(joinLimiter, { message: 'Too many join attempts. Please wait a minute.' }), asyncHandler(async (req, res) => {
  const code = String(req.body?.code ?? '');
  const room = await joinRoom({ code, userId: req.user.sub, username: await username(req.user.sub) });
  res.json({ room: roomState(room, req.user.sub) });
}));

roomsRouter.get('/:code', asyncHandler(async (req, res) => {
  const room = await getRoomForUser({ code: req.params.code, userId: req.user.sub });
  res.json({ room: roomState(room, req.user.sub) });
}));

roomsRouter.post('/:code/leave', asyncHandler(async (req, res) => {
  const room = await leaveRoom({ code: req.params.code, userId: req.user.sub });
  res.json({ room: roomState(room, req.user.sub) });
}));
