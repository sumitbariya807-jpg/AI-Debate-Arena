// Practice zone (aptitude, interviews), AI vs AI exhibitions, Debate DNA and
// career readiness.
import crypto from 'crypto';
import mongoose from 'mongoose';
import { APTITUDE_QUESTIONS, APTITUDE_CATEGORIES, QUIZ_LENGTH, QUIZ_TIME_LIMIT_SEC } from '../data/aptitudeQuestions.js';
import { INTERVIEW_QUESTIONS, INTERVIEW_ROLES, INTERVIEW_LENGTH } from '../data/interviewQuestions.js';
import { QuizAttempt, Interview, Exhibition } from '../models/Practice.js';
import { Debate } from '../models/Debate.js';
import { Room } from '../models/Room.js';
import { Topic } from '../models/Topic.js';
import { User } from '../models/User.js';
import { EngineError } from './debateEngine.js';
import { award, safely } from './progress.js';
import { evaluateInterview, generateExhibitionTurn } from './ai/practiceAi.js';
import { judgeRoom } from './ai/roomJudge.js';
import { isValidObjectId } from '../middleware/validateObjectId.js';

const QUESTION_BY_ID = new Map(APTITUDE_QUESTIONS.map((q) => [q.id, q]));
const GRACE_SEC = 15;

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const publicQuestion = (q) => ({ id: q.id, category: q.category, q: q.q, options: q.options });

// ---------------------------------------------------------------- aptitude

export async function startQuiz({ userId, category = 'mixed', now = Date.now() }) {
  if (category !== 'mixed' && !APTITUDE_CATEGORIES[category]) throw new EngineError('INVALID', 'Unknown category');
  const pool = APTITUDE_QUESTIONS.filter((q) => category === 'mixed' || q.category === category);
  const picked = shuffle(pool).slice(0, QUIZ_LENGTH);
  const attempt = await QuizAttempt.create({
    userId,
    category,
    questionIds: picked.map((q) => q.id),
    total: picked.length,
    timeLimitSec: QUIZ_TIME_LIMIT_SEC,
    createdAt: new Date(now),
  });
  return { id: attempt._id, category, timeLimitSec: attempt.timeLimitSec, startedAt: attempt.createdAt, questions: picked.map(publicQuestion) };
}

export async function submitQuiz({ userId, attemptId, answers, now = Date.now() }) {
  if (!isValidObjectId(attemptId)) throw new EngineError('INVALID', 'Invalid quiz id');
  const attempt = await QuizAttempt.findById(attemptId);
  if (!attempt) throw new EngineError('NOT_FOUND', 'Quiz not found', 404);
  if (String(attempt.userId) !== String(userId)) throw new EngineError('FORBIDDEN', 'Not your quiz', 403);
  if (attempt.status !== 'in_progress') throw new EngineError('ROOM_CLOSED', 'This quiz was already submitted', 409);

  const elapsed = Math.round((now - attempt.createdAt.getTime()) / 1000);
  const late = elapsed > attempt.timeLimitSec + GRACE_SEC;
  const given = attempt.questionIds.map((_, i) => (Number.isInteger(answers?.[i]) ? answers[i] : -1));
  const review = attempt.questionIds.map((id, i) => {
    const q = QUESTION_BY_ID.get(id);
    return { ...publicQuestion(q), answer: q.answer, explain: q.explain, given: given[i], correct: !late && given[i] === q.answer };
  });
  const correct = review.filter((r) => r.correct).length;

  // Conditional update: a double submit can't score twice
  const updated = await QuizAttempt.findOneAndUpdate(
    { _id: attempt._id, status: 'in_progress' },
    { $set: { answers: given, correct, status: late ? 'expired' : 'submitted', submittedAt: new Date(now), durationSec: elapsed } },
    { new: true }
  );
  if (!updated) throw new EngineError('ROOM_CLOSED', 'This quiz was already submitted', 409);

  if (!late) {
    safely(award)(userId, {
      amount: 10 + correct * 4,
      reason: 'quiz',
      refId: attempt._id,
      statDelta: { quizzes: 1, perfectQuizzes: correct === attempt.total ? 1 : 0 },
      now,
    });
  }
  return { id: updated._id, correct, total: updated.total, percent: Math.round((correct / updated.total) * 100), late, durationSec: elapsed, review };
}

