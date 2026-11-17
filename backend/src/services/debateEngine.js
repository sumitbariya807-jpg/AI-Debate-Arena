// Server-side Human-vs-AI debate engine. The server — not the browser —
// decides the round number, enforces the round limit and per-round timer,
// calls the AI opponent with full context, and persists every round.
import { Debate, roundDeadline, effectiveStatus } from '../models/Debate.js';
import { Topic } from '../models/Topic.js';
import { isValidObjectId } from '../middleware/validateObjectId.js';
import { generateRebuttal, MAX_ARGUMENT_CHARS } from './ai/opponent.js';
import { judgeDebate } from './ai/judge.js';
import { onAiDebateCompleted, safely } from './progress.js';
import { createRateLimiter } from '../utils/rateLimit.js';

// Network/rendering slack on top of the round timer before a round counts as late.
export const ROUND_GRACE_MS = 5000;
export const MIN_ARGUMENT_CHARS = 3;

export const argumentLimiter = createRateLimiter({ windowMs: 60_000, max: 8 });

export class EngineError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = 'EngineError';
    this.code = code;
    this.status = status;
  }
}

// One in-flight AI turn per debate (per process). Stops double-submits from
// triggering two Gemini calls; the DB update below is the real guard.
const inFlight = new Set();
// Debates currently being judged (blocks new rounds and duplicate judging).
const judging = new Set();

export function debateState(debate, now = Date.now()) {
  const status = effectiveStatus(debate);
  const roundsPlayed = debate.rounds?.length || 0;
  const roundsRemaining = Math.max(0, debate.maxRounds - roundsPlayed);
  const deadline = status === 'active' && roundsRemaining > 0 ? roundDeadline(debate) : null;
  return {
    status,
    roundsPlayed,
    roundsRemaining,
    maxRounds: debate.maxRounds,
    roundTimeLimitSec: debate.roundTimeLimitSec,
    nextRoundNumber: roundsRemaining > 0 ? roundsPlayed + 1 : null,
    roundDeadline: deadline ? deadline.toISOString() : null,
    serverTime: new Date(now).toISOString(),
  };
}

async function loadOwnedActiveDebate(debateId, userId) {
  if (!isValidObjectId(debateId)) throw new EngineError('INVALID', 'Invalid debateId');
  const debate = await Debate.findById(debateId);
  if (!debate) throw new EngineError('NOT_FOUND', 'Debate not found', 404);
  if (debate.userId.toString() !== userId) throw new EngineError('FORBIDDEN', 'Not your debate', 403);
  if (effectiveStatus(debate) !== 'active') throw new EngineError('DEBATE_CLOSED', 'This debate has ended', 409);
  if ((debate.rounds?.length || 0) >= debate.maxRounds) {
    throw new EngineError('ROUND_LIMIT', `All ${debate.maxRounds} rounds have been played`, 409);
  }
  return debate;
}

/**
 * Play one round. `forfeit: true` is the client telling us its timer ran out;
 * we only accept that once the server-side deadline has actually passed.
 *
 * @param {{debateId: string, userId: string, argument?: string, forfeit?: boolean, onChunk?: (s: string) => void, now?: () => number}} p
 */
