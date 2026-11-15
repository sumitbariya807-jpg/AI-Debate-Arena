import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { User } from '../models/User.js';
import { Debate } from '../models/Debate.js';

export const leaderboardRouter = Router();

leaderboardRouter.get('/', asyncHandler(async (_req, res) => {
  // Derived leaderboard from debates (simple + performant enough for MVP)
  const users = await User.find({}).select('_id username');

  const rows = await Promise.all(users.map(async (u) => {
    const debates = await Debate.find({ userId: u._id, completedAt: { $ne: null } });
    const total = debates.length;
    const wins = debates.filter((d) => d.winner === 'user').length;
    const avgScore = total
      ? debates.reduce((acc, d) => acc + (d.score?.overall ?? 0), 0) / total
      : 0;

    return {
      userId: u._id,
      username: u.username,
      totalDebates: total,
      wins,
      winRate: total ? (wins / total) * 100 : 0,
      averageScore: avgScore
    };
  }));

  rows.sort((a, b) => b.averageScore - a.averageScore);
  res.json({ leaderboard: rows.slice(0, 50) });
}));