export async function quizHistory(userId) {
  const rows = await QuizAttempt.find({ userId, status: { $ne: 'in_progress' } }).sort({ createdAt: -1 }).limit(20).lean();
  return rows.map((r) => ({ id: r._id, category: r.category, correct: r.correct, total: r.total, status: r.status, createdAt: r.createdAt, durationSec: r.durationSec }));
}

// ---------------------------------------------------------------- interviews

export async function startInterview({ userId, role }) {
  if (!INTERVIEW_ROLES[role]) throw new EngineError('INVALID', 'Unknown role');
  const pool = INTERVIEW_QUESTIONS[role];
  // Mix: one opener from the general set + role questions
  const questions = [INTERVIEW_QUESTIONS.general[0], ...shuffle(pool.filter((q) => q !== INTERVIEW_QUESTIONS.general[0]))].slice(0, INTERVIEW_LENGTH);
  const iv = await Interview.create({ userId, role, questions });
  return interviewState(iv);
}

export function interviewState(iv) {
  const doc = iv.toObject ? iv.toObject() : iv;
  const idx = doc.answers.length;
  return {
    id: doc._id,
    role: doc.role,
    roleName: INTERVIEW_ROLES[doc.role],
    status: doc.status,
    total: doc.questions.length,
    index: idx,
    currentQuestion: doc.status === 'in_progress' ? doc.questions[idx] : null,
    transcript: doc.answers.map((a, i) => ({ question: doc.questions[i], answer: a })),
    scores: doc.status === 'completed' ? doc.scores : null,
    feedback: doc.status === 'completed' ? doc.feedback : null,
    judgeSource: doc.judgeSource,
    createdAt: doc.createdAt,
  };
}

export async function answerInterview({ userId, interviewId, answer, _evaluate = evaluateInterview }) {
  if (!isValidObjectId(interviewId)) throw new EngineError('INVALID', 'Invalid interview id');
  const text = String(answer || '').trim().slice(0, 3000);
  const iv = await Interview.findById(interviewId);
  if (!iv) throw new EngineError('NOT_FOUND', 'Interview not found', 404);
  if (String(iv.userId) !== String(userId)) throw new EngineError('FORBIDDEN', 'Not your interview', 403);
  if (iv.status !== 'in_progress') throw new EngineError('ROOM_CLOSED', 'This interview is finished', 409);

  const index = iv.answers.length;
  const last = index + 1 >= iv.questions.length;
  const updated = await Interview.findOneAndUpdate(
    { _id: iv._id, status: 'in_progress', answers: { $size: index } },
    { $push: { answers: text }, ...(last ? { $set: { status: 'evaluating' } } : {}) },
    { new: true }
  );
  if (!updated) throw new EngineError('CONFLICT', 'Answer already recorded; refresh', 409);
  if (!last) return interviewState(updated);

  const result = await _evaluate({ role: INTERVIEW_ROLES[iv.role], questions: updated.questions, answers: updated.answers });
  const done = await Interview.findOneAndUpdate(
    { _id: iv._id, status: 'evaluating' },
    { $set: { status: 'completed', scores: result.scores, feedback: result.feedback, judgeSource: result.source, completedAt: new Date() } },
    { new: true }
  );
  safely(award)(userId, { amount: 30 + Math.round(result.scores.overall * 4), reason: 'interview', refId: iv._id, statDelta: { interviews: 1 } });
  return interviewState(done);
}

export async function getInterview({ userId, interviewId }) {
  if (!isValidObjectId(interviewId)) throw new EngineError('INVALID', 'Invalid interview id');
  const iv = await Interview.findById(interviewId);
  if (!iv) throw new EngineError('NOT_FOUND', 'Interview not found', 404);
  if (String(iv.userId) !== String(userId)) throw new EngineError('FORBIDDEN', 'Not your interview', 403);
  return interviewState(iv);
}

