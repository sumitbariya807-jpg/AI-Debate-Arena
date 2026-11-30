// Aptitude practice (topic / random / timed / daily) and the mock exam
// engine, both on the shared MongoDB question bank. Correct answers never
// leave the server until an attempt is finished.
import crypto from 'crypto';
import mongoose from 'mongoose';
import { Question, QuestionCategory, ExamConfig, ExamAttempt } from '../models/Assessment.js';
import { QuizAttempt } from '../models/Practice.js';
import { EngineError } from './debateEngine.js';
import { award, safely } from './progress.js';
import { isValidObjectId } from '../middleware/validateObjectId.js';

export const GRACE_SEC = 15;
const PRACTICE_SIZES = [5, 10, 15, 20];
export const DAILY_SIZE = 5;

const round2 = (n) => Math.round(n * 100) / 100;
const dayKey = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);

function shuffle(arr, rand = (n) => crypto.randomInt(n)) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Seeded shuffle so everyone gets the same daily challenge
function seededRand(seed) {
  let h = crypto.createHash('sha256').update(seed).digest().readUInt32BE(0);
  return (n) => {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    return (h >>> 0) % n;
  };
}

export const publicQuestion = (q) => ({
  id: String(q._id),
  category: q.category,
  topic: q.topic,
  difficulty: q.difficulty,
  text: q.text,
  passage: q.passage || '',
  options: q.options,
});
const reviewQuestion = (q) => ({ ...publicQuestion(q), answer: q.answer, explanation: q.explanation });

export async function activeCategoryKeys() {
  return (await QuestionCategory.find({ active: true }).select('key').lean()).map((c) => c.key);
}

/** Categories with their topics and question counts (active questions only). */
export async function practiceCatalog() {
  const [cats, rows] = await Promise.all([
    QuestionCategory.find({ active: true }).sort({ createdAt: 1 }).lean(),
    Question.aggregate([
      { $match: { active: true } },
      { $group: { _id: { category: '$category', topic: '$topic' }, count: { $sum: 1 } } },
      { $sort: { '_id.topic': 1 } },
    ]),
  ]);
  return cats.map((c) => {
    const topics = rows.filter((r) => r._id.category === c.key).map((r) => ({ topic: r._id.topic, count: r.count }));
    return { key: c.key, name: c.name, description: c.description, count: topics.reduce((a, t) => a + t.count, 0), topics };
  });
}

// ------------------------------------------------------------- practice

/**
 * mode: 'topic' (category + topic, untimed), 'random' (any/one category, untimed),
 *       'timed' (60 s per question), 'daily' (same 5 questions for everyone today, once per day).
 */
export async function startPractice({ userId, mode = 'random', category = null, topic = null, difficulty = null, count = 10, now = Date.now() }) {
  if (!['topic', 'random', 'timed', 'daily'].includes(mode)) throw new EngineError('INVALID', 'Unknown practice mode');
  const cats = await activeCategoryKeys();
  if (category && !cats.includes(category)) throw new EngineError('INVALID', 'Unknown category');
  if (mode === 'topic' && (!category || !topic)) throw new EngineError('INVALID', 'Topic practice needs a category and a topic');
  if (difficulty && !['easy', 'medium', 'hard'].includes(difficulty)) throw new EngineError('INVALID', 'Unknown difficulty');
  const size = mode === 'daily' ? DAILY_SIZE : PRACTICE_SIZES.includes(Number(count)) ? Number(count) : 10;

  const filter = { active: true, category: category ? category : { $in: cats } };
  if (topic) filter.topic = String(topic).toLowerCase();
  if (difficulty && mode !== 'daily') filter.difficulty = difficulty;

  let picked;
  let dailyKey = null;
  if (mode === 'daily') {
    dailyKey = dayKey(now);
    const done = await QuizAttempt.findOne({ userId, dailyKey }).lean();
    if (done) {
      if (done.status === 'in_progress') return practiceState(done);
      throw new EngineError('ALREADY_DONE', 'You’ve already done today’s challenge. Come back tomorrow!', 409);
    }
    const all = await Question.find({ active: true, category: { $in: cats } }).sort({ _id: 1 }).lean();
    picked = shuffle(all, seededRand(`daily:${dailyKey}`)).slice(0, size);
  } else {
    const ids = await Question.aggregate([{ $match: filter }, { $sample: { size } }, { $project: { _id: 1 } }]);
    picked = await Question.find({ _id: { $in: ids.map((x) => x._id) } }).lean();
    picked = shuffle(picked);
  }
  if (!picked.length) throw new EngineError('NOT_FOUND', 'No questions match those filters yet', 404);

  try {
    const attempt = await QuizAttempt.create({
      userId,
      mode,
      category: category || 'mixed',
      topic: topic || null,
      difficulty: difficulty || null,
      dailyKey,
      questionIds: picked.map((q) => String(q._id)),
      total: picked.length,
      timeLimitSec: mode === 'timed' || mode === 'daily' ? picked.length * 60 : null,
    });
    return practiceState(attempt.toObject(), picked);
  } catch (err) {
    if (err?.code === 11000) throw new EngineError('ALREADY_DONE', 'You’ve already started today’s challenge', 409);
    throw err;
  }
}

