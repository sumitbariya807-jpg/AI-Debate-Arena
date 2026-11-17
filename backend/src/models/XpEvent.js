import mongoose from 'mongoose';

// One row per XP award, so leaderboards can be computed for any period
// (this week, this month) with a simple aggregation.
const XpEventSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    amount: { type: Number, required: true },
    reason: { type: String, required: true }, // ai_debate | hvh_debate | quiz | interview | badge
    refId: { type: String, default: null }, // debate/room/quiz/interview id; unique per reason to prevent double awards
  },
  { timestamps: true }
);

XpEventSchema.index({ createdAt: -1 });
XpEventSchema.index({ reason: 1, refId: 1, userId: 1 }, { unique: true, partialFilterExpression: { refId: { $type: 'string' } } });

export const XpEvent = mongoose.model('XpEvent', XpEventSchema);
