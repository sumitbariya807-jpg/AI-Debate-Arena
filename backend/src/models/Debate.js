import mongoose from 'mongoose';

export const POSITIONS = ['for', 'against'];
export const DEBATE_STATUSES = ['active', 'completed', 'abandoned'];
export const ROUND_LIMITS = { min: 1, max: 5, default: 3 };
export const ROUND_TIME_LIMITS_SEC = { min: 30, max: 600, default: 120 };

// The five judged criteria (0–10 each). Older debates have no `rebuttal`.
export const CRITERIA = ['logic', 'factAccuracy', 'persuasiveness', 'communication', 'rebuttal'];

const ScoreSchema = new mongoose.Schema(
  {
    logic: { type: Number, min: 0, max: 10 },
    factAccuracy: { type: Number, min: 0, max: 10 },
    persuasiveness: { type: Number, min: 0, max: 10 },
    communication: { type: Number, min: 0, max: 10 },
    rebuttal: { type: Number, min: 0, max: 10 },
    overall: { type: Number, min: 0, max: 10 },
  },
  { _id: false }
);

const JudgeSchema = new mongoose.Schema(
  {
    // 'gemini' = AI judge; 'heuristic' = deterministic fallback (text-pattern scoring)
    source: { type: String, enum: ['gemini', 'heuristic'], required: true },
    model: { type: String, default: null },
    // Why the heuristic was used (e.g. not_configured, timeout, invalid_output)
    fallbackReason: { type: String, default: null },
    summary: { type: String, default: '' },
    strengths: { type: [String], default: [] },
    improvements: { type: [String], default: [] },
    roundFeedback: {
      type: [{ roundNumber: Number, comment: String, _id: false }],
      default: [],
    },
    judgedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const RoundSchema = new mongoose.Schema(
  {
    roundNumber: { type: Number, required: true },
    // Empty when the user ran out of time (timedOut: true)
    userArgument: { type: String, default: '' },
    aiResponse: { type: String, required: true },
    // Where the AI text came from: real model, or the offline fallback
    aiSource: { type: String, enum: ['gemini', 'mock'], default: 'mock' },
    timedOut: { type: Boolean, default: false },
    submittedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

// All fields added for the server-side engine have defaults, so debates
// created before this change still load and validate.
const DebateSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    topicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Topic', required: true, index: true },

    userPosition: { type: String, enum: POSITIONS, default: 'for' },
    aiPosition: { type: String, enum: POSITIONS, default: 'against' },

    status: { type: String, enum: DEBATE_STATUSES, default: 'active', index: true },
    maxRounds: { type: Number, min: ROUND_LIMITS.min, max: ROUND_LIMITS.max, default: ROUND_LIMITS.default },
    roundTimeLimitSec: {
      type: Number,
      min: ROUND_TIME_LIMITS_SEC.min,
      max: ROUND_TIME_LIMITS_SEC.max,
      default: ROUND_TIME_LIMITS_SEC.default,
    },
    // Server-side clock for the current round; reset after each AI reply
    currentRoundStartedAt: { type: Date, default: Date.now },

    rounds: { type: [RoundSchema], default: [] },

    // Stored judge result. `score` is the user's scorecard (used by the
    // dashboard and leaderboard); `aiScore` is the AI opponent's.
    score: { type: ScoreSchema, default: null },
    aiScore: { type: ScoreSchema, default: null },
    winner: { type: String, enum: ['user', 'ai', 'draw'], default: null },
    judge: { type: JudgeSchema, default: null },

    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export function oppositePosition(position) {
  return position === 'against' ? 'for' : 'against';
}

// Deadline for the current round, as computed by the server.
export function roundDeadline(debate) {
  const started = new Date(debate.currentRoundStartedAt || debate.createdAt || Date.now()).getTime();
  return new Date(started + (debate.roundTimeLimitSec || ROUND_TIME_LIMITS_SEC.default) * 1000);
}

// Older debates have no status field; derive it from completedAt.
export function effectiveStatus(debate) {
  if (debate.completedAt) return 'completed';
  return debate.status || 'active';
}

export const Debate = mongoose.model('Debate', DebateSchema);
