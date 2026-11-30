// AI mock interview engine: template-based questions (admin-managed), optional
// résumé questions, contextual follow-ups, evaluation and a final report.
import crypto from 'crypto';
import { Interview } from '../models/Practice.js';
import { InterviewTemplate, INTERVIEW_CATEGORIES } from '../models/Assessment.js';
import { EngineError } from './debateEngine.js';
import { award, safely } from './progress.js';
import { evaluateInterview, generateFollowUp, generateResumeQuestions } from './ai/practiceAi.js';
import { isValidObjectId } from '../middleware/validateObjectId.js';

export const BASE_QUESTIONS = 5;
export const MAX_FOLLOW_UPS = 2;

const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/** Roles and the categories available for each (from active templates). */
export async function interviewCatalog() {
  const templates = await InterviewTemplate.find({ active: true }).select('role roleName category questions').lean();
  const roles = {};
  for (const t of templates) {
    roles[t.role] ??= { role: t.role, roleName: t.roleName, categories: [] };
    roles[t.role].categories.push(t.category);
  }
  return { roles: Object.values(roles), categories: INTERVIEW_CATEGORIES };
}

export function interviewState(iv) {
  const d = iv.toObject ? iv.toObject() : iv;
  const idx = d.answers.length;
  const done = d.status === 'completed';
  return {
    id: String(d._id),
    role: d.role,
    roleName: d.roleName,
    category: d.category,
    usedResume: Boolean(d.resumeText),
    status: d.status,
    plannedBase: d.plannedBase,
    baseAnswered: (d.kinds || []).slice(0, idx).filter((k) => k !== 'followup').length,
    index: idx,
    currentQuestion: d.status === 'in_progress' ? d.questions[idx] : null,
    currentKind: d.status === 'in_progress' ? d.kinds?.[idx] || 'base' : null,
    transcript: d.answers.map((a, i) => ({ question: d.questions[i], kind: d.kinds?.[i] || 'base', answer: a })),
    scores: done ? d.scores : null,
    feedback: done ? d.feedback : null,
    judgeSource: d.judgeSource,
    createdAt: d.createdAt,
    completedAt: d.completedAt,
  };
}

export async function startInterview({ userId, role, category = 'mixed', resumeText = '', _resume = generateResumeQuestions }) {
  if (!INTERVIEW_CATEGORIES.includes(category)) throw new EngineError('INVALID', 'Unknown interview category');
  const template = await InterviewTemplate.findOne({ role: String(role || '').toLowerCase(), category, active: true }).lean();
  if (!template) throw new EngineError('NOT_FOUND', 'No interview template for that role and category', 404);

  const resume = String(resumeText || '').trim().slice(0, 6000);
  let resumeQs = [];
  if (resume.length >= 40) resumeQs = (await _resume({ resumeText: resume, role: template.roleName })).questions;

  const base = shuffle(template.questions).slice(0, BASE_QUESTIONS - resumeQs.length);
  // Opening question first, résumé questions near the start
  const questions = [base[0], ...resumeQs, ...base.slice(1)].filter(Boolean);
  const kinds = [base[0] ? 'base' : null, ...resumeQs.map(() => 'resume'), ...base.slice(1).map(() => 'base')].filter(Boolean);

  const iv = await Interview.create({
    userId,
    role: template.role,
    roleName: template.roleName,
    category,
    templateId: template._id,
    resumeText: resume,
    questions,
    kinds,
    plannedBase: questions.length,
  });
  return interviewState(iv);
}

async function loadOwn(userId, interviewId) {
  if (!isValidObjectId(interviewId)) throw new EngineError('INVALID', 'Invalid interview id');
  const iv = await Interview.findById(interviewId);
  if (!iv) throw new EngineError('NOT_FOUND', 'Interview not found', 404);
  if (String(iv.userId) !== String(userId)) throw new EngineError('FORBIDDEN', 'Not your interview', 403);
  return iv;
}

export async function getInterview({ userId, interviewId }) {
  return interviewState(await loadOwn(userId, interviewId));
}

/**
 * Record an answer. May insert one follow-up question right after it
 * (never after a follow-up, at most MAX_FOLLOW_UPS per interview). When no
 * questions remain, evaluates the interview and returns the final report.
 */
export async function answerInterview({ userId, interviewId, answer, _followUp = generateFollowUp, _evaluate = evaluateInterview }) {
  const text = String(answer || '').trim().slice(0, 3000);
  const iv = await loadOwn(userId, interviewId);
  if (iv.status !== 'in_progress') throw new EngineError('ROOM_CLOSED', 'This interview is finished', 409);

  const index = iv.answers.length;
  const kind = iv.kinds?.[index] || 'base';
  let followUp = null;
  if (kind !== 'followup' && iv.followUpsUsed < MAX_FOLLOW_UPS && text) {
    followUp = (await _followUp({ question: iv.questions[index], answer: text })).followUp;
  }

  const update = { $push: { answers: text } };
  if (followUp) {
    // Insert the follow-up right after the current question
    update.$push.questions = { $each: [followUp], $position: index + 1 };
    update.$push.kinds = { $each: ['followup'], $position: index + 1 };
    update.$inc = { followUpsUsed: 1 };
  }
  const updated = await Interview.findOneAndUpdate({ _id: iv._id, status: 'in_progress', answers: { $size: index } }, update, { new: true });
  if (!updated) throw new EngineError('CONFLICT', 'Answer already recorded; refresh', 409);
  if (updated.answers.length < updated.questions.length) return interviewState(updated);

  // Last question answered: evaluate
  await Interview.updateOne({ _id: iv._id, status: 'in_progress' }, { $set: { status: 'evaluating' } });
  const result = await _evaluate({ role: updated.roleName || updated.role, questions: updated.questions, answers: updated.answers });
  const done = await Interview.findOneAndUpdate(
    { _id: iv._id, status: 'evaluating' },
    { $set: { status: 'completed', resumeText: '', scores: result.scores, feedback: result.feedback, judgeSource: result.source, completedAt: new Date() } },
    { new: true }
  );
  safely(award)(userId, { amount: 30 + Math.round(result.scores.overall * 4), reason: 'interview', refId: iv._id, statDelta: { interviews: 1 } });
  return interviewState(done);
}

export async function interviewHistory(userId) {
  const rows = await Interview.find({ userId, status: 'completed' }).sort({ completedAt: -1 }).limit(30).lean();
  return rows.map((r) => ({ id: r._id, role: r.role, roleName: r.roleName || r.role, category: r.category, overall: r.scores?.overall ?? null, scores: r.scores, usedResume: Boolean(r.resumeText), completedAt: r.completedAt || r.createdAt }));
}
