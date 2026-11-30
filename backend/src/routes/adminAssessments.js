// Admin management for the assessment modules: categories, question bank,
// exam configurations, interview templates and results. Admin-only.
import { Router } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { authMiddleware } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/role.js';
import { validateObjectIdParam } from '../middleware/validateObjectId.js';
import { QuestionCategory, Question, ExamConfig, ExamAttempt, InterviewTemplate, DIFFICULTIES, INTERVIEW_CATEGORIES } from '../models/Assessment.js';
import { Interview, QuizAttempt } from '../models/Practice.js';
import { CodingProblem, CodeSubmission } from '../models/Coding.js';
import { csvToObjects } from '../utils/csv.js';

export const adminAssessmentsRouter = Router();
adminAssessmentsRouter.use(authMiddleware, requireAdmin);
adminAssessmentsRouter.param('id', validateObjectIdParam);

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const bad = (res, parsed) => res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });
const page = z.object({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20) });

// ---------------------------------------------------------------- categories
const categorySchema = z.object({
  key: z.string().trim().toLowerCase().regex(/^[a-z][a-z0-9_]{1,39}$/, 'lowercase letters, digits and _'),
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(300).optional().default(''),
  active: z.boolean().optional().default(true),
});

adminAssessmentsRouter.get('/categories', asyncHandler(async (_req, res) => {
  const [cats, counts] = await Promise.all([
    QuestionCategory.find({}).sort({ createdAt: 1 }).lean(),
    Question.aggregate([{ $group: { _id: '$category', n: { $sum: 1 } } }]),
  ]);
  const byKey = Object.fromEntries(counts.map((c) => [c._id, c.n]));
  res.json({ categories: cats.map((c) => ({ ...c, questionCount: byKey[c.key] || 0 })) });
}));
adminAssessmentsRouter.post('/categories', asyncHandler(async (req, res) => {
  const parsed = categorySchema.safeParse(req.body ?? {});
  if (!parsed.success) return bad(res, parsed);
  res.status(201).json({ category: await QuestionCategory.create(parsed.data) });
}));
adminAssessmentsRouter.patch('/categories/:id', asyncHandler(async (req, res) => {
  const parsed = categorySchema.omit({ key: true }).partial().safeParse(req.body ?? {});
  if (!parsed.success) return bad(res, parsed);
  const cat = await QuestionCategory.findByIdAndUpdate(req.params.id, { $set: parsed.data }, { new: true, runValidators: true });
  if (!cat) return res.status(404).json({ error: 'Category not found' });
  res.json({ category: cat });
}));
adminAssessmentsRouter.delete('/categories/:id', asyncHandler(async (req, res) => {
  const cat = await QuestionCategory.findById(req.params.id);
  if (!cat) return res.status(404).json({ error: 'Category not found' });
  const used = await Question.countDocuments({ category: cat.key });
  if (used) return res.status(409).json({ error: `${used} questions use this category. Deactivate it instead, or move the questions first.` });
  await cat.deleteOne();
  res.json({ ok: true });
}));

// ---------------------------------------------------------------- questions
const questionSchema = z
  .object({
    category: z.string().trim().min(2).max(40),
    topic: z.string().trim().toLowerCase().min(2).max(60),
    difficulty: z.enum(DIFFICULTIES),
    text: z.string().trim().min(5).max(1000),
    passage: z.string().trim().max(2000).optional().default(''),
    options: z.array(z.string().trim().min(1).max(300)).min(2).max(6),
    answer: z.number().int().min(0),
    explanation: z.string().trim().max(1000).optional().default(''),
    active: z.boolean().optional().default(true),
  })
  .refine((q) => q.answer < q.options.length, { message: 'answer must be the index of one of the options', path: ['answer'] });

async function checkCategory(res, key) {
  if (!(await QuestionCategory.exists({ key }))) {
    res.status(400).json({ error: `Unknown category "${key}"` });
    return false;
  }
  return true;
}