export async function playRound({ debateId, userId, argument = '', forfeit = false, onChunk, now = Date.now }) {
  const text = String(argument || '').trim();
  if (!forfeit) {
    if (text.length < MIN_ARGUMENT_CHARS) throw new EngineError('INVALID', `Argument must be at least ${MIN_ARGUMENT_CHARS} characters`);
    if (text.length > MAX_ARGUMENT_CHARS) throw new EngineError('INVALID', `Argument must be at most ${MAX_ARGUMENT_CHARS} characters`);
  }

  if (inFlight.has(debateId)) throw new EngineError('BUSY', 'The AI is still replying to your last argument', 409);
  if (judging.has(debateId)) throw new EngineError('DEBATE_CLOSED', 'This debate is being judged', 409);

  const limit = argumentLimiter.hit(userId, now());
  if (!limit.ok) {
    throw new EngineError('RATE_LIMITED', `Too many arguments. Try again in ${Math.ceil(limit.retryAfterMs / 1000)}s`, 429);
  }

  inFlight.add(debateId);
  try {
    const debate = await loadOwnedActiveDebate(debateId, userId);
    const deadline = roundDeadline(debate).getTime();
    const late = now() > deadline + ROUND_GRACE_MS;

    if (forfeit && now() < deadline - 2000) {
      throw new EngineError('NOT_EXPIRED', 'The round timer has not run out yet');
    }
    const timedOut = forfeit || late;

    const topic = await Topic.findById(debate.topicId).lean();
    const ai = await generateRebuttal({ topic, debate, userArgument: timedOut ? '' : text, timedOut });

    const roundsBefore = debate.rounds.length;
    const round = {
      roundNumber: roundsBefore + 1,
      userArgument: timedOut ? '' : text,
      aiResponse: ai.text,
      aiSource: ai.source,
      timedOut,
      submittedAt: new Date(now()),
    };

    // Atomic append: only succeeds if nobody else advanced this debate meanwhile.
    const updated = await Debate.findOneAndUpdate(
      {
        _id: debate._id,
        userId: debate.userId,
        status: { $in: ['active', null] }, // null also matches pre-engine docs with no status field
        completedAt: null,
        rounds: { $size: roundsBefore },
      },
      { $push: { rounds: round }, $set: { currentRoundStartedAt: new Date(now()) } },
      { new: true, runValidators: true }
    );
    if (!updated) throw new EngineError('CONFLICT', 'Debate changed while the AI was replying; reload to continue', 409);

    // Replay the finished reply in chunks for a typing effect. (This is not
    // token streaming from the model — the reply is generated first.)
    if (onChunk) {
      for (const chunk of ai.text.match(/[\s\S]{1,40}/g) || [ai.text]) {
        onChunk(chunk, round.roundNumber);
        await new Promise((r) => setTimeout(r, 25));
      }
    }

    return {
      round: updated.rounds[updated.rounds.length - 1],
      lateArgumentDiscarded: late && !forfeit,
      aiFallback: ai.source === 'mock' ? ai.errorKind || 'unknown' : null,
      state: debateState(updated, now()),
    };
  } finally {
    inFlight.delete(debateId);
  }
}

/**
 * End a debate and judge it on the server. Idempotent: completing an
 * already-completed debate returns the stored result unchanged. The client
 * supplies no scores.
 * @returns {Promise<{debate, alreadyCompleted: boolean}>}
 */
export async function completeDebate({ debateId, userId, _judge = judgeDebate }) {
  if (!isValidObjectId(debateId)) throw new EngineError('INVALID', 'Invalid debateId');
  const debate = await Debate.findById(debateId);
  if (!debate) throw new EngineError('NOT_FOUND', 'Debate not found', 404);
  if (debate.userId.toString() !== userId) throw new EngineError('FORBIDDEN', 'Not your debate', 403);
  if (effectiveStatus(debate) === 'completed') return { debate, alreadyCompleted: true };
  if (effectiveStatus(debate) !== 'active') throw new EngineError('DEBATE_CLOSED', 'This debate has ended', 409);
  if (!debate.rounds?.length) throw new EngineError('NO_ROUNDS', 'Play at least one round before ending the debate', 409);
  if (inFlight.has(debateId)) throw new EngineError('BUSY', 'Wait for the AI to finish replying before ending the debate', 409);
  if (judging.has(debateId)) throw new EngineError('BUSY', 'This debate is already being judged', 409);

  judging.add(debateId);
  try {
    const topic = await Topic.findById(debate.topicId).lean();
    const result = await _judge({ topic, debate });
    const roundsJudged = debate.rounds.length;

    // Atomic: only the first completion wins, and only if no round was
    // added while the judge was running.
    const updated = await Debate.findOneAndUpdate(
      {
        _id: debate._id,
        userId: debate.userId,
        status: { $in: ['active', null] },
        completedAt: null,
        rounds: { $size: roundsJudged },
      },
      {
        $set: {
          score: result.score,
          aiScore: result.aiScore,
          winner: result.winner,
          judge: result.judge,
          status: 'completed',
          completedAt: new Date(),
        },
      },
      { new: true, runValidators: true }
    );
    if (updated) {
      safely(onAiDebateCompleted)(updated); // XP, streak, badges (never blocks or breaks completion)
      return { debate: updated, alreadyCompleted: false };
    }

    // Lost a race: if someone else completed it, return their result.
    const current = await Debate.findById(debateId);
    if (current && effectiveStatus(current) === 'completed') return { debate: current, alreadyCompleted: true };
    throw new EngineError('CONFLICT', 'Debate changed while it was being judged; please try again', 409);
  } finally {
    judging.delete(debateId);
  }
}

// Exposed for tests only
export function _resetEngineForTests() {
  inFlight.clear();
  judging.clear();
  argumentLimiter.reset();
}
