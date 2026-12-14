// Personal-data export and account deletion (right of access / erasure).
import mongoose from 'mongoose';
import { ProctorEvent } from '../models/ProctorEvent.js';
import { User } from '../models/User.js';
import { Debate } from '../models/Debate.js';
import { Room } from '../models/Room.js';
import { QuizAttempt, Interview, Exhibition, Invite } from '../models/Practice.js';
import { ExamAttempt } from '../models/Assessment.js';
import { CodeSubmission } from '../models/Coding.js';
import { StudyPlan } from '../models/StudyPlan.js';
import { XpEvent } from '../models/XpEvent.js';
import { AiUsage } from '../middleware/aiQuota.js';

const PRIVATE_USER_FIELDS = '-passwordHash -emailVerifyTokenHash -emailVerifyExpires -resetTokenHash -resetTokenExpires -tokenVersion -__v';

/** Everything stored about the user, as plain JSON. */
export async function exportUserData(userId) {
  const uid = new mongoose.Types.ObjectId(String(userId));
  const [user, debates, rooms, practice, exams, interviews, exhibitions, code, plan, xp, invites] = await Promise.all([
    User.findById(uid).select(PRIVATE_USER_FIELDS).lean(),
    Debate.find({ userId: uid }).lean(),
    Room.find({ $or: [{ hostId: uid }, { guestId: uid }] }).lean(),
    QuizAttempt.find({ userId: uid }).lean(),
    ExamAttempt.find({ userId: uid }).lean(),
    Interview.find({ userId: uid }).lean(),
    Exhibition.find({ createdBy: uid }).lean(),
    CodeSubmission.find({ userId: uid }).lean(),
    StudyPlan.findOne({ userId: uid }).lean(),
    XpEvent.find({ userId: uid }).lean(),
    Invite.find({ $or: [{ fromUserId: uid }, { toUserId: uid }] }).lean(),
  ]);
  return {
    exportedAt: new Date().toISOString(),
    note: 'All personal data AI Debate Arena stores about your account.',
    account: user,
    debatesVsAi: debates,
    liveDebateRooms: rooms,
    aptitudePractice: practice,
    mockExams: exams,
    mockInterviews: interviews,
    aiExhibitions: exhibitions,
    codeSubmissions: code,
    studyPlan: plan,
    xpHistory: xp,
    invites,
  };
}

/**
 * Deletes the account and the user's own data. Live debate rooms are shared
 * with another person, so the user is removed from them and named
 * "Deleted user" instead of deleting the other player's history.
 */
export async function deleteUserAccount(userId) {
  const uid = new mongoose.Types.ObjectId(String(userId));
  const results = await Promise.all([
    Debate.deleteMany({ userId: uid }),
    QuizAttempt.deleteMany({ userId: uid }),
    ExamAttempt.deleteMany({ userId: uid }),
    Interview.deleteMany({ userId: uid }),
    Exhibition.deleteMany({ createdBy: uid }),
    CodeSubmission.deleteMany({ userId: uid }),
    StudyPlan.deleteMany({ userId: uid }),
    XpEvent.deleteMany({ userId: uid }),
    ProctorEvent.deleteMany({ userId: uid }),
    AiUsage.deleteMany({ userId: uid }),
    Invite.deleteMany({ $or: [{ fromUserId: uid }, { toUserId: uid }] }),
    Room.updateMany({ hostId: uid }, { $set: { hostName: 'Deleted user' } }),
    Room.updateMany({ guestId: uid }, { $set: { guestId: null, guestName: 'Deleted user' } }),
  ]);
  await User.deleteOne({ _id: uid });
  return { removed: results.slice(0, 10).reduce((a, r) => a + (r.deletedCount || 0), 0) };
}
