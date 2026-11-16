import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { Debate } from '../models/Debate.js';

export const leaderboardRouter = Router();

// A single lucky debate shouldn't top the table: players need this many
// completed, scored debates to be ranked.
export const MIN_RANKED_DEBATES = 3;
const MAX_ROWS = 50;

// One aggregation over completed debates instead of one query per user.
leaderboardRouter.get('/', asyncHandler(async (_req, res) => {
  const [result] = await Debate.aggregate([
    { $match: { completedAt: { $ne: null }, 'score.overall': { $type: 'number' } } },
    {
      $group: {
        _id: '$userId',
        totalDebates: { $sum: 1 },
        wins: { $sum: { $cond: [{ $eq: ['$winner', 'user'] }, 1, 0] } },
        draws: { $sum: { $cond: [{ $eq: ['$winner', 'draw'] }, 1, 0] } },
        averageScore: { $avg: '$score.overall' },
        bestScore: { $max: '$score.overall' },
        lastDebateAt: { $max: '$completedAt' },
      },
    },
    {
      $facet: {
        ranked: [
          { $match: { totalDebates: { $gte: MIN_RANKED_DEBATES } } },
          { $sort: { averageScore: -1, wins: -1, totalDebates: -1, lastDebateAt: 1 } },
          { $limit: MAX_ROWS },
          { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user', pipeline: [{ $project: { username: 1 } }] } },
          { $unwind: '$user' }, // drops players whose account was deleted
        ],
        unranked: [{ $match: { totalDebates: { $lt: MIN_RANKED_DEBATES } } }, { $count: 'n' }],
      },
    },
  ]);

  const leaderboard = (result?.ranked || []).map((r) => ({
    userId: r._id,
    username: r.user.username,
    totalDebates: r.totalDebates,
    wins: r.wins,
    draws: r.draws,
    winRate: r.totalDebates ? (r.wins / r.totalDebates) * 100 : 0,
    averageScore: Math.round(r.averageScore * 10) / 10,
    bestScore: r.bestScore,
  }));

  res.json({
    leaderboard,
    minDebates: MIN_RANKED_DEBATES,
    unrankedPlayers: result?.unranked?.[0]?.n || 0,
  });
}));
