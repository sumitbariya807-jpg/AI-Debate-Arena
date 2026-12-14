// Admin view of one user: profile, progress and everything they've done,
// plus block / unblock and account deletion.
import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { Debate } from '../models/Debate.js';
import { Room } from '../models/Room.js';
import { QuizAttempt, Interview } from '../models/Practice.js';
import { ExamAttempt } from '../models/Assessment.js';
import { CodeSubmission } from '../models/Coding.js';
import { ProctorEvent, PROCTOR_VIOLATIONS } from '../models/ProctorEvent.js';
import { EngineError } from './debateEngine.js';
import { deleteUserAccount } from './account.js';

const SAFE_FIELDS = 'username email fullName role bio targetRole emailVerified xp elo streak badges stats proctor createdAt updatedAt';
const LIMIT = 15;

export async function userOverview(userId) {
  const uid = new mongoose.Types.ObjectId(String(userId));
  const user = await User.findById(uid).select(SAFE_FIELDS).lean();
  if (!user) throw new EngineError('NOT_FOUND', 'User not found', 404);

  const [debates, rooms, quizzes, exams, interviews, code, violations, counts] = await Promise.all([
    Debate.find({ userId: uid }).sort({ createdAt: -1 }).limit(LIMIT).populate('topicId', 'title').select('topicId userPosition status winner score maxRounds createdAt completedAt').lean(),
    Room.find({ $or: [{ hostId: uid }, { guestId: uid }] }).sort({ createdAt: -1 }).limit(LIMIT).select('code topicTitle status winner hostId guestId hostName guestName createdAt completedAt').lean(),
    QuizAttempt.find({ userId: uid }).sort({ createdAt: -1 }).limit(LIMIT).select('mode category correct total status createdAt').lean(),
    ExamAttempt.find({ userId: uid }).sort({ createdAt: -1 }).limit(LIMIT).select('config.title status result.score result.maxScore result.percent result.passed integrity createdAt').lean(),
    Interview.find({ userId: uid }).sort({ createdAt: -1 }).limit(LIMIT).select('roleName role category status scores createdAt').lean(),
    CodeSubmission.find({ userId: uid }).sort({ createdAt: -1 }).limit(LIMIT).populate('problemId', 'title slug').select('problemId language status passed total createdAt').lean(),
    ProctorEvent.find({ userId: uid, type: { $in: PROCTOR_VIOLATIONS } }).sort({ createdAt: -1 }).limit(LIMIT).select('kind type strike createdAt').lean(),
    Promise.all([
      Debate.countDocuments({ userId: uid }),
      Room.countDocuments({ $or: [{ hostId: uid }, { guestId: uid }] }),
      QuizAttempt.countDocuments({ userId: uid }),
      ExamAttempt.countDocuments({ userId: uid }),
      Interview.countDocuments({ userId: uid }),
      CodeSubmission.countDocuments({ userId: uid }),
    ]),
  ]);

  const side = (r) => (String(r.hostId) === String(uid) ? 'host' : 'guest');
  return {
    user: { ...user, blocked: Boolean(user.proctor?.blockedAt) },
    totals: { debates: counts[0], liveDebates: counts[1], quizzes: counts[2], exams: counts[3], interviews: counts[4], codeSubmissions: counts[5] },
    debates: debates.map((d) => ({ id: d._id, topic: d.topicId?.title || '(deleted topic)', side: d.userPosition, status: d.status, winner: d.winner, overall: d.score?.overall ?? null, at: d.completedAt || d.createdAt })),
    liveDebates: rooms.map((r) => ({ code: r.code, topic: r.topicTitle, status: r.status, winner: r.winner, opponent: side(r) === 'host' ? r.guestName || '—' : r.hostName, at: r.completedAt || r.createdAt })),
    quizzes: quizzes.map((q) => ({ id: q._id, mode: q.mode, category: q.category, correct: q.correct, total: q.total, status: q.status, at: q.createdAt })),
    exams: exams.map((e) => ({ id: e._id, title: e.config?.title, status: e.status, score: e.result?.score ?? null, maxScore: e.result?.maxScore ?? null, percent: e.result?.percent ?? null, passed: e.result?.passed ?? null, tabSwitches: e.integrity?.tabSwitches || 0, at: e.createdAt })),
    interviews: interviews.map((i) => ({ id: i._id, role: i.roleName || i.role, category: i.category, status: i.status, overall: i.scores?.overall ?? null, at: i.createdAt })),
    code: code.map((c) => ({ id: c._id, problem: c.problemId?.title || '(deleted problem)', language: c.language, status: c.status, passed: c.passed, total: c.total, at: c.createdAt })),
    violations: violations.map((v) => ({ kind: v.kind, type: v.type, strike: v.strike, at: v.createdAt })),
  };
}

export async function blockUser(userId, reason, adminId) {
  if (String(userId) === String(adminId)) throw new EngineError('INVALID', 'You cannot block your own account');
  const r = await User.updateOne(
    { _id: userId },
    { $set: { 'proctor.blockedAt': new Date(), 'proctor.blockedReason': String(reason || 'Blocked by an administrator').slice(0, 200) } }
  );
  if (!r.matchedCount) throw new EngineError('NOT_FOUND', 'User not found', 404);
  return { ok: true };
}

export async function adminDeleteUser(userId, adminId) {
  if (String(userId) === String(adminId)) throw new EngineError('INVALID', 'You cannot delete your own account here. Use Profile → Delete account.');
  const u = await User.findById(userId).select('role').lean();
  if (!u) throw new EngineError('NOT_FOUND', 'User not found', 404);
  if (u.role === 'admin') throw new EngineError('INVALID', 'Remove admin rights from this account before deleting it.');
  return deleteUserAccount(userId);
}

/** Platform-wide totals for the admin dashboard. */
export async function platformActivity() {
  const dayAgo = new Date(Date.now() - 86_400_000);
  const weekAgo = new Date(Date.now() - 7 * 86_400_000);
  const [interviews, exams, examPasses, quizzes, codeSubmissions, codeAccepted, liveDebates, blockedUsers, newUsersWeek, activeToday] = await Promise.all([
    Interview.countDocuments({ status: 'completed' }),
    ExamAttempt.countDocuments({ status: { $ne: 'in_progress' } }),
    ExamAttempt.countDocuments({ 'result.passed': true }),
    QuizAttempt.countDocuments({ status: 'submitted' }),
    CodeSubmission.countDocuments({}),
    CodeSubmission.countDocuments({ status: 'accepted' }),
    Room.countDocuments({ status: 'completed' }),
    User.countDocuments({ 'proctor.blockedAt': { $ne: null } }),
    User.countDocuments({ createdAt: { $gte: weekAgo } }),
    User.countDocuments({ updatedAt: { $gte: dayAgo } }),
  ]);
  return { interviews, exams, examPasses, quizzes, codeSubmissions, codeAccepted, liveDebates, blockedUsers, newUsersWeek, activeToday };
}
