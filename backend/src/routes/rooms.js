import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { authMiddleware } from '../middleware/auth.js';
import { requireNotBlocked } from '../middleware/requireNotBlocked.js';
import { User } from '../models/User.js';
import { Room } from '../models/Room.js';
import { Invite } from '../models/Practice.js';
import { isValidObjectId } from '../middleware/validateObjectId.js';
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

roomsRouter.post('/', requireNotBlocked, rateLimitMiddleware(createLimiter, { message: 'Too many rooms created. Please wait a few minutes.' }), asyncHandler(async (req, res) => {
  const parsed = createSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });
  const { topicId, maxRounds, turnTimeLimitSec } = parsed.data;
  const position = parsed.data.position === 'random' ? (Math.random() < 0.5 ? 'for' : 'against') : parsed.data.position;

  const room = await createRoom({ userId: req.user.sub, username: await username(req.user.sub), topicId, position, maxRounds, turnTimeLimitSec });
  res.status(201).json({ room: roomState(room, req.user.sub) });
}));

// Quick match: join someone already waiting, or open a room and wait.
// Body: { topicId? } — omit for any topic. Format is fixed (QUICK_MATCH_FORMAT).
roomsRouter.post('/quick', requireNotBlocked, rateLimitMiddleware(quickLimiter, { message: 'Too many quick-match searches. Please wait a few minutes.' }), asyncHandler(async (req, res) => {
  const topicId = req.body?.topicId ? String(req.body.topicId) : null;
  const { room, matched } = await quickMatch({ userId: req.user.sub, username: await username(req.user.sub), topicId });
  res.status(matched ? 200 : 201).json({ room: roomState(room, req.user.sub), matched });
}));

roomsRouter.post('/join', requireNotBlocked, rateLimitMiddleware(joinLimiter, { message: 'Too many join attempts. Please wait a minute.' }), asyncHandler(async (req, res) => {
  const code = String(req.body?.code ?? '');
  const room = await joinRoom({ code, userId: req.user.sub, username: await username(req.user.sub) });
  await Invite.updateMany({ toUserId: req.user.sub, roomCode: room.code, status: 'pending' }, { $set: { status: 'accepted' } });
  res.json({ room: roomState(room, req.user.sub) });
}));

// Live and recently finished debates anyone can watch (Spectator mode)
roomsRouter.get('/live', asyncHandler(async (req, res) => {
  const [live, recent] = await Promise.all([
    Room.find({ status: { $in: ['active', 'judging'] } }).sort({ startedAt: -1 }).limit(20),
    Room.find({ status: 'completed' }).sort({ completedAt: -1 }).limit(10),
  ]);
  res.json({ live: live.map((r) => roomState(r, req.user.sub)), recent: recent.map((r) => roomState(r, req.user.sub)) });
}));

// ---- invitations
const inviteLimiter = createRateLimiter({ windowMs: 10 * 60_000, max: 20 });
roomsRouter.get('/invites', asyncHandler(async (req, res) => {
  const invites = await Invite.find({ toUserId: req.user.sub, status: 'pending', expiresAt: { $gt: new Date() } }).sort({ createdAt: -1 }).limit(10).lean();
  res.json({ invites: invites.map((i) => ({ id: i._id, from: i.fromName, roomCode: i.roomCode, topicTitle: i.topicTitle, createdAt: i.createdAt })) });
}));
roomsRouter.post('/invites/:inviteId/decline', asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.inviteId)) return res.status(400).json({ error: 'Invalid invite id' });
  await Invite.updateOne({ _id: req.params.inviteId, toUserId: req.user.sub, status: 'pending' }, { $set: { status: 'declined' } });
  res.json({ ok: true });
}));
roomsRouter.post('/:code/invite', rateLimitMiddleware(inviteLimiter, { message: 'Too many invitations. Please wait a few minutes.' }), asyncHandler(async (req, res) => {
  const to = String(req.body?.username || '').trim();
  const room = await getRoomForUser({ code: req.params.code, userId: req.user.sub });
  if (String(room.hostId) !== req.user.sub) return res.status(403).json({ error: 'Only the host can invite' });
  if (room.status !== 'waiting') return res.status(409).json({ error: 'This room has already started' });
  const target = await User.findOne({ username: to }).select('_id username').lean();
  if (!target) return res.status(404).json({ error: `No user called "${to}"` });
  if (String(target._id) === req.user.sub) return res.status(400).json({ error: 'You cannot invite yourself' });
  await Invite.updateOne(
    { toUserId: target._id, roomCode: room.code },
    { $setOnInsert: { fromUserId: req.user.sub, fromName: room.hostName, topicTitle: room.topicTitle, status: 'pending', expiresAt: room.expiresAt || new Date(Date.now() + 30 * 60_000) } },
    { upsert: true }
  );
  res.status(201).json({ ok: true, invited: target.username });
}));

roomsRouter.get('/:code', asyncHandler(async (req, res) => {
  const room = await getRoomForUser({ code: req.params.code, userId: req.user.sub });
  res.json({ room: roomState(room, req.user.sub) });
}));

roomsRouter.post('/:code/leave', asyncHandler(async (req, res) => {
  const room = await leaveRoom({ code: req.params.code, userId: req.user.sub });
  res.json({ room: roomState(room, req.user.sub) });
}));
