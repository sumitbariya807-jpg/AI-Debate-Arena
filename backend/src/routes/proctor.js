import { Router } from 'express';
import { z } from 'zod';
import { authMiddleware } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { createRateLimiter, rateLimitMiddleware } from '../utils/rateLimit.js';
import { recordProctorEvent, proctorStatus } from '../services/proctor.js';
import { PROCTOR_KINDS, PROCTOR_TYPES } from '../models/ProctorEvent.js';

export const proctorRouter = Router();
proctorRouter.use(authMiddleware);

const eventLimiter = createRateLimiter({ windowMs: 60_000, max: 40 });
const eventSchema = z.object({
  kind: z.enum(PROCTOR_KINDS),
  refId: z.string().min(1).max(64),
  type: z.enum(PROCTOR_TYPES),
  snapshot: z.string().max(80_000).optional(),
});

proctorRouter.get('/status', asyncHandler(async (req, res) => {
  res.json(await proctorStatus(req.user.sub));
}));

proctorRouter.post('/events', rateLimitMiddleware(eventLimiter, { message: 'Too many proctoring events.' }), asyncHandler(async (req, res) => {
  const parsed = eventSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'Invalid proctoring event' });
  res.json(await recordProctorEvent({ userId: req.user.sub, ...parsed.data }));
}));