adminAssessmentsRouter.get('/questions', asyncHandler(async (req, res) => {
  const parsed = page
    .extend({ q: z.string().max(100).optional(), category: z.string().max(40).optional(), difficulty: z.enum(DIFFICULTIES).optional(), active: z.enum(['true', 'false']).optional() })
    .safeParse(req.query);
  if (!parsed.success) return bad(res, parsed);
  const { q, category, difficulty, active, page: p, limit } = parsed.data;
  const filter = {};
  if (category) filter.category = category;
  if (difficulty) filter.difficulty = difficulty;
  if (active) filter.active = active === 'true';
  if (q) filter.$or = [{ text: { $regex: escapeRegex(q), $options: 'i' } }, { topic: { $regex: escapeRegex(q), $options: 'i' } }];
  const [total, questions] = await Promise.all([Question.countDocuments(filter), Question.find(filter).sort({ updatedAt: -1 }).skip((p - 1) * limit).limit(limit).lean()]);
  res.json({ questions, total, page: p, pages: Math.max(1, Math.ceil(total / limit)) });
}));
adminAssessmentsRouter.post('/questions', asyncHandler(async (req, res) => {
  const parsed = questionSchema.safeParse(req.body ?? {});
  if (!parsed.success) return bad(res, parsed);
  if (!(await checkCategory(res, parsed.data.category))) return;
  res.status(201).json({ question: await Question.create({ ...parsed.data, createdBy: req.user.sub }) });
}));
// Bulk import. Columns (header row, any order):
//   category, topic, difficulty, text, option_a … option_f, answer, explanation, passage
// answer is a letter (A–F) or a 1-based number. dryRun=true validates only.
// Rows whose text already exists in the same category are skipped.
const IMPORT_MAX_ROWS = 500;
adminAssessmentsRouter.post('/questions/import', asyncHandler(async (req, res) => {
  const parsed = z.object({ csv: z.string().min(1).max(2_000_000), dryRun: z.boolean().optional().default(false) }).safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'Send { csv: "<file contents>" }' });
  const { headers, rows } = csvToObjects(parsed.data.csv);
  const missing = ['category', 'topic', 'difficulty', 'text', 'answer'].filter((h) => !headers.includes(h));
  const optionCols = ['a', 'b', 'c', 'd', 'e', 'f'].map((l) => `option_${l}`).filter((h) => headers.includes(h));
  if (missing.length || optionCols.length < 2) {
    return res.status(400).json({ error: `CSV header must include ${[...missing, ...(optionCols.length < 2 ? ['option_a', 'option_b'] : [])].join(', ')}` });
  }
  if (rows.length > IMPORT_MAX_ROWS) return res.status(400).json({ error: `At most ${IMPORT_MAX_ROWS} rows per import` });

  const categories = new Set((await QuestionCategory.find({}).select('key').lean()).map((c) => c.key));
  const errors = [];
  const valid = [];
  const seen = new Set();
  rows.forEach((r, i) => {
    const line = i + 2; // +1 header, +1 to make it 1-based
    const options = optionCols.map((c) => r[c]).filter(Boolean);
    const a = String(r.answer || '').trim().toUpperCase();
    const answer = /^[A-F]$/.test(a) ? a.charCodeAt(0) - 65 : /^\d+$/.test(a) ? Number(a) - 1 : NaN;
    const q = questionSchema.safeParse({
      category: (r.category || '').toLowerCase(),
      topic: r.topic,
      difficulty: (r.difficulty || '').toLowerCase(),
      text: r.text,
      passage: r.passage || '',
      options,
      answer,
      explanation: r.explanation || '',
    });
    if (!q.success) {
      const f = q.error.flatten();
      const [field, msgs] = Object.entries(f.fieldErrors).find(([, v]) => v?.length) || ['row', f.formErrors];
      return errors.push({ line, error: `${field}: ${msgs?.[0] || 'invalid'}` });
    }
    if (!categories.has(q.data.category)) return errors.push({ line, error: `category: unknown "${q.data.category}" (create it first)` });
    const dupKey = `${q.data.category}|${q.data.text.toLowerCase()}`;
    if (seen.has(dupKey)) return errors.push({ line, error: 'duplicate of an earlier row' });
    seen.add(dupKey);
    valid.push({ line, data: q.data });
  });

  // Skip questions that already exist (same category and text)
  const existing = valid.length
    ? await Question.find({ $or: valid.map((v) => ({ category: v.data.category, text: v.data.text })) }).select('category text').lean()
    : [];
  const have = new Set(existing.map((e) => `${e.category}|${e.text.toLowerCase()}`));
  const toCreate = valid.filter((v) => !have.has(`${v.data.category}|${v.data.text.toLowerCase()}`));
  const skipped = valid.length - toCreate.length;

  let created = 0;
  if (!parsed.data.dryRun && toCreate.length) {
    const docs = await Question.insertMany(toCreate.map((v) => ({ ...v.data, active: true, createdBy: req.user.sub })), { ordered: false });
    created = docs.length;
  }
  res.status(parsed.data.dryRun ? 200 : 201).json({ dryRun: parsed.data.dryRun, rows: rows.length, valid: toCreate.length, created, skipped, errors });
}));

