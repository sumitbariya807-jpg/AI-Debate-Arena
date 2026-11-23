// Practice zone (aptitude, interviews), AI vs AI exhibitions, Debate DNA and
// career readiness.
import { codingSummary } from './coding.js';
import mongoose from 'mongoose';
import { QuizAttempt, Interview, Exhibition } from '../models/Practice.js';
import { ExamAttempt } from '../models/Assessment.js';
import { assessmentAnalytics } from './assessments.js';
import { Debate } from '../models/Debate.js';
import { Room } from '../models/Room.js';
import { Topic } from '../models/Topic.js';
import { User } from '../models/User.js';
import { EngineError } from './debateEngine.js';
import { generateExhibitionTurn } from './ai/practiceAi.js';
import { judgeRoom } from './ai/roomJudge.js';
import { isValidObjectId } from '../middleware/validateObjectId.js';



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
  const [user, dna, practices, exams, interviews, analytics, coding] = await Promise.all([
    User.findById(userId).lean(),
    debateDna(userId),
    QuizAttempt.find({ userId, status: 'submitted' }).sort({ createdAt: -1 }).limit(15).lean(),
    ExamAttempt.find({ userId, status: { $ne: 'in_progress' } }).sort({ submittedAt: -1 }).limit(10).lean(),
    Interview.find({ userId, status: 'completed' }).sort({ createdAt: -1 }).limit(5).lean(),
    assessmentAnalytics(userId),
    codingSummary(userId),
  ]);
  const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const communication = dna.averages ? avg(CRITERIA.map((c) => dna.averages[c]).filter((v) => v !== null)) * 10 : null;
  const practicePct = avg(practices.map((q) => (q.correct / q.total) * 100));
  const examPct = avg(exams.map((e) => e.result?.percent ?? 0));
  // Exams count double: they're timed, mixed and negatively marked
  const aptitude = practicePct === null && examPct === null ? null : examPct === null ? practicePct : practicePct === null ? examPct : (practicePct + 2 * examPct) / 3;
  const interview = interviews.length ? avg(interviews.map((i) => (i.scores?.overall ?? 0) * 10)) : null;
  const consistency = Math.min(100, ((user?.streak?.current || 0) / 7) * 100);

  const parts = [
    { key: 'communication', label: 'Communication (debates)', value: communication, weight: 0.3 },
    { key: 'aptitude', label: 'Aptitude & exams', value: aptitude, weight: 0.3 },
    { key: 'interview', label: 'Interview skills', value: interview, weight: 0.3 },
    { key: 'consistency', label: 'Consistency (streak)', value: consistency, weight: 0.1 },
  ];
  const known = parts.filter((p) => p.value !== null);
  const score = known.length ? Math.round(known.reduce((a, p) => a + p.value * p.weight, 0) / known.reduce((a, p) => a + p.weight, 0)) : 0;
  const nextSteps = [];
  if (communication === null) nextSteps.push({ text: 'Finish a debate to measure your communication.', to: '/topics' });
  if (aptitude === null) nextSteps.push({ text: 'Do an aptitude practice set or the daily challenge.', to: '/practice/aptitude' });
  if (!exams.length) nextSteps.push({ text: 'Take a full mock exam under time pressure.', to: '/practice/exams' });
  if (interview === null) nextSteps.push({ text: `Try a mock interview${user?.targetRole ? ` for ${user.targetRole}` : ''}.`, to: '/practice/interview' });
  for (const r of analytics.recommendations.filter((x) => x.type === 'topic').slice(0, 2)) nextSteps.push({ text: r.text, to: '/practice/aptitude' });
  const weakest = known.filter((p) => p.key !== 'consistency').sort((a, b) => a.value - b.value)[0];
  if (weakest && weakest.value < 70) {
    const to = { communication: '/topics', aptitude: '/practice/aptitude', interview: '/practice/interview' }[weakest.key];
    nextSteps.push({ text: `Your weakest area is ${weakest.label.toLowerCase()}. A few more sessions there will move your score most.`, to });
  }
  if (coding.totalProblems && !coding.solved) nextSteps.push({ text: 'Solve your first coding problem.', to: '/practice/coding' });
  if ((user?.streak?.current || 0) < 3) nextSteps.push({ text: 'Practise on 3 days in a row to build a streak.', to: '/practice' });

  return {
    score,
    coverage: known.length / parts.length,
    parts: parts.map((p) => ({ ...p, value: p.value === null ? null : Math.round(p.value) })),
    targetRole: user?.targetRole || '',
    examsTaken: exams.length,
    examPassRate: exams.length ? Math.round((exams.filter((e) => e.result?.passed).length / exams.length) * 100) : null,
    aptitudeByCategory: analytics.categories,
    coding,
    nextSteps: nextSteps.slice(0, 5),
    band: score >= 80 ? 'Interview-ready' : score >= 60 ? 'Getting there' : score >= 40 ? 'Building foundations' : 'Just starting',
  };
}