async function practiceState(attempt, questions = null) {
  const qs = questions || (await loadQuestions(attempt.questionIds));
  return {
    id: String(attempt._id),
    mode: attempt.mode,
    category: attempt.category,
    topic: attempt.topic,
    difficulty: attempt.difficulty,
    timeLimitSec: attempt.timeLimitSec,
    startedAt: attempt.createdAt,
    questions: qs.map(publicQuestion),
  };
}

async function loadQuestions(ids) {
  const objectIds = ids.filter((id) => isValidObjectId(id));
  const legacyKeys = ids.filter((id) => !isValidObjectId(id));
  const found = await Question.find({ $or: [{ _id: { $in: objectIds } }, { key: { $in: legacyKeys } }] }).lean();
  const byId = new Map(found.flatMap((q) => [[String(q._id), q], [q.key, q]]));
  return ids.map((id) => byId.get(id)).filter(Boolean);
}

export async function submitPractice({ userId, attemptId, answers, now = Date.now() }) {
  if (!isValidObjectId(attemptId)) throw new EngineError('INVALID', 'Invalid practice id');
  const attempt = await QuizAttempt.findById(attemptId);
  if (!attempt) throw new EngineError('NOT_FOUND', 'Practice session not found', 404);
  if (String(attempt.userId) !== String(userId)) throw new EngineError('FORBIDDEN', 'Not your practice session', 403);
  if (attempt.status !== 'in_progress') throw new EngineError('ROOM_CLOSED', 'This session was already submitted', 409);

  const elapsed = Math.round((now - attempt.createdAt.getTime()) / 1000);
  const late = attempt.timeLimitSec ? elapsed > attempt.timeLimitSec + GRACE_SEC : false;
  const qs = await loadQuestions(attempt.questionIds);
  const given = qs.map((_, i) => (Number.isInteger(answers?.[i]) ? answers[i] : -1));
  const review = qs.map((q, i) => ({ ...reviewQuestion(q), given: given[i], correct: !late && given[i] === q.answer }));
  const correct = review.filter((r) => r.correct).length;

  const updated = await QuizAttempt.findOneAndUpdate(
    { _id: attempt._id, status: 'in_progress' },
    { $set: { answers: given, correct, status: late ? 'expired' : 'submitted', submittedAt: new Date(now), durationSec: elapsed } },
    { new: true }
  );
  if (!updated) throw new EngineError('ROOM_CLOSED', 'This session was already submitted', 409);

  if (!late) {
    const daily = attempt.mode === 'daily';
    safely(award)(userId, {
      amount: 10 + correct * 4 + (daily ? 15 : 0),
      reason: 'quiz',
      refId: attempt._id,
      statDelta: { quizzes: 1, perfectQuizzes: correct === qs.length ? 1 : 0, dailyChallenges: daily ? 1 : 0 },
      now,
    });
  }
  return {
    id: String(updated._id),
    mode: updated.mode,
    correct,
    total: qs.length,
    percent: Math.round((correct / Math.max(1, qs.length)) * 100),
    late,
    durationSec: elapsed,
    review,
  };
}

