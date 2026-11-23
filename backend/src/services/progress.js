// Gamification: XP + levels, daily streaks, badges and Elo for live debates.
//
// Every award goes through `award()`, which is idempotent per (reason, refId,
// user): a unique index on XpEvent means completing the same debate twice can
// never pay out twice.
import { User } from '../models/User.js';
import { XpEvent } from '../models/XpEvent.js';

// ---- levels: level n needs 100 * n * (n - 1) / 2 * 1.0 XP (100, 300, 600, 1000, …)
export function levelFromXp(xp) {
  let level = 1;
  while (xpForLevel(level + 1) <= xp) level++;
  const floor = xpForLevel(level);
  const next = xpForLevel(level + 1);
  return { level, xp, levelFloor: floor, nextLevelAt: next, progress: (xp - floor) / (next - floor) };
}
export function xpForLevel(level) {
  return (100 * level * (level - 1)) / 2;
}

const TITLES = ['Novice', 'Speaker', 'Debater', 'Advocate', 'Orator', 'Rhetorician', 'Grandmaster'];
export const titleFor = (level) => TITLES[Math.min(TITLES.length - 1, Math.floor((level - 1) / 2))];

// ---- leagues by Elo
export const LEAGUES = [
  { key: 'bronze', name: 'Bronze', min: 0 },
  { key: 'silver', name: 'Silver', min: 1150 },
  { key: 'gold', name: 'Gold', min: 1300 },
  { key: 'platinum', name: 'Platinum', min: 1450 },
  { key: 'diamond', name: 'Diamond', min: 1600 },
];
export const leagueFor = (elo) => [...LEAGUES].reverse().find((l) => elo >= l.min);

// ---- badges: key -> { name, description, test(user) }
export const BADGES = {
  first_debate: { name: 'First Words', description: 'Finish your first debate.', icon: '🎙️', test: (u) => u.stats.aiDebates + u.stats.hvhDebates >= 1 },
  first_win: { name: 'First Victory', description: 'Win a debate.', icon: '🏆', test: (u) => u.stats.aiWins + u.stats.hvhWins >= 1 },
  ten_debates: { name: 'Seasoned', description: 'Finish 10 debates.', icon: '🔥', test: (u) => u.stats.aiDebates + u.stats.hvhDebates >= 10 },
  live_debater: { name: 'Face to Face', description: 'Finish a live debate against a person.', icon: '🤝', test: (u) => u.stats.hvhDebates >= 1 },
  high_score: { name: 'Sharp Mind', description: 'Score 8.0 or more overall in a debate.', icon: '🧠', test: (u) => u.stats.bestOverall >= 8 },
  quiz_master: { name: 'Quiz Master', description: 'Get a perfect aptitude quiz.', icon: '🎯', test: (u) => u.stats.perfectQuizzes >= 1 },
  interview_ready: { name: 'Interview Ready', description: 'Complete a mock interview.', icon: '💼', test: (u) => u.stats.interviews >= 1 },
  streak_3: { name: 'On a Roll', description: 'Practise 3 days in a row.', icon: '📅', test: (u) => u.streak.best >= 3 },
  streak_7: { name: 'Week Warrior', description: 'Practise 7 days in a row.', icon: '⚡', test: (u) => u.streak.best >= 7 },
  exam_pass: { name: 'Exam Passed', description: 'Pass a full mock exam.', icon: '📝', test: (u) => (u.stats.examPasses || 0) >= 1 },
  daily_3: { name: 'Daily Challenger', description: 'Complete 3 daily challenges.', icon: '🗓️', test: (u) => (u.stats.dailyChallenges || 0) >= 3 },
  first_solve: { name: 'Problem Solver', description: 'Solve a coding problem.', icon: '💻', test: (u) => (u.stats.codingSolved || 0) >= 1 },
  gold_league: { name: 'Gold League', description: 'Reach an Elo of 1300 in live debates.', icon: '🥇', test: (u) => u.elo >= 1300 },
};
export const BADGE_XP = 25;