adminAssessmentsRouter.patch('/questions/:id', asyncHandler(async (req, res) => {
  const existing = await Question.findById(req.params.id).lean();
  if (!existing) return res.status(404).json({ error: 'Question not found' });
  // Validate the merged result so options/answer stay consistent
  const merged = { ...existing, ...(req.body ?? {}) };
  const parsed = questionSchema.safeParse({
    category: merged.category, topic: merged.topic, difficulty: merged.difficulty, text: merged.text, passage: merged.passage,
    options: merged.options, answer: merged.answer, explanation: merged.explanation, active: merged.active,
  });
  if (!parsed.success) return bad(res, parsed);
  if (!(await checkCategory(res, parsed.data.category))) return;
  res.json({ question: await Question.findByIdAndUpdate(req.params.id, { $set: parsed.data }, { new: true }) });
}));
adminAssessmentsRouter.delete('/questions/:id', asyncHandler(async (req, res) => {
  // Questions used in past attempts are deactivated, not deleted, so results stay readable
  const id = req.params.id;
  const used = (await ExamAttempt.exists({ questionIds: new mongoose.Types.ObjectId(id) })) || (await QuizAttempt.exists({ questionIds: id }));
  if (used) {
    await Question.updateOne({ _id: id }, { $set: { active: false } });
    return res.json({ ok: true, deactivated: true });
  }
  const r = await Question.deleteOne({ _id: id });
  if (!r.deletedCount) return res.status(404).json({ error: 'Question not found' });
  res.json({ ok: true, deleted: true });
}));

// ---------------------------------------------------------------- exam configs
const examSchema = z.object({
  title: z.string().trim().min(3).max(100),
  description: z.string().trim().max(500).optional().default(''),
  categories: z.array(z.string().trim().min(2).max(40)).max(20).optional().default([]),
  difficulty: z.enum([...DIFFICULTIES, 'mixed']).optional().default('mixed'),
  questionCount: z.number().int().min(5).max(100),
  durationMin: z.number().int().min(5).max(180),
  marksPerCorrect: z.number().min(0.25).max(10).optional().default(1),
  negativeMark: z.number().min(0).max(5).optional().default(0.25),
  passPercent: z.number().min(0).max(100).optional().default(50),
  shuffleOptions: z.boolean().optional().default(true),
  requireFullscreen: z.boolean().optional().default(false),
  maxTabSwitches: z.number().int().min(0).max(20).optional().default(0),
  active: z.boolean().optional().default(true),
});

async function checkCategories(res, keys) {
  if (!keys?.length) return true;
  const found = await QuestionCategory.countDocuments({ key: { $in: keys } });
  if (found !== new Set(keys).size) {
    res.status(400).json({ error: 'One or more categories do not exist' });
    return false;
  }
  return true;
}

adminAssessmentsRouter.get('/exams', asyncHandler(async (_req, res) => {
  const [configs, stats] = await Promise.all([
    ExamConfig.find({}).sort({ createdAt: 1 }).lean(),
    ExamAttempt.aggregate([{ $match: { status: { $ne: 'in_progress' } } }, { $group: { _id: '$configId', attempts: { $sum: 1 }, avg: { $avg: '$result.percent' }, passed: { $sum: { $cond: ['$result.passed', 1, 0] } } } }]),
  ]);
  const by = Object.fromEntries(stats.map((s) => [String(s._id), s]));
  res.json({
    exams: configs.map((c) => ({ ...c, attempts: by[String(c._id)]?.attempts || 0, averagePercent: by[String(c._id)] ? Math.round(by[String(c._id)].avg) : null, passRate: by[String(c._id)] ? Math.round((by[String(c._id)].passed / by[String(c._id)].attempts) * 100) : null })),
  });
}));
adminAssessmentsRouter.post('/exams', asyncHandler(async (req, res) => {
  const parsed = examSchema.safeParse(req.body ?? {});
  if (!parsed.success) return bad(res, parsed);
  if (!(await checkCategories(res, parsed.data.categories))) return;
  res.status(201).json({ exam: await ExamConfig.create(parsed.data) });
}));
adminAssessmentsRouter.patch('/exams/:id', asyncHandler(async (req, res) => {
  const parsed = examSchema.partial().safeParse(req.body ?? {});
  if (!parsed.success) return bad(res, parsed);
  if (!(await checkCategories(res, parsed.data.categories))) return;
  // Running attempts keep their snapshot; changes apply to new attempts only
  const exam = await ExamConfig.findByIdAndUpdate(req.params.id, { $set: parsed.data }, { new: true, runValidators: true });
  if (!exam) return res.status(404).json({ error: 'Exam not found' });
  res.json({ exam });
}));
adminAssessmentsRouter.delete('/exams/:id', asyncHandler(async (req, res) => {
  const used = await ExamAttempt.exists({ configId: req.params.id });
  if (used) {
    await ExamConfig.updateOne({ _id: req.params.id }, { $set: { active: false } });
    return res.json({ ok: true, deactivated: true });
  }
  const r = await ExamConfig.deleteOne({ _id: req.params.id });
  if (!r.deletedCount) return res.status(404).json({ error: 'Exam not found' });
  res.json({ ok: true, deleted: true });
}));

