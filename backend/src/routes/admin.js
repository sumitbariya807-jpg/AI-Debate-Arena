import { Router } from 'express';
import { proctorOverview, userProctorEvents, unblockUser } from '../services/proctor.js';
import { userOverview, blockUser, adminDeleteUser, platformActivity } from '../services/adminUsers.js';
import { z } from 'zod';
import mongoose from 'mongoose';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { authMiddleware } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/role.js';
import { validateObjectIdParam } from '../middleware/validateObjectId.js';
import { User } from '../models/User.js';
import { Topic } from '../models/Topic.js';
import { Debate } from '../models/Debate.js';
import { ClientError } from './telemetry.js';
import { EmailOutbox } from '../services/email.js';
import { aiHealth } from '../services/ai/health.js';
import { getAiStats, geminiConfig, isGeminiConfigured } from '../services/ai/gemini.js';

export const adminRouter = Router();

adminRouter.use(authMiddleware);
adminRouter.use(requireAdmin);
adminRouter.param('id', validateObjectIdParam);

const SERVER_STARTED_AT = new Date().toISOString();
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const listSchema = z.object({
  q: z.string().trim().max(100).optional().default(''),
  role: z.enum(['user', 'admin', 'all']).optional().default('all'),
  page: z.coerce.number().int().min(1).max(10_000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

// Paginated, searchable user list with per-user debate counts.
adminRouter.get('/users', asyncHandler(async (req, res) => {
  const parsed = listSchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid query', details: parsed.error.flatten() });
  const { q, role, page, limit } = parsed.data;

  const filter = {};
  if (role !== 'all') filter.role = role;
  if (q) {
    const rx = { $regex: escapeRegex(q), $options: 'i' };
    filter.$or = [{ username: rx }, { email: rx }, { fullName: rx }];
  }

  const [total, users] = await Promise.all([
    User.countDocuments(filter),
    User.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select('_id username email fullName role createdAt proctor')
      .lean(),
  ]);

  const ids = users.map((u) => u._id);
  const counts = ids.length
    ? await Debate.aggregate([
        { $match: { userId: { $in: ids } } },
        {
          $group: {
            _id: '$userId',
            total: { $sum: 1 },
            completed: { $sum: { $cond: [{ $ne: ['$completedAt', null] }, 1, 0] } },
          },
        },
      ])
    : [];
  const byUser = new Map(counts.map((c) => [String(c._id), c]));

  res.json({
    users: users.map((u) => ({
      ...u,
      debates: { total: byUser.get(String(u._id))?.total || 0, completed: byUser.get(String(u._id))?.completed || 0 },
    })),
    total,
    page,
    limit,
    pages: Math.max(1, Math.ceil(total / limit)),
  });
}));

const roleSchema = z.object({ role: z.enum(['user', 'admin']) });

// Promote / demote. Takes effect on the user's next request (auth reads
// the role from the database, not the token).
adminRouter.patch('/users/:id/role', asyncHandler(async (req, res) => {
  const parsed = roleSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'role must be "user" or "admin"' });
  const { role } = parsed.data;

  const target = await User.findById(req.params.id).select('_id username role');
  if (!target) return res.status(404).json({ error: 'User not found' });
  if (target.role === role) return res.json({ user: target, changed: false });

  if (role === 'user') {
    if (String(target._id) === req.user.sub) {
      return res.status(400).json({ error: 'You can’t remove your own admin role. Ask another admin.' });
    }
    // Never leave the platform without an admin.
    const admins = await User.countDocuments({ role: 'admin' });
    if (admins <= 1) return res.status(409).json({ error: 'This is the last admin; promote someone else first.' });
  }

  // Conditional update guards against a concurrent change of the same user.
  const updated = await User.findOneAndUpdate(
    { _id: target._id, role: target.role },
    { $set: { role } },
    { new: true, runValidators: true }
  ).select('_id username role');
  if (!updated) return res.status(409).json({ error: 'User changed meanwhile; refresh and try again.' });

  console.log(`[admin] ${req.user.sub} set role of ${updated._id} to ${role}`);
  res.json({ user: updated, changed: true });
}));

// ---------------------------------------------------------------- proctoring
adminRouter.get('/proctor', asyncHandler(async (_req, res) => {
  res.json(await proctorOverview());
}));

adminRouter.get('/users/:id/proctor-events', asyncHandler(async (req, res) => {
  res.json({ events: await userProctorEvents(req.params.id) });
}));

adminRouter.post('/users/:id/unblock', asyncHandler(async (req, res) => {
  res.json(await unblockUser(req.params.id));
}));
adminRouter.get('/users/:id/overview', asyncHandler(async (req, res) => {
  res.json(await userOverview(req.params.id));
}));

adminRouter.post('/users/:id/block', asyncHandler(async (req, res) => {
  const reason = z.object({ reason: z.string().trim().max(200).optional() }).safeParse(req.body ?? {});
  res.json(await blockUser(req.params.id, reason.success ? reason.data.reason : '', req.user.sub));
}));

adminRouter.delete('/users/:id', asyncHandler(async (req, res) => {
  res.json(await adminDeleteUser(req.params.id, req.user.sub));
}));

adminRouter.get('/topics', asyncHandler(async (_req, res) => {
  const topics = await Topic.find({}).sort({ createdAt: -1 });
  res.json({ topics });
}));

const toCounts = (rows) => Object.fromEntries(rows.map((r) => [r._id ?? 'unknown', r.n]));

adminRouter.get('/ai-health', (_req, res) => res.json(aiHealth()));

// Emails the app sent or stored (no SMTP configured -> stored only)
adminRouter.get('/outbox', asyncHandler(async (req, res) => {
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 30));
  res.json({ emails: await EmailOutbox.find({}).sort({ $natural: -1 }).limit(limit).lean(), smtpConfigured: Boolean(process.env.SMTP_URL) });
}));