export async function practiceHistory(userId) {
  const rows = await QuizAttempt.find({ userId, status: { $ne: 'in_progress' } }).sort({ createdAt: -1 }).limit(30).lean();
  return rows.map((r) => ({ id: r._id, mode: r.mode, category: r.category, topic: r.topic, correct: r.correct, total: r.total, status: r.status, createdAt: r.createdAt, durationSec: r.durationSec }));
}

export async function dailyStatus(userId, now = Date.now()) {
  const key = dayKey(now);
  const a = await QuizAttempt.findOne({ userId, dailyKey: key }).lean();
  return { date: key, size: DAILY_SIZE, status: a ? a.status : 'available', correct: a?.correct ?? null, total: a?.total ?? DAILY_SIZE };
}

// ------------------------------------------------------------- exams

export async function listExams() {
  const configs = await ExamConfig.find({ active: true }).sort({ createdAt: 1 }).lean();
  return configs.map(publicConfig);
}
const publicConfig = (c) => ({
  id: String(c._id),
  title: c.title,
  description: c.description,
  categories: c.categories,
  difficulty: c.difficulty,
  questionCount: c.questionCount,
  durationMin: c.durationMin,
  marksPerCorrect: c.marksPerCorrect,
  negativeMark: c.negativeMark,
  passPercent: c.passPercent,
  shuffleOptions: c.shuffleOptions !== false,
  requireFullscreen: Boolean(c.requireFullscreen),
  maxTabSwitches: c.maxTabSwitches || 0,
});

// "All of the above"-style options only make sense in their written order
const ORDER_BOUND = /\b(all|none|both|neither) of (the )?(above|these|them)\b|^(all|none|both) of these$/i;
function optionOrderFor(q, enabled) {
  const ids = q.options.map((_, i) => i);
  if (!enabled || q.options.some((o) => ORDER_BOUND.test(o))) return ids;
  return shuffle(ids);
}
const orderOf = (attempt, i, q) => attempt.optionOrder?.[i]?.length === q.options.length ? attempt.optionOrder[i] : q.options.map((_, k) => k);
const toShown = (order, original) => (original < 0 ? original : order.indexOf(original));
/** A question as this student sees it: options permuted, answer index mapped. */
function shownQuestion(q, order, finished) {
  const base = finished ? reviewQuestion(q) : publicQuestion(q);
  const out = { ...base, options: order.map((k) => q.options[k]) };
  if (finished) out.answer = toShown(order, q.answer);
  return out;
}

function examState(attempt, questions, now = Date.now()) {
  const a = attempt.toObject ? attempt.toObject() : attempt;
  const finished = a.status !== 'in_progress';
  const orders = questions.map((q, i) => orderOf(a, i, q));
  return {
    id: String(a._id),
    status: a.status,
    config: a.config,
    startedAt: a.startedAt,
    deadline: a.deadline,
    serverTime: new Date(now).toISOString(),
    // Answers are stored in the original option order; show them in this student's order
    answers: a.answers.map((x, i) => ({ selected: orders[i] ? toShown(orders[i], x.selected) : x.selected, marked: x.marked })),
    questions: questions.map((q, i) => {
      const shown = shownQuestion(q, orders[i], finished);
      return finished ? { ...shown, given: toShown(orders[i], a.answers[i]?.selected ?? -1) } : shown;
    }),
    integrity: { tabSwitches: a.integrity?.tabSwitches || 0, fullscreenExits: a.integrity?.fullscreenExits || 0, endedEarly: Boolean(a.integrity?.endedEarly) },
    result: finished ? a.result : null,
  };
}

async function examQuestions(attempt) {
  const qs = await Question.find({ _id: { $in: attempt.questionIds } }).lean();
  const byId = new Map(qs.map((q) => [String(q._id), q]));
  return attempt.questionIds.map((id) => byId.get(String(id))).filter(Boolean);
}

