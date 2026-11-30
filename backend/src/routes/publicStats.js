// Public, cached counts for the landing page (no personal data).
import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { Question, ExamConfig, InterviewTemplate } from '../models/Assessment.js';
import { CodingProblem } from '../models/Coding.js';
import { Topic } from '../models/Topic.js';

export const publicStatsRouter = Router();
let cache = { at: 0, data: null };

publicStatsRouter.get('/stats', asyncHandler(async (_req, res) => {
  if (!cache.data || Date.now() - cache.at > 5 * 60_000) {
    const [questions, problems, exams, roles, topics] = await Promise.all([
      Question.countDocuments({ active: true }),
      CodingProblem.countDocuments({ active: true }),
      ExamConfig.countDocuments({ active: true }),
      InterviewTemplate.distinct('role', { active: true }),
      Topic.countDocuments({}),
    ]);
    cache = { at: Date.now(), data: { questions, codingProblems: problems, mockExams: exams, interviewRoles: roles.length, debateMotions: topics, codingLanguages: 5 } };
  }
  res.set('Cache-Control', 'public, max-age=300');
  res.json(cache.data);
}));