// ---------------------------------------------------------------- interview templates
const templateSchema = z.object({
  role: z.string().trim().toLowerCase().regex(/^[a-z][a-z0-9_-]{1,39}$/),
  roleName: z.string().trim().min(2).max(60),
  category: z.enum(INTERVIEW_CATEGORIES),
  questions: z.array(z.string().trim().min(10).max(500)).min(3).max(30),
  active: z.boolean().optional().default(true),
});

adminAssessmentsRouter.get('/templates', asyncHandler(async (_req, res) => {
  res.json({ templates: await InterviewTemplate.find({}).sort({ role: 1, category: 1 }).lean() });
}));
adminAssessmentsRouter.post('/templates', asyncHandler(async (req, res) => {
  const parsed = templateSchema.safeParse(req.body ?? {});
  if (!parsed.success) return bad(res, parsed);
  res.status(201).json({ template: await InterviewTemplate.create(parsed.data) });
}));
adminAssessmentsRouter.patch('/templates/:id', asyncHandler(async (req, res) => {
  const parsed = templateSchema.partial().safeParse(req.body ?? {});
  if (!parsed.success) return bad(res, parsed);
  const t = await InterviewTemplate.findByIdAndUpdate(req.params.id, { $set: parsed.data }, { new: true, runValidators: true });
  if (!t) return res.status(404).json({ error: 'Template not found' });
  res.json({ template: t });
}));
adminAssessmentsRouter.delete('/templates/:id', asyncHandler(async (req, res) => {
  const r = await InterviewTemplate.deleteOne({ _id: req.params.id });
  if (!r.deletedCount) return res.status(404).json({ error: 'Template not found' });
  res.json({ ok: true });
}));

// ---------------------------------------------------------------- coding problems
const codeTest = z.object({ input: z.string().max(100_000), expected: z.string().max(100_000), hidden: z.boolean().optional().default(false) });
const problemSchema = z.object({
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{2,60}$/, 'lowercase letters, digits and -'),
  title: z.string().trim().min(2).max(120),
  difficulty: z.enum(DIFFICULTIES),
  topic: z.string().trim().toLowerCase().min(2).max(60),
  statement: z.string().trim().min(10).max(6000),
  inputFormat: z.string().max(2000).optional().default(''),
  outputFormat: z.string().max(2000).optional().default(''),
  starter: z.object({ javascript: z.string().max(10_000).optional().default(''), python: z.string().max(10_000).optional().default(''), c: z.string().max(10_000).optional().default(''), cpp: z.string().max(10_000).optional().default(''), java: z.string().max(10_000).optional().default('') }).optional().default({}),
  tests: z.array(codeTest).min(1).max(30).refine((t) => t.some((x) => !x.hidden), 'At least one test must be visible as a sample'),
  timeLimitMs: z.number().int().min(500).max(10_000).optional().default(2000),
  xp: z.number().int().min(0).max(200).optional().default(30),
  active: z.boolean().optional().default(true),
});