/** Start (or resume) an exam attempt for a configuration. */
export async function startExam({ userId, configId, now = Date.now() }) {
  if (!isValidObjectId(configId)) throw new EngineError('INVALID', 'Invalid exam id');
  const config = await ExamConfig.findById(configId).lean();
  if (!config || !config.active) throw new EngineError('NOT_FOUND', 'Exam not found', 404);

  // Resume an unfinished attempt instead of starting a second one
  const open = await ExamAttempt.findOne({ userId, configId, status: 'in_progress' });
  if (open) {
    const fresh = await autoSubmitIfExpired(open, now);
    if (fresh.status === 'in_progress') return examState(fresh, await examQuestions(fresh), now);
  }

  const cats = config.categories.length ? config.categories : await activeCategoryKeys();
  const match = { active: true, category: { $in: cats } };
  if (config.difficulty !== 'mixed') match.difficulty = config.difficulty;

  // Spread questions across categories as evenly as the bank allows
  const perCat = Math.ceil(config.questionCount / cats.length);
  const chosen = [];
  for (const c of cats) {
    const ids = await Question.aggregate([{ $match: { ...match, category: c } }, { $sample: { size: perCat } }, { $project: { _id: 1 } }]);
    chosen.push(...ids.map((x) => x._id));
  }
  if (chosen.length < config.questionCount) {
    const extra = await Question.aggregate([
      { $match: { ...match, _id: { $nin: chosen } } },
      { $sample: { size: config.questionCount - chosen.length } },
      { $project: { _id: 1 } },
    ]);
    chosen.push(...extra.map((x) => x._id));
  }
  const questionIds = shuffle(chosen).slice(0, config.questionCount);
  if (!questionIds.length) throw new EngineError('NOT_FOUND', 'This exam has no questions available yet', 404);
  const picked = await Question.find({ _id: { $in: questionIds } }).select('options').lean();
  const optsById = new Map(picked.map((q) => [String(q._id), q]));
  const optionOrder = questionIds.map((id) => optionOrderFor(optsById.get(String(id)) || { options: [] }, config.shuffleOptions !== false));

  const attempt = await ExamAttempt.create({
    userId,
    configId,
    config: publicConfig(config),
    questionIds,
    answers: questionIds.map(() => ({ selected: -1, marked: false })),
    optionOrder,
    startedAt: new Date(now),
    deadline: new Date(now + config.durationMin * 60_000),
  });
  return examState(attempt, await examQuestions(attempt), now);
}

async function loadOwnAttempt(userId, attemptId) {
  if (!isValidObjectId(attemptId)) throw new EngineError('INVALID', 'Invalid attempt id');
  const attempt = await ExamAttempt.findById(attemptId);
  if (!attempt) throw new EngineError('NOT_FOUND', 'Attempt not found', 404);
  if (String(attempt.userId) !== String(userId)) throw new EngineError('FORBIDDEN', 'Not your attempt', 403);
  return attempt;
}

export async function getExamAttempt({ userId, attemptId, now = Date.now() }) {
  const attempt = await autoSubmitIfExpired(await loadOwnAttempt(userId, attemptId), now);
  return examState(attempt, await examQuestions(attempt), now);
}

/** Save one answer (selected: -1 clears) and/or the mark-for-review flag. */
export async function saveExamAnswer({ userId, attemptId, index, selected, marked, now = Date.now() }) {
  const attempt = await loadOwnAttempt(userId, attemptId);
  const fresh = await autoSubmitIfExpired(attempt, now);
  if (fresh.status !== 'in_progress') throw new EngineError('EXAM_OVER', 'Time is up: your exam was submitted automatically', 409);
  if (!Number.isInteger(index) || index < 0 || index >= attempt.questionIds.length) throw new EngineError('INVALID', 'Invalid question index');

  const $set = { [`answers.${index}.savedAt`]: new Date(now) };
  let order = null;
  if (selected !== undefined) {
    const q = await Question.findById(attempt.questionIds[index]).select('options').lean();
    if (!Number.isInteger(selected) || selected < -1 || selected >= (q?.options.length ?? 0)) throw new EngineError('INVALID', 'Invalid option');
    // The client sends the position it showed; store the original option index
    order = orderOf(attempt, index, q);
    $set[`answers.${index}.selected`] = selected < 0 ? -1 : order[selected];
  }
  if (marked !== undefined) $set[`answers.${index}.marked`] = Boolean(marked);

  const updated = await ExamAttempt.findOneAndUpdate({ _id: attempt._id, status: 'in_progress' }, { $set }, { new: true });
  if (!updated) throw new EngineError('EXAM_OVER', 'This exam has ended', 409);
  const stored = updated.answers[index].selected;
  return { index, selected: order ? toShown(order, stored) : selected ?? null, marked: updated.answers[index].marked, savedAt: now };
}

