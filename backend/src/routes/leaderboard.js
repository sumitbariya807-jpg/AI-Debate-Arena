import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { Debate } from '../models/Debate.js';
import { User } from '../models/User.js';
import { XpEvent } from '../models/XpEvent.js';
import { levelFromXp, leagueFor } from '../services/progress.js';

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

// XP earned in a period: ?period=week|month (rolling 7 / 30 days)
leaderboardRouter.get('/xp', asyncHandler(async (req, res) => {
  const days = req.query.period === 'month' ? 30 : 7;
  const since = new Date(Date.now() - days * 86_400_000);
  const rows = await XpEvent.aggregate([
    { $match: { createdAt: { $gte: since } } },
    { $group: { _id: '$userId', xp: { $sum: '$amount' } } },
    { $sort: { xp: -1 } },
    { $limit: MAX_ROWS },
    { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user', pipeline: [{ $project: { username: 1, xp: 1, avatarColor: 1 } }] } },
    { $unwind: '$user' },
  ]);
  res.json({
    period: days === 30 ? 'month' : 'week',
    leaderboard: rows.map((r) => ({ userId: r._id, username: r.user.username, avatarColor: r.user.avatarColor, xp: r.xp, level: levelFromXp(r.user.xp || 0).level })),
  });
}));

// Live-debate ratings (players with at least one Human vs Human debate)
leaderboardRouter.get('/elo', asyncHandler(async (_req, res) => {
  const users = await User.find({ 'stats.hvhDebates': { $gte: 1 } }).sort({ elo: -1 }).limit(MAX_ROWS).select('username elo stats avatarColor').lean();
  res.json({
    leaderboard: users.map((u) => ({ userId: u._id, username: u.username, avatarColor: u.avatarColor, elo: u.elo, league: leagueFor(u.elo), games: u.stats.hvhDebates, wins: u.stats.hvhWins })),
  });
}));