export async function interviewHistory(userId) {
  const rows = await Interview.find({ userId, status: 'completed' }).sort({ createdAt: -1 }).limit(20).lean();
  return rows.map((r) => ({ id: r._id, role: r.role, roleName: INTERVIEW_ROLES[r.role], overall: r.scores?.overall ?? null, createdAt: r.createdAt }));
}

// ---------------------------------------------------------------- AI vs AI

export async function startExhibition({ userId, topicId, maxRounds = 3, _turn = generateExhibitionTurn, _judge = judgeRoom }) {
  if (!isValidObjectId(topicId)) throw new EngineError('INVALID', 'Invalid topicId');
  const topic = await Topic.findById(topicId).lean();
  if (!topic) throw new EngineError('NOT_FOUND', 'Topic not found', 404);
  const rounds = Math.min(4, Math.max(1, Number(maxRounds) || 3));
  const ex = await Exhibition.create({ createdBy: userId, topicId: topic._id, topicTitle: topic.title, topicDescription: topic.description || '', maxRounds: rounds });
  runExhibition(ex._id, { _turn, _judge }); // generates in the background; clients poll
  return ex;
}

export async function runExhibition(id, { _turn = generateExhibitionTurn, _judge = judgeRoom } = {}) {
  try {
    const ex = await Exhibition.findById(id);
    const history = [];
    for (let r = 1; r <= ex.maxRounds; r++) {
      for (const side of ['for', 'against']) {
        const { text, source } = await _turn({ topicTitle: ex.topicTitle, topicDescription: ex.topicDescription, side, roundNumber: r, maxRounds: ex.maxRounds, history });
        const turn = { roundNumber: r, side, text, source };
        history.push(turn);
        await Exhibition.updateOne({ _id: id }, { $push: { turns: turn } });
      }
    }
    await Exhibition.updateOne({ _id: id }, { $set: { status: 'judging' } });
    const result = await _judge({ room: { topicTitle: ex.topicTitle, topicDescription: ex.topicDescription, maxRounds: ex.maxRounds, turns: history.map((t) => ({ ...t, timedOut: false })) } });
    await Exhibition.updateOne({ _id: id }, { $set: { status: 'completed', scores: result.scores, winner: result.winner, judge: result.judge } });
  } catch (err) {
    console.error('[exhibition] failed:', err?.message || err);
    await Exhibition.updateOne({ _id: id }, { $set: { status: 'failed' } }).catch(() => {});
  }
}

// ---------------------------------------------------------------- Debate DNA & readiness

const CRITERIA = ['logic', 'factAccuracy', 'persuasiveness', 'communication', 'rebuttal'];

/** Average criteria across a user's judged debates (vs AI and vs people) + style traits. */
export async function debateDna(userId) {
  const uid = new mongoose.Types.ObjectId(String(userId));
  const [aiDebates, rooms] = await Promise.all([
    Debate.find({ userId: uid, completedAt: { $ne: null }, 'score.overall': { $type: 'number' } }).select('score rounds').lean(),
    Room.find({ status: 'completed', $or: [{ hostId: uid }, { guestId: uid }] }).select('hostId hostPosition scores turns').lean(),
  ]);
  const cards = [];
  const texts = [];
  for (const d of aiDebates) {
    cards.push(d.score);
    for (const r of d.rounds || []) if (!r.timedOut && r.userArgument) texts.push(r.userArgument);
  }
  for (const r of rooms) {
    const side = String(r.hostId) === String(uid) ? r.hostPosition : r.hostPosition === 'for' ? 'against' : 'for';
    if (r.scores?.[side]) cards.push(r.scores[side]);
    for (const t of r.turns || []) if (t.side === side && !t.timedOut) texts.push(t.text);
  }
  if (!cards.length) return { debates: 0, averages: null, traits: [], style: null };

  const averages = Object.fromEntries(
    CRITERIA.map((c) => {
      const vals = cards.map((s) => s?.[c]).filter((v) => typeof v === 'number');
      return [c, vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : null];
    })
  );
  const words = texts.join(' ');
  const wc = (words.match(/\S+/g) || []).length;
  const per = (re) => (texts.length ? (words.match(re) || []).length / texts.length : 0);
  const traits = [
    { key: 'evidence', label: 'Evidence-driven', value: per(/\b\d+(?:[.,]\d+)?%?|\bstud(y|ies)|research|data\b/gi) },
    { key: 'reasoning', label: 'Causal reasoner', value: per(/\bbecause|therefore|as a result|leads to|consequently\b/gi) },
    { key: 'challenger', label: 'Challenger', value: per(/\?/g) },
    { key: 'balanced', label: 'Concedes & counters', value: per(/\bhowever|although|admittedly|granted|but\b/gi) },
  ].map((t) => ({ ...t, value: Math.round(t.value * 10) / 10 }));
  const top = [...traits].sort((a, b) => b.value - a.value)[0];
  const best = CRITERIA.filter((c) => averages[c] !== null).sort((a, b) => averages[b] - averages[a]);
  return {
    debates: cards.length,
    averages,
    strongest: best[0] || null,
    weakest: best[best.length - 1] || null,
    avgWords: texts.length ? Math.round(wc / texts.length) : 0,
    traits,
    style: top && top.value > 0 ? top.label : 'Still forming',
  };
}

