import mongoose from 'mongoose';

// Aptitude quiz attempt. Question ids are stored; answers stay server-side.
const QuizAttemptSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    category: { type: String, default: 'mixed' },
    // Practice mode: topic | random | timed | daily (older attempts: 'timed')
    mode: { type: String, enum: ['topic', 'random', 'timed', 'daily'], default: 'timed' },
    topic: { type: String, default: null },
    difficulty: { type: String, default: null },
    dailyKey: { type: String, default: null }, // 'YYYY-MM-DD' for daily challenges
    questionIds: { type: [String], required: true }, // Question _id strings (or legacy keys)
    answers: { type: [Number], default: [] }, // -1 = unanswered
    correct: { type: Number, default: null },
    total: { type: Number, required: true },
    timeLimitSec: { type: Number, default: null }, // null = untimed practice
    status: { type: String, enum: ['in_progress', 'submitted', 'expired'], default: 'in_progress' },
    submittedAt: { type: Date, default: null },
    durationSec: { type: Number, default: null },
  },
  { timestamps: true }
);
// One daily challenge per user per day
QuizAttemptSchema.index({ userId: 1, dailyKey: 1 }, { unique: true, partialFilterExpression: { dailyKey: { $type: 'string' } } });
export const QuizAttempt = mongoose.model('QuizAttempt', QuizAttemptSchema);

// Mock interview session.
const InterviewSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    role: { type: String, required: true },
    roleName: { type: String, default: '' },
    category: { type: String, default: 'mixed' },
    templateId: { type: mongoose.Schema.Types.ObjectId, ref: 'InterviewTemplate', default: null },
    resumeText: { type: String, default: '', maxlength: 6000 },
    questions: { type: [String], required: true },
    // Parallel to questions: 'base' | 'followup' | 'resume'
    kinds: { type: [String], default: [] },
    plannedBase: { type: Number, default: 5 }, // base + resume questions planned (follow-ups are extra)
    followUpsUsed: { type: Number, default: 0 },
    answers: { type: [String], default: [] },
    status: { type: String, enum: ['in_progress', 'evaluating', 'completed'], default: 'in_progress' },
    scores: {
      relevance: Number,
      structure: Number,
      clarity: Number,
      depth: Number,
      overall: Number,
    },
    feedback: {
      summary: { type: String, default: '' },
      strengths: { type: [String], default: [] },
      improvements: { type: [String], default: [] },
      perQuestion: { type: [{ index: Number, comment: String, score: Number, _id: false }], default: [] },
    },
    judgeSource: { type: String, enum: ['gemini', 'heuristic', null], default: null },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);
export const Interview = mongoose.model('Interview', InterviewSchema);

// AI vs AI exhibition debate (spectator entertainment + learning by example).
const ExhibitionSchema = new mongoose.Schema(
  {
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    topicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Topic', required: true },
    topicTitle: { type: String, required: true },
    topicDescription: { type: String, default: '' },
    maxRounds: { type: Number, min: 1, max: 4, default: 3 },
    turns: { type: [{ roundNumber: Number, side: String, text: String, source: String, _id: false }], default: [] },
    status: { type: String, enum: ['generating', 'judging', 'completed', 'failed'], default: 'generating' },
    scores: { for: mongoose.Schema.Types.Mixed, against: mongoose.Schema.Types.Mixed },
    winner: { type: String, default: null },
    judge: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: true }
);
export const Exhibition = mongoose.model('Exhibition', ExhibitionSchema);

// In-app invitation to a Human vs Human room.
const InviteSchema = new mongoose.Schema(
  {
    fromUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    fromName: { type: String, required: true },
    toUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    roomCode: { type: String, required: true },
    topicTitle: { type: String, default: '' },
    status: { type: String, enum: ['pending', 'accepted', 'declined', 'expired'], default: 'pending', index: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);
InviteSchema.index({ toUserId: 1, roomCode: 1 }, { unique: true });
export const Invite = mongoose.model('Invite', InviteSchema);
