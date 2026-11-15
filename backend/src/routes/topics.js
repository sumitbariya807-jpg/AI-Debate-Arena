import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { Topic, TOPIC_LIMITS, findTopicByTitle } from '../models/Topic.js';
import { authMiddleware } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/role.js';
import { validateObjectIdParam } from '../middleware/validateObjectId.js';

export const topicsRouter = Router();

topicsRouter.param('id', validateObjectIdParam);

// Collapse internal whitespace so "AI  regulation" and "AI regulation" match.
const text = (min, max) =>
  z
    .string()
    .transform((s) => s.replace(/\s+/g, ' ').trim())
    .pipe(z.string().min(min).max(max));

const fields = {
  category: text(TOPIC_LIMITS.category.min, TOPIC_LIMITS.category.max),
  title: text(TOPIC_LIMITS.title.min, TOPIC_LIMITS.title.max),
  description: z.string().trim().max(TOPIC_LIMITS.description.max),
};

const createSchema = z.object({
  category: fields.category,
  title: fields.title,
  description: fields.description.optional().default(''),
});

const updateSchema = z
  .object({
    category: fields.category.optional(),
    title: fields.title.optional(),
    description: fields.description.optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Nothing to update' });

function invalid(res, parsed) {
  return res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });
}

// Public list
topicsRouter.get('/', asyncHandler(async (_req, res) => {
  const topics = await Topic.find({}).sort({ category: 1, title: 1 });
  res.json({ topics });
}));

// Admin CRUD
topicsRouter.post('/', authMiddleware, requireAdmin, asyncHandler(async (req, res) => {
  const parsed = createSchema.safeParse(req.body ?? {});
  if (!parsed.success) return invalid(res, parsed);

  if (await findTopicByTitle(parsed.data.title)) {
    return res.status(409).json({ error: 'A topic with this title already exists' });
  }
  const topic = await Topic.create(parsed.data);
  res.status(201).json({ topic });
}));

topicsRouter.patch('/:id', authMiddleware, requireAdmin, asyncHandler(async (req, res) => {
  const parsed = updateSchema.safeParse(req.body ?? {});
  if (!parsed.success) return invalid(res, parsed);

  const update = Object.fromEntries(Object.entries(parsed.data).filter(([, v]) => v !== undefined));
  if (update.title && (await findTopicByTitle(update.title, { excludeId: req.params.id }))) {
    return res.status(409).json({ error: 'A topic with this title already exists' });
  }
  const topic = await Topic.findByIdAndUpdate(req.params.id, { $set: update }, { new: true, runValidators: true });
  if (!topic) return res.status(404).json({ error: 'Topic not found' });
  res.json({ topic });
}));

topicsRouter.delete('/:id', authMiddleware, requireAdmin, asyncHandler(async (req, res) => {
  const deleted = await Topic.findByIdAndDelete(req.params.id);
  if (!deleted) return res.status(404).json({ error: 'Topic not found' });
  res.json({ ok: true });
}));
