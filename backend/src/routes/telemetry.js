// Browser error reports. Anyone may post (errors happen before login too), so
// it's rate-limited per IP, size-limited, and stored in a capped collection
// that can't grow past a few MB. Admins read them via /api/admin/client-errors.
import { Router } from 'express';
import { z } from 'zod';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { createRateLimiter } from '../utils/rateLimit.js';
import { tokenFromRequest } from '../utils/session.js';

const clientErrorSchema = new mongoose.Schema(
  {
    message: { type: String, maxlength: 500 },
    stack: { type: String, maxlength: 4000 },
    componentStack: { type: String, maxlength: 2000 },
    kind: { type: String, maxlength: 40 },
    path: { type: String, maxlength: 300 },
    userAgent: { type: String, maxlength: 300 },
    userId: { type: mongoose.Schema.Types.ObjectId, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false }, capped: { size: 5 * 1024 * 1024, max: 5000 } }
);
export const ClientError = mongoose.model('ClientError', clientErrorSchema);

const limiter = createRateLimiter({ windowMs: 10 * 60_000, max: 20 });
const reportSchema = z.object({
  message: z.string().min(1).max(500),
  stack: z.string().max(4000).optional().default(''),
  componentStack: z.string().max(2000).optional().default(''),
  kind: z.string().max(40).optional().default('error'),
  path: z.string().max(300).optional().default(''),
  userAgent: z.string().max(300).optional().default(''),
});

function optionalUserId(req) {
  const found = tokenFromRequest(req);
  if (!found) return null;
  try {
    const p = jwt.verify(found.token, process.env.JWT_SECRET);
    return mongoose.isValidObjectId(p?.sub) ? p.sub : null;
  } catch {
    return null;
  }
}

export const telemetryRouter = Router();
telemetryRouter.post('/errors', asyncHandler(async (req, res) => {
  if (!limiter.hit(req.ip).ok) return res.status(429).json({ error: 'Too many reports' });
  const parsed = reportSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'Invalid report' });
  await ClientError.create({ ...parsed.data, userId: optionalUserId(req) });
  res.status(202).json({ ok: true });
}));