// Browser errors reported by the frontend (newest first)
adminRouter.get('/client-errors', asyncHandler(async (req, res) => {
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
  const [errors, last24h] = await Promise.all([
    ClientError.find({}).sort({ $natural: -1 }).limit(limit).lean(),
    ClientError.countDocuments({ createdAt: { $gte: new Date(Date.now() - 86_400_000) } }),
  ]);
  res.json({ errors, last24h });
}));

adminRouter.get('/stats', asyncHandler(async (_req, res) => {
  const [totalDebates, activeDebates, totalUsers, admins, totalTopics, replySources, judgeRows, activity] = await Promise.all([
    Debate.countDocuments({ completedAt: { $ne: null } }),
    Debate.countDocuments({ completedAt: null, 'rounds.0': { $exists: true } }),
    User.countDocuments({}),
    User.countDocuments({ role: 'admin' }),
    Topic.countDocuments({}),
    Debate.aggregate([{ $unwind: '$rounds' }, { $group: { _id: '$rounds.aiSource', n: { $sum: 1 } } }]),
    Debate.aggregate([
      { $match: { 'judge.source': { $exists: true } } },
      { $group: { _id: { source: '$judge.source', reason: '$judge.fallbackReason' }, n: { $sum: 1 } } },
    ]),
    platformActivity(),
  ]);

  const judged = { gemini: 0, heuristic: 0 };
  const judgeFallbackReasons = {};
  for (const r of judgeRows) {
    judged[r._id.source] = (judged[r._id.source] || 0) + r.n;
    if (r._id.source === 'heuristic') {
      const reason = r._id.reason || 'unknown';
      judgeFallbackReasons[reason] = (judgeFallbackReasons[reason] || 0) + r.n;
    }
  }

  res.json({
    totalDebates,
    activeDebates,
    totalUsers,
    admins,
    totalTopics,
    activity,
    ai: {
      configured: isGeminiConfigured(),
      model: geminiConfig().model,
      // Saved in the database: survives restarts
      opponentReplies: { gemini: 0, mock: 0, ...toCounts(replySources) },
      judged,
      judgeFallbackReasons,
      // In-memory: Gemini API attempts since this server process started
      liveSinceRestart: { ...getAiStats(), serverStartedAt: SERVER_STARTED_AT },
    },
    dbConnected: mongoose.connection.readyState === 1,
  });
}));