export async function careerReadiness(userId) {
  const [user, dna, quizzes, interviews] = await Promise.all([
    User.findById(userId).lean(),
    debateDna(userId),
    QuizAttempt.find({ userId, status: 'submitted' }).sort({ createdAt: -1 }).limit(10).lean(),
    Interview.find({ userId, status: 'completed' }).sort({ createdAt: -1 }).limit(5).lean(),
  ]);
  const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const communication = dna.averages ? avg(CRITERIA.map((c) => dna.averages[c]).filter((v) => v !== null)) * 10 : null;
  const aptitude = quizzes.length ? avg(quizzes.map((q) => (q.correct / q.total) * 100)) : null;
  const interview = interviews.length ? avg(interviews.map((i) => (i.scores?.overall ?? 0) * 10)) : null;
  const consistency = Math.min(100, ((user?.streak?.current || 0) / 7) * 100);

  const parts = [
    { key: 'communication', label: 'Communication (debates)', value: communication, weight: 0.35 },
    { key: 'aptitude', label: 'Aptitude', value: aptitude, weight: 0.25 },
    { key: 'interview', label: 'Interview skills', value: interview, weight: 0.3 },
    { key: 'consistency', label: 'Consistency (streak)', value: consistency, weight: 0.1 },
  ];
  const known = parts.filter((p) => p.value !== null);
  const score = known.length ? Math.round(known.reduce((a, p) => a + p.value * p.weight, 0) / known.reduce((a, p) => a + p.weight, 0)) : 0;
  const nextSteps = [];
  if (communication === null) nextSteps.push({ text: 'Finish a debate to measure your communication.', to: '/topics' });
  if (aptitude === null) nextSteps.push({ text: 'Take an aptitude quiz.', to: '/practice/aptitude' });
  if (interview === null) nextSteps.push({ text: 'Try a mock interview for your target role.', to: '/practice/interview' });
  const weakest = known.filter((p) => p.key !== 'consistency').sort((a, b) => a.value - b.value)[0];
  if (weakest && weakest.value < 70) {
    const to = { communication: '/topics', aptitude: '/practice/aptitude', interview: '/practice/interview' }[weakest.key];
    nextSteps.push({ text: `Your weakest area is ${weakest.label.toLowerCase()}. A few more sessions there will move your score most.`, to });
  }
  if ((user?.streak?.current || 0) < 3) nextSteps.push({ text: 'Practise on 3 days in a row to build a streak.', to: '/practice' });

  return {
    score,
    coverage: known.length / parts.length,
    parts: parts.map((p) => ({ ...p, value: p.value === null ? null : Math.round(p.value) })),
    targetRole: user?.targetRole || '',
    nextSteps: nextSteps.slice(0, 4),
    band: score >= 80 ? 'Interview-ready' : score >= 60 ? 'Getting there' : score >= 40 ? 'Building foundations' : 'Just starting',
  };
}