const dayKey = (d) => new Date(d).toISOString().slice(0, 10);
const prevDayKey = (d) => dayKey(new Date(new Date(d).getTime() - 86_400_000));

/** Updates the daily streak in-place on a user document. */
export function touchStreak(user, now = Date.now()) {
  const today = dayKey(now);
  const s = user.streak || { current: 0, best: 0, lastDay: null };
  if (s.lastDay === today) return false;
  s.current = s.lastDay === prevDayKey(now) ? s.current + 1 : 1;
  s.best = Math.max(s.best || 0, s.current);
  s.lastDay = today;
  user.streak = s;
  return true;
}

/**
 * Award XP once per (reason, refId) and update stats/streak/badges.
 * statDelta: e.g. { aiDebates: 1, aiWins: 1 }; bestOverall: max score seen.
 * Returns { awarded, xp, newBadges } (awarded=false if this was a duplicate).
 */
export async function award(userId, { amount, reason, refId = null, statDelta = {}, bestOverall = null, now = Date.now() }) {
  try {
    await XpEvent.create({ userId, amount, reason, refId: refId ? String(refId) : null });
  } catch (err) {
    if (err?.code === 11000) return { awarded: false, xp: 0, newBadges: [] };
    throw err;
  }
  const user = await User.findById(userId);
  if (!user) return { awarded: false, xp: 0, newBadges: [] };

  user.xp = (user.xp || 0) + amount;
  for (const [k, v] of Object.entries(statDelta)) user.stats[k] = (user.stats[k] || 0) + v;
  if (typeof bestOverall === 'number') user.stats.bestOverall = Math.max(user.stats.bestOverall || 0, bestOverall);
  touchStreak(user, now);

  const have = new Set(user.badges.map((b) => b.key));
  const newBadges = Object.entries(BADGES)
    .filter(([key, b]) => !have.has(key) && b.test(user))
    .map(([key]) => key);
  for (const key of newBadges) user.badges.push({ key, earnedAt: new Date(now) });
  if (newBadges.length) user.xp += newBadges.length * BADGE_XP;

  await user.save();
  if (newBadges.length) {
    await XpEvent.insertMany(newBadges.map((key) => ({ userId, amount: BADGE_XP, reason: 'badge', refId: key })), { ordered: false }).catch(() => {});
  }
  return { awarded: true, xp: amount, newBadges };
}

// ---- Elo for Human vs Human
export const ELO_K = 32;
export function eloUpdate(ratingA, ratingB, scoreA) {
  const expectedA = 1 / (1 + 10 ** ((ratingB - ratingA) / 400));
  const deltaA = Math.round(ELO_K * (scoreA - expectedA));
  return { a: ratingA + deltaA, b: ratingB - deltaA, deltaA };
}

// ---- hooks called by the engines

/** After a vs-AI debate is judged. */
export async function onAiDebateCompleted(debate) {
  const overall = debate.score?.overall ?? 0;
  const won = debate.winner === 'user';
  const amount = 20 + Math.round(overall * 5) + (won ? 25 : debate.winner === 'draw' ? 10 : 0);
  return award(debate.userId, {
    amount,
    reason: 'ai_debate',
    refId: debate._id,
    statDelta: { aiDebates: 1, aiWins: won ? 1 : 0 },
    bestOverall: overall,
  });
}