export const INTEGRITY_EVENTS = ['tab_hidden', 'fullscreen_exit'];
/**
 * Records a tab switch / full-screen exit. If the exam allows at most N and
 * this goes over, the attempt is submitted straight away.
 */
export async function recordExamEvent({ userId, attemptId, type, now = Date.now() }) {
  if (!INTEGRITY_EVENTS.includes(type)) throw new EngineError('INVALID', 'Unknown event');
  const attempt = await loadOwnAttempt(userId, attemptId);
  if (attempt.status !== 'in_progress') return { recorded: false, status: attempt.status };
  const field = type === 'tab_hidden' ? 'integrity.tabSwitches' : 'integrity.fullscreenExits';
  const updated = await ExamAttempt.findOneAndUpdate(
    { _id: attempt._id, status: 'in_progress' },
    { $inc: { [field]: 1 }, $push: { 'integrity.events': { $each: [{ type, at: new Date(now) }], $slice: -50 } } },
    { new: true }
  );
  if (!updated) return { recorded: false, status: 'submitted' };
  const total = (updated.integrity?.tabSwitches || 0) + (updated.integrity?.fullscreenExits || 0);
  const max = updated.config?.maxTabSwitches || 0;
  if (max > 0 && total > max) {
    await ExamAttempt.updateOne({ _id: updated._id }, { $set: { 'integrity.endedEarly': true } });
    const done = await finalize(await ExamAttempt.findById(updated._id), 'auto_submitted', now);
    return { recorded: true, total, max, endedEarly: true, attempt: examState(done, await examQuestions(done), now) };
  }
  return { recorded: true, total, max, remaining: max > 0 ? max - total : null };
}

export function scoreExam(config, questions, answers) {
  const perCategory = {};
  let correct = 0;
  let wrong = 0;
  questions.forEach((q, i) => {
    const sel = answers[i]?.selected ?? -1;
    const pc = (perCategory[q.category] ??= { correct: 0, wrong: 0, unanswered: 0, total: 0 });
    pc.total++;
    if (sel < 0) pc.unanswered++;
    else if (sel === q.answer) {
      correct++;
      pc.correct++;
    } else {
      wrong++;
      pc.wrong++;
    }
  });
  const unanswered = questions.length - correct - wrong;
  const maxScore = round2(questions.length * config.marksPerCorrect);
  const score = round2(Math.max(0, correct * config.marksPerCorrect - wrong * config.negativeMark));
  const percent = maxScore ? Math.round((score / maxScore) * 1000) / 10 : 0;
  return { score, maxScore, percent, correct, wrong, unanswered, passed: percent >= config.passPercent, perCategory };
}

async function finalize(attempt, status, now) {
  const questions = await examQuestions(attempt);
  const result = scoreExam(attempt.config, questions, attempt.answers);
  const updated = await ExamAttempt.findOneAndUpdate(
    { _id: attempt._id, status: 'in_progress' },
    { $set: { status, submittedAt: new Date(now), result } },
    { new: true }
  );
  if (!updated) return ExamAttempt.findById(attempt._id); // someone else finalized it
  safely(award)(attempt.userId, {
    amount: 25 + Math.round(result.percent / 4) + (result.passed ? 20 : 0),
    reason: 'exam',
    refId: attempt._id,
    statDelta: { exams: 1, examPasses: result.passed ? 1 : 0 },
    now,
  });
  return updated;
}

async function autoSubmitIfExpired(attempt, now = Date.now()) {
  if (attempt.status === 'in_progress' && now > attempt.deadline.getTime() + GRACE_SEC * 1000) {
    return finalize(attempt, 'auto_submitted', now);
  }
  return attempt;
}

export async function submitExam({ userId, attemptId, now = Date.now() }) {
  const attempt = await loadOwnAttempt(userId, attemptId);
  if (attempt.status !== 'in_progress') return examState(attempt, await examQuestions(attempt), now); // idempotent
  const late = now > attempt.deadline.getTime() + GRACE_SEC * 1000;
  const done = await finalize(attempt, late ? 'auto_submitted' : 'submitted', now);
  return examState(done, await examQuestions(done), now);
}

