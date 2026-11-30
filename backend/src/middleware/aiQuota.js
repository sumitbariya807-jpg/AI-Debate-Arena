// Daily cap on AI-backed requests per user (AI_DAILY_LIMIT, default 150), so
// one account can't run up the Gemini bill. Counts are stored in MongoDB, so
// the cap holds across restarts and multiple backend instances. Admins are
// exempt. Usage documents expire on their own after 3 days.
import mongoose from 'mongoose';

const usageSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, required: true },
  day: { type: String, required: true }, // YYYY-MM-DD (UTC)
  count: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true },
});
usageSchema.index({ userId: 1, day: 1 }, { unique: true });
usageSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const AiUsage = mongoose.model('AiUsage', usageSchema);

export const dailyAiLimit = () => Number(process.env.AI_DAILY_LIMIT) || 150;

export async function aiQuota(req, res, next) {
  try {
    // Admins are exempt; without a database (unit tests) there's nothing to count
    if (!req.user || req.user.role === 'admin' || mongoose.connection.readyState !== 1) return next();
    const day = new Date().toISOString().slice(0, 10);
    const doc = await AiUsage.findOneAndUpdate(
      { userId: req.user.sub, day },
      { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(Date.now() + 3 * 86_400_000) } },
      { upsert: true, new: true }
    ).lean();
    const limit = dailyAiLimit();
    res.set('X-AI-Quota-Remaining', String(Math.max(0, limit - doc.count)));
    if (doc.count > limit) {
      return res.status(429).json({ error: `You’ve used today’s ${limit} AI requests. They reset at midnight UTC — practice sets, exams and coding still work.`, code: 'AI_QUOTA' });
    }
    return next();
  } catch (err) {
    return next(err);
  }
}

export async function aiUsageToday(userId) {
  const doc = await AiUsage.findOne({ userId, day: new Date().toISOString().slice(0, 10) }).lean();
  return { used: doc?.count || 0, limit: dailyAiLimit() };
}