/** After a Human vs Human room completes (judged or forfeited). Updates Elo for both. */
export async function onRoomCompleted(room) {
  const forId = String(room.hostPosition === 'for' ? room.hostId : room.guestId);
  const againstId = String(room.hostPosition === 'for' ? room.guestId : room.hostId);
  if (!room.guestId) return null;
  const [pFor, pAgainst] = await Promise.all([User.findById(forId), User.findById(againstId)]);
  if (!pFor || !pAgainst) return null;

  // Only adjust Elo once per room: the XP award below is the idempotency guard.
  const scoreFor = room.winner === 'for' ? 1 : room.winner === 'against' ? 0 : 0.5;
  const first = await award(forId, {
    amount: 30 + Math.round((room.scores?.for?.overall ?? 0) * 5) + (scoreFor === 1 ? 30 : scoreFor === 0.5 ? 10 : 0),
    reason: 'hvh_debate',
    refId: room._id,
    statDelta: { hvhDebates: 1, hvhWins: scoreFor === 1 ? 1 : 0 },
    bestOverall: room.scores?.for?.overall ?? null,
  });
  if (!first.awarded) return null;
  await award(againstId, {
    amount: 30 + Math.round((room.scores?.against?.overall ?? 0) * 5) + (scoreFor === 0 ? 30 : scoreFor === 0.5 ? 10 : 0),
    reason: 'hvh_debate',
    refId: room._id,
    statDelta: { hvhDebates: 1, hvhWins: scoreFor === 0 ? 1 : 0 },
    bestOverall: room.scores?.against?.overall ?? null,
  });

  const { a, b, deltaA } = eloUpdate(pFor.elo ?? 1200, pAgainst.elo ?? 1200, scoreFor);
  await Promise.all([User.updateOne({ _id: forId }, { $set: { elo: a } }), User.updateOne({ _id: againstId }, { $set: { elo: b } })]);
  // Elo may unlock the Gold League badge; re-check badges cheaply via a zero-XP touch
  await Promise.all([forId, againstId].map((id) => checkBadges(id)));
  return { for: a, against: b, deltaFor: deltaA };
}

async function checkBadges(userId, now = Date.now()) {
  const user = await User.findById(userId);
  if (!user) return;
  const have = new Set(user.badges.map((b) => b.key));
  const newBadges = Object.entries(BADGES).filter(([k, b]) => !have.has(k) && b.test(user)).map(([k]) => k);
  if (!newBadges.length) return;
  for (const key of newBadges) user.badges.push({ key, earnedAt: new Date(now) });
  user.xp += newBadges.length * BADGE_XP;
  await user.save();
}

/** Public progress summary for a user document. */
const DEFAULT_STATS = { aiDebates: 0, aiWins: 0, hvhDebates: 0, hvhWins: 0, quizzes: 0, perfectQuizzes: 0, interviews: 0, exams: 0, examPasses: 0, dailyChallenges: 0, codingSolved: 0, bestOverall: 0 };

export function progressSummary(rawUser) {
  // Lean documents from accounts created before progress existed lack these fields
  const user = {
    ...rawUser,
    stats: { ...DEFAULT_STATS, ...(rawUser?.stats || {}) },
    streak: { current: 0, best: 0, lastDay: null, ...(rawUser?.streak || {}) },
    badges: rawUser?.badges || [],
  };
  const lvl = levelFromXp(user.xp || 0);
  return {
    ...lvl,
    title: titleFor(lvl.level),
    elo: user.elo ?? 1200,
    league: leagueFor(user.elo ?? 1200),
    streak: user.streak || { current: 0, best: 0, lastDay: null },
    badges: (user.badges || []).map((b) => ({ key: b.key, earnedAt: b.earnedAt, ...pickBadge(b.key) })),
    allBadges: Object.entries(BADGES).map(([key, b]) => ({ key, ...pickBadge(key), earned: (user.badges || []).some((x) => x.key === key) })),
    stats: user.stats,
  };
}
function pickBadge(key) {
  const b = BADGES[key];
  return b ? { name: b.name, description: b.description, icon: b.icon } : { name: key, description: '', icon: '🏅' };
}

/** Safe wrapper: progress problems must never break a debate. */
export function safely(fn) {
  return (...args) =>
    process.env.DISABLE_PROGRESS === '1'
      ? Promise.resolve()
      : Promise.resolve()
      .then(() => fn(...args))
      .catch((err) => console.error('[progress] update failed:', err?.message || err));
}
