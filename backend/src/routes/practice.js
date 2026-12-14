import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { authMiddleware } from '../middleware/auth.js';
import { requireNotBlocked } from '../middleware/requireNotBlocked.js';
import { validateObjectIdParam } from '../middleware/validateObjectId.js';
import { createRateLimiter, rateLimitMiddleware } from '../utils/rateLimit.js';
import { Exhibition } from '../models/Practice.js';
import { startExhibition } from '../services/practice.js';
import { factCheck } from '../services/ai/practiceAi.js';
import {
  practiceCatalog,
  startPractice,
  submitPractice,
  practiceHistory,
  dailyStatus,
  listExams,
  startExam,
  getExamAttempt,
  saveExamAnswer,
  submitExam,
  examHistory,
  assessmentAnalytics,
  recordExamEvent,
} from '../services/assessments.js';
import { listProblems, getProblem, runSamples, submitSolution, codingSummary } from '../services/coding.js';
import { generatePlan, getPlan, setTaskDone, deletePlan } from '../services/studyPlan.js';
import { User } from '../models/User.js';
import { aiQuota } from '../middleware/aiQuota.js';
import { interviewCatalog, startInterview, getInterview, answerInterview, interviewHistory } from '../services/interviews.js';

export const practiceRouter = Router();
practiceRouter.use(authMiddleware);
practiceRouter.param('id', validateObjectIdParam);

// AI-backed endpoints cost quota: keep them modest per user.
const aiLimiter = createRateLimiter({ windowMs: 10 * 60_000, max: 30 });
const burstAi = rateLimitMiddleware(aiLimiter, { message: 'Too many AI requests. Please wait a few minutes.' });
// Short-term burst limit + per-user daily quota
const limitAi = [burstAi, aiQuota];
const answersSchema = z.object({ answers: z.array(z.number().int().min(-1).max(10)).max(100) });

// ---------------------------------------------------------------- aptitude practice
practiceRouter.get('/aptitude/catalog', asyncHandler(async (req, res) => {
  const [categories, daily] = await Promise.all([practiceCatalog(), dailyStatus(req.user.sub)]);
  res.json({ categories, daily });
}));
practiceRouter.post('/aptitude', requireNotBlocked, asyncHandler(async (req, res) => {
  const b = req.body ?? {};
  const session = await startPractice({
    userId: req.user.sub,
    mode: String(b.mode || 'random'),
    category: b.category ? String(b.category) : null,
    topic: b.topic ? String(b.topic) : null,
    difficulty: b.difficulty ? String(b.difficulty) : null,
    count: b.count,
  });
  res.status(201).json({ quiz: session });
}));
practiceRouter.post('/aptitude/:id/submit', requireNotBlocked, asyncHandler(async (req, res) => {
  const parsed = answersSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'answers must be a list of option indexes' });
  res.json({ result: await submitPractice({ userId: req.user.sub, attemptId: req.params.id, answers: parsed.data.answers }) });
}));
practiceRouter.get('/aptitude/history', asyncHandler(async (req, res) => {
  res.json({ attempts: await practiceHistory(req.user.sub) });
}));

// ---------------------------------------------------------------- mock exams
practiceRouter.get('/exams', asyncHandler(async (_req, res) => {
  res.json({ exams: await listExams() });
}));
practiceRouter.get('/exams/history', asyncHandler(async (req, res) => {
  res.json({ attempts: await examHistory(req.user.sub) });
}));
practiceRouter.post('/exams/:id/start', requireNotBlocked, asyncHandler(async (req, res) => {
  res.status(201).json({ attempt: await startExam({ userId: req.user.sub, configId: req.params.id }) });
}));
practiceRouter.get('/exam-attempts/:id', asyncHandler(async (req, res) => {
  res.json({ attempt: await getExamAttempt({ userId: req.user.sub, attemptId: req.params.id }) });
}));
practiceRouter.patch('/exam-attempts/:id/answer', requireNotBlocked, asyncHandler(async (req, res) => {
  const parsed = z
    .object({ index: z.number().int().min(0), selected: z.number().int().min(-1).max(10).optional(), marked: z.boolean().optional() })
    .refine((v) => v.selected !== undefined || v.marked !== undefined, { message: 'Nothing to save' })
    .safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'Send index plus selected and/or marked' });
  res.json({ saved: await saveExamAnswer({ userId: req.user.sub, attemptId: req.params.id, ...parsed.data }) });
}));
// Tab switch / full-screen exit during an exam (may end the attempt)
practiceRouter.post('/exam-attempts/:id/event', asyncHandler(async (req, res) => {
  const parsed = z.object({ type: z.enum(['tab_hidden', 'fullscreen_exit']) }).safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'Unknown event type' });
  res.json(await recordExamEvent({ userId: req.user.sub, attemptId: req.params.id, type: parsed.data.type }));
}));
practiceRouter.post('/exam-attempts/:id/submit', asyncHandler(async (req, res) => {
  res.json({ attempt: await submitExam({ userId: req.user.sub, attemptId: req.params.id }) });
}));

// ---------------------------------------------------------------- analytics
practiceRouter.get('/analytics', asyncHandler(async (req, res) => {
  const [assessments, interviews] = await Promise.all([assessmentAnalytics(req.user.sub), interviewHistory(req.user.sub)]);
  const ivScores = interviews.filter((i) => typeof i.overall === 'number');
  res.json({
    ...assessments,
    interviews: {
      count: interviews.length,
      average: ivScores.length ? Math.round((ivScores.reduce((a, i) => a + i.overall, 0) / ivScores.length) * 10) / 10 : null,
      trend: ivScores.slice(0, 10).reverse().map((i) => ({ roleName: i.roleName, overall: i.overall, at: i.completedAt })),
    },
  });
}));