/** Background: finalize every exam whose time ran out (users who closed the tab). */
export async function sweepExpiredExams(now = Date.now()) {
  const due = await ExamAttempt.find({ status: 'in_progress', deadline: { $lt: new Date(now - GRACE_SEC * 1000) } }).limit(50);
  for (const a of due) await finalize(a, 'auto_submitted', now);
  return due.length;
}

export async function examHistory(userId) {
  const rows = await ExamAttempt.find({ userId, status: { $ne: 'in_progress' } }).sort({ submittedAt: -1 }).limit(30).lean();
  return rows.map((r) => ({ id: r._id, title: r.config.title, status: r.status, result: r.result, submittedAt: r.submittedAt }));
}

// ------------------------------------------------------------- analytics

/**
 * Accuracy per category and topic across practice and exams, the weakest
 * topics, and concrete recommendations.
 */
export async function assessmentAnalytics(userId) {
  const uid = new mongoose.Types.ObjectId(String(userId));
  const [practices, exams] = await Promise.all([
    QuizAttempt.find({ userId: uid, status: 'submitted' }).sort({ createdAt: -1 }).limit(100).lean(),
    ExamAttempt.find({ userId: uid, status: { $ne: 'in_progress' } }).sort({ submittedAt: -1 }).limit(50).lean(),
  ]);

  const tally = new Map(); // `${category}|${topic}` -> { attempted, correct }
  const ids = [...new Set([...practices.flatMap((p) => p.questionIds), ...exams.flatMap((e) => e.questionIds.map(String))])];
  const qs = await loadQuestions(ids);
  const byId = new Map(qs.flatMap((q) => [[String(q._id), q], [q.key, q]]));
  const count = (qid, given) => {
    const q = byId.get(String(qid));
    if (!q || given < 0) return;
    const k = `${q.category}|${q.topic}`;
    const t = tally.get(k) || { category: q.category, topic: q.topic, attempted: 0, correct: 0 };
    t.attempted++;
    if (given === q.answer) t.correct++;
    tally.set(k, t);
  };
  practices.forEach((p) => p.questionIds.forEach((id, i) => count(id, p.answers?.[i] ?? -1)));
  exams.forEach((e) => e.questionIds.forEach((id, i) => count(id, e.answers?.[i]?.selected ?? -1)));

  const topics = [...tally.values()].map((t) => ({ ...t, accuracy: Math.round((t.correct / t.attempted) * 100) }));
  const categories = {};
  for (const t of topics) {
    const c = (categories[t.category] ??= { attempted: 0, correct: 0 });
    c.attempted += t.attempted;
    c.correct += t.correct;
  }
  for (const c of Object.values(categories)) c.accuracy = Math.round((c.correct / c.attempted) * 100);

  const weakest = topics.filter((t) => t.attempted >= 2).sort((a, b) => a.accuracy - b.accuracy).slice(0, 3);
  const recommendations = weakest
    .filter((t) => t.accuracy < 75)
    .map((t) => ({ type: 'topic', category: t.category, topic: t.topic, text: `Practise “${t.topic}” — ${t.accuracy}% accuracy so far.` }));
  const allCats = await activeCategoryKeys();
  const untried = allCats.filter((c) => !categories[c]);
  if (untried.length) recommendations.push({ type: 'category', category: untried[0], text: `You haven’t tried ${untried[0].replace('_', ' ')} yet.` });
  if (!exams.length) recommendations.push({ type: 'exam', text: 'Take a full mock exam to see how you do under time pressure.' });

  return {
    practiceCount: practices.length,
    examCount: exams.length,
    examTrend: exams.slice(0, 10).reverse().map((e) => ({ title: e.config.title, percent: e.result?.percent ?? 0, passed: e.result?.passed, at: e.submittedAt })),
    averageExamPercent: exams.length ? Math.round(exams.reduce((a, e) => a + (e.result?.percent ?? 0), 0) / exams.length) : null,
    categories,
    topics: topics.sort((a, b) => b.attempted - a.attempted),
    weakest,
    recommendations: recommendations.slice(0, 4),
  };
}

let sweeper = null;
export function startExamSweeper(intervalMs = 10_000) {
  if (sweeper) return;
  sweeper = setInterval(() => sweepExpiredExams().catch((e) => console.error('[exams] sweep failed:', e?.message || e)), intervalMs);
  sweeper.unref?.();
}
