import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { authMiddleware } from '../middleware/auth.js';
import { validateObjectIdParam } from '../middleware/validateObjectId.js';
import { createRateLimiter, rateLimitMiddleware } from '../utils/rateLimit.js';
import { APTITUDE_CATEGORIES, QUIZ_LENGTH, QUIZ_TIME_LIMIT_SEC } from '../data/aptitudeQuestions.js';
import { INTERVIEW_ROLES } from '../data/interviewQuestions.js';
import { Exhibition } from '../models/Practice.js';
import {
  startQuiz,
  submitQuiz,
  quizHistory,
  startInterview,
  answerInterview,
  getInterview,
  interviewHistory,
  startExhibition,
} from '../services/practice.js';
import { factCheck } from '../services/ai/practiceAi.js';

export const practiceRouter = Router();
practiceRouter.use(authMiddleware);
practiceRouter.param('id', validateObjectIdParam);

// AI-backed endpoints cost money/quota: keep them modest per user.
const aiLimiter = createRateLimiter({ windowMs: 10 * 60_000, max: 15 });
const limitAi = rateLimitMiddleware(aiLimiter, { message: 'Too many AI requests. Please wait a few minutes.' });

practiceRouter.get('/catalog', (_req, res) => {
  res.json({
    aptitude: { categories: APTITUDE_CATEGORIES, length: QUIZ_LENGTH, timeLimitSec: QUIZ_TIME_LIMIT_SEC },
    interview: { roles: INTERVIEW_ROLES },
  });
});

// ---- aptitude
practiceRouter.post('/aptitude', asyncHandler(async (req, res) => {
  res.status(201).json({ quiz: await startQuiz({ userId: req.user.sub, category: String(req.body?.category || 'mixed') }) });
}));
practiceRouter.post('/aptitude/:id/submit', asyncHandler(async (req, res) => {
  const parsed = z.object({ answers: z.array(z.number().int().min(-1).max(10)).max(50) }).safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'answers must be a list of option indexes' });
  res.json({ result: await submitQuiz({ userId: req.user.sub, attemptId: req.params.id, answers: parsed.data.answers }) });
}));
practiceRouter.get('/aptitude/history', asyncHandler(async (req, res) => {
  res.json({ attempts: await quizHistory(req.user.sub) });
}));

// ---- interviews
practiceRouter.post('/interviews', asyncHandler(async (req, res) => {
  res.status(201).json({ interview: await startInterview({ userId: req.user.sub, role: String(req.body?.role || '') }) });
}));
practiceRouter.get('/interviews/history', asyncHandler(async (req, res) => {
  res.json({ interviews: await interviewHistory(req.user.sub) });
}));
practiceRouter.get('/interviews/:id', asyncHandler(async (req, res) => {
  res.json({ interview: await getInterview({ userId: req.user.sub, interviewId: req.params.id }) });
}));
practiceRouter.post('/interviews/:id/answer', limitAi, asyncHandler(async (req, res) => {
  const parsed = z.object({ answer: z.string().max(3000) }).safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'answer is required (max 3000 characters)' });
  res.json({ interview: await answerInterview({ userId: req.user.sub, interviewId: req.params.id, answer: parsed.data.answer }) });
}));

// ---- AI vs AI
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

// ---- fact-check
practiceRouter.post('/fact-check', limitAi, asyncHandler(async (req, res) => {
  const parsed = z.object({ text: z.string().min(3).max(4000) }).safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'text is required (3–4000 characters)' });
  res.json(await factCheck({ text: parsed.data.text }));
}));