// ---------------------------------------------------------------- interviews
practiceRouter.get('/interviews/catalog', asyncHandler(async (_req, res) => {
  res.json(await interviewCatalog());
}));
practiceRouter.post('/interviews', requireNotBlocked, limitAi, asyncHandler(async (req, res) => {
  const parsed = z
    .object({ role: z.string().min(2).max(40), category: z.string().max(20).optional().default('mixed'), resumeText: z.string().max(6000).optional().default('') })
    .safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'Choose a role (and optionally a category and résumé text up to 6000 characters)' });
  res.status(201).json({ interview: await startInterview({ userId: req.user.sub, ...parsed.data }) });
}));
practiceRouter.get('/interviews/history', asyncHandler(async (req, res) => {
  res.json({ interviews: await interviewHistory(req.user.sub) });
}));
practiceRouter.get('/interviews/:id', asyncHandler(async (req, res) => {
  res.json({ interview: await getInterview({ userId: req.user.sub, interviewId: req.params.id }) });
}));
practiceRouter.post('/interviews/:id/answer', requireNotBlocked, limitAi, asyncHandler(async (req, res) => {
  const parsed = z.object({ answer: z.string().max(3000) }).safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'answer is required (max 3000 characters)' });
  res.json({ interview: await answerInterview({ userId: req.user.sub, interviewId: req.params.id, answer: parsed.data.answer }) });
}));

// ---------------------------------------------------------------- AI vs AI
practiceRouter.post('/exhibitions', limitAi, asyncHandler(async (req, res) => {
  const ex = await startExhibition({ userId: req.user.sub, topicId: String(req.body?.topicId || ''), maxRounds: req.body?.maxRounds });
  res.status(201).json({ exhibition: ex });
}));
practiceRouter.get('/exhibitions/recent', asyncHandler(async (_req, res) => {
  const rows = await Exhibition.find({ status: 'completed' }).sort({ createdAt: -1 }).limit(12).select('topicTitle winner scores createdAt maxRounds').lean();
  res.json({ exhibitions: rows });
}));
practiceRouter.get('/exhibitions/:id', asyncHandler(async (req, res) => {
  const ex = await Exhibition.findById(req.params.id).lean();
  if (!ex) return res.status(404).json({ error: 'Exhibition not found' });
  res.json({ exhibition: ex });
}));

// ---------------------------------------------------------------- fact-check
practiceRouter.post('/fact-check', limitAi, asyncHandler(async (req, res) => {
  const parsed = z.object({ text: z.string().min(3).max(4000) }).safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'text is required (3–4000 characters)' });
  res.json(await factCheck({ text: parsed.data.text }));
}));

// ---------------------------------------------------------------- coding round
// Each run/submit executes code in the runner, so cap it per user.
const codeLimiter = createRateLimiter({ windowMs: 60_000, max: 12 });
const limitCode = rateLimitMiddleware(codeLimiter, { message: 'Too many code runs. Wait a minute and try again.' });
const codeSchema = z.object({
  language: z.enum(['javascript', 'python', 'c', 'cpp', 'java']),
  code: z.string().min(1).max(50_000),
  customInput: z.string().max(100_000).optional(),
});

practiceRouter.get('/coding', asyncHandler(async (req, res) => {
  const [problems, summary] = await Promise.all([listProblems(req.user.sub), codingSummary(req.user.sub)]);
  res.json({ problems, summary });
}));
practiceRouter.get('/coding/:slug', asyncHandler(async (req, res) => {
  res.json({ problem: await getProblem(req.params.slug, req.user.sub) });
}));
practiceRouter.post('/coding/:slug/run', requireNotBlocked, limitCode, asyncHandler(async (req, res) => {
  const parsed = codeSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'Send language (javascript, python, c, cpp or java) and code' });
  res.json({ run: await runSamples({ slug: req.params.slug, ...parsed.data }) });
}));
practiceRouter.post('/coding/:slug/submit', requireNotBlocked, limitCode, asyncHandler(async (req, res) => {
  const parsed = codeSchema.omit({ customInput: true }).safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'Send language (javascript, python, c, cpp or java) and code' });
  res.status(201).json({ submission: await submitSolution({ userId: req.user.sub, slug: req.params.slug, ...parsed.data }) });
}));

// ---------------------------------------------------------------- study plan
practiceRouter.get('/plan', asyncHandler(async (req, res) => {
  res.json({ plan: await getPlan(req.user.sub) });
}));
practiceRouter.post('/plan', asyncHandler(async (req, res) => {
  const parsed = z
    .object({
      weeks: z.number().int().min(1).max(4).default(2),
      minutesPerDay: z.number().int().min(15).max(180).default(45),
      goal: z.string().trim().max(120).optional().default(''),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'weeks 1–4 and minutesPerDay 15–180' });
  const user = await User.findById(req.user.sub).select('targetRole').lean();
  res.status(201).json({ plan: await generatePlan(req.user.sub, { ...parsed.data, targetRole: user?.targetRole || '' }) });
}));
practiceRouter.patch('/plan/days/:day/tasks/:task', asyncHandler(async (req, res) => {
  const day = Number(req.params.day);
  const task = Number(req.params.task);
  const parsed = z.object({ done: z.boolean() }).safeParse(req.body ?? {});
  if (!Number.isInteger(day) || !Number.isInteger(task) || day < 0 || task < 0 || !parsed.success) return res.status(400).json({ error: 'Send { done: true|false }' });
  res.json({ plan: await setTaskDone(req.user.sub, day, task, parsed.data.done) });
}));
practiceRouter.delete('/plan', asyncHandler(async (req, res) => {
  await deletePlan(req.user.sub);
  res.json({ ok: true });
}));