adminAssessmentsRouter.get('/coding', asyncHandler(async (_req, res) => {
  const [problems, stats] = await Promise.all([
    CodingProblem.find({}).sort({ createdAt: 1 }).lean(),
    CodeSubmission.aggregate([{ $group: { _id: '$problemId', submissions: { $sum: 1 }, accepted: { $sum: { $cond: [{ $eq: ['$status', 'accepted'] }, 1, 0] } }, solvers: { $addToSet: { $cond: [{ $eq: ['$status', 'accepted'] }, '$userId', null] } } } }]),
  ]);
  const by = new Map(stats.map((s) => [String(s._id), s]));
  res.json({
    problems: problems.map((p) => {
      const s = by.get(String(p._id));
      return { ...p, submissions: s?.submissions || 0, solvers: s ? s.solvers.filter(Boolean).length : 0, acceptance: s?.submissions ? Math.round((s.accepted / s.submissions) * 100) : null };
    }),
  });
}));
adminAssessmentsRouter.post('/coding', asyncHandler(async (req, res) => {
  const parsed = problemSchema.safeParse(req.body ?? {});
  if (!parsed.success) return bad(res, parsed);
  res.status(201).json({ problem: await CodingProblem.create(parsed.data) });
}));
adminAssessmentsRouter.patch('/coding/:id', asyncHandler(async (req, res) => {
  const parsed = problemSchema.partial().safeParse(req.body ?? {});
  if (!parsed.success) return bad(res, parsed);
  const p = await CodingProblem.findByIdAndUpdate(req.params.id, { $set: parsed.data }, { new: true, runValidators: true });
  if (!p) return res.status(404).json({ error: 'Problem not found' });
  res.json({ problem: p });
}));
adminAssessmentsRouter.delete('/coding/:id', asyncHandler(async (req, res) => {
  // Problems with submissions are hidden, not deleted, so history stays readable
  if (await CodeSubmission.exists({ problemId: req.params.id })) {
    await CodingProblem.updateOne({ _id: req.params.id }, { $set: { active: false } });
    return res.json({ ok: true, deactivated: true });
  }
  const r = await CodingProblem.deleteOne({ _id: req.params.id });
  if (!r.deletedCount) return res.status(404).json({ error: 'Problem not found' });
  res.json({ ok: true, deleted: true });
}));

// ---------------------------------------------------------------- results
adminAssessmentsRouter.get('/results', asyncHandler(async (req, res) => {
  const parsed = page.extend({ type: z.enum(['exams', 'interviews', 'practice', 'coding']).default('exams'), configId: z.string().optional() }).safeParse(req.query);
  if (!parsed.success) return bad(res, parsed);
  const { type, configId, page: p, limit } = parsed.data;
  const lookup = { $lookup: { from: 'users', localField: 'userId', foreignField: '_id', as: 'user', pipeline: [{ $project: { username: 1, email: 1 } }] } };
  let Model;
  let match;
  let project;
  if (type === 'exams') {
    Model = ExamAttempt;
    match = { status: { $ne: 'in_progress' }, ...(configId && mongoose.isValidObjectId(configId) ? { configId: new mongoose.Types.ObjectId(configId) } : {}) };
    project = { title: '$config.title', status: 1, result: 1, integrity: { tabSwitches: '$integrity.tabSwitches', fullscreenExits: '$integrity.fullscreenExits', endedEarly: '$integrity.endedEarly' }, at: '$submittedAt' };
  } else if (type === 'interviews') {
    Model = Interview;
    match = { status: 'completed' };
    project = { title: { $ifNull: ['$roleName', '$role'] }, category: 1, scores: 1, judgeSource: 1, at: '$completedAt' };
  } else if (type === 'coding') {
    Model = CodeSubmission;
    match = {};
    project = { title: '$problem.title', language: 1, status: 1, passed: 1, total: 1, at: '$createdAt' };
  } else {
    Model = QuizAttempt;
    match = { status: { $ne: 'in_progress' } };
    project = { title: { $concat: ['$mode', ' · ', '$category'] }, correct: 1, total: 1, status: 1, at: '$createdAt' };
  }
  const [total, rows] = await Promise.all([
    Model.countDocuments(match),
    Model.aggregate([{ $match: match }, { $sort: { _id: -1 } }, { $skip: (p - 1) * limit }, { $limit: limit }, lookup, ...(type === 'coding' ? [{ $lookup: { from: 'codingproblems', localField: 'problemId', foreignField: '_id', as: 'problem', pipeline: [{ $project: { title: 1 } }] } }, { $unwind: { path: '$problem', preserveNullAndEmptyArrays: true } }] : []), { $unwind: { path: '$user', preserveNullAndEmptyArrays: true } }, { $project: { ...project, username: '$user.username' } }]),
  ]);
  res.json({ type, results: rows, total, page: p, pages: Math.max(1, Math.ceil(total / limit)) });
}));
