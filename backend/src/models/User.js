import mongoose from 'mongoose';

export const AVATAR_COLORS = ['amber', 'ember', 'sage', 'stone', 'peach', 'olive'];

const UserSchema = new mongoose.Schema(
  {
    fullName: { type: String, trim: true, default: '' },
    username: { type: String, required: true, unique: true, index: true },
    email: { type: String, required: true, unique: true, index: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },

    // Profile
    bio: { type: String, trim: true, maxlength: 280, default: '' },
    avatarColor: { type: String, enum: AVATAR_COLORS, default: 'amber' },
    targetRole: { type: String, trim: true, maxlength: 60, default: '' }, // career goal, used by Career Readiness

    // Account & privacy
    emailVerified: { type: Boolean, default: false },
    emailVerifyTokenHash: { type: String, default: null, select: false },
    emailVerifyExpires: { type: Date, default: null, select: false },
    resetTokenHash: { type: String, default: null, select: false },
    resetTokenExpires: { type: Date, default: null, select: false },
    tokenVersion: { type: Number, default: 0 }, // bump to sign out every session
    termsAcceptedAt: { type: Date, default: null },

    // Progress (see services/progress.js). All defaulted: old users start at zero.
    xp: { type: Number, default: 0, min: 0 },
    elo: { type: Number, default: 1200 }, // Human vs Human rating
    streak: {
      current: { type: Number, default: 0 },
      best: { type: Number, default: 0 },
      lastDay: { type: String, default: null }, // 'YYYY-MM-DD' (UTC) of the last active day
    },
    badges: { type: [{ key: String, earnedAt: Date, _id: false }], default: [] },
    stats: {
      aiDebates: { type: Number, default: 0 },
      aiWins: { type: Number, default: 0 },
      hvhDebates: { type: Number, default: 0 },
      hvhWins: { type: Number, default: 0 },
      quizzes: { type: Number, default: 0 },
      perfectQuizzes: { type: Number, default: 0 },
      interviews: { type: Number, default: 0 },
      exams: { type: Number, default: 0 },
      examPasses: { type: Number, default: 0 },
      dailyChallenges: { type: Number, default: 0 },
      codingSolved: { type: Number, default: 0 },
      bestOverall: { type: Number, default: 0 },
    },
    // Sign-in with Google / Microsoft (services/oauth.js): provider + stable subject id
    oauth: { type: [{ provider: String, sub: String, linkedAt: Date, _id: false }], default: [] },
    // Proctoring: set after repeated violations (services/proctor.js); admins can clear it
    proctor: {
      blockedAt: { type: Date, default: null },
      blockedReason: { type: String, default: '' },
    },
  },
  { timestamps: true }
);

UserSchema.index({ 'oauth.provider': 1, 'oauth.sub': 1 }, { sparse: true });
export const User = mongoose.model('User', UserSchema);
