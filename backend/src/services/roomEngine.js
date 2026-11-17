// Human vs Human room engine. All state lives in MongoDB; every transition
// is a conditional update keyed on the expected status / turnIndex, so two
// concurrent actions (double submit, submit vs. timeout sweep, two joiners)
// can never both apply.
import crypto from 'crypto';
import { EventEmitter } from 'events';
import {
  Room,
  ROOM_WAITING_TTL_MS,
  QUICK_MATCH_TTL_MS,
  QUICK_MATCH_FORMAT,
  MAX_TURN_CHARS,
  totalTurns,
  sideOfTurn,
  roundOfTurn,
  otherSide,
  sideOf,
  playerOn,
} from '../models/Room.js';
import { Topic } from '../models/Topic.js';
import { isValidObjectId } from '../middleware/validateObjectId.js';
import { judgeRoom } from './ai/roomJudge.js';
import { EngineError } from './debateEngine.js';
import { onRoomCompleted, safely } from './progress.js';

export const TURN_GRACE_MS = 5000; // network slack before a turn counts as late
export const JUDGING_STALE_MS = 2 * 60_000; // re-run judging if a process died mid-way
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I
const CODE_LENGTH = 6;
export const MIN_TURN_CHARS = 3;

/** Emits 'changed' (room document) after every state change; the WS layer broadcasts it. */
export const roomEvents = new EventEmitter();
roomEvents.setMaxListeners(50);

export function normalizeCode(code) {
  return String(code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function newCode() {
  const bytes = crypto.randomBytes(CODE_LENGTH);
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}

async function loadRoom(code) {
  const c = normalizeCode(code);
  if (c.length !== CODE_LENGTH) throw new EngineError('INVALID', 'Room codes are 6 letters or digits');
  const room = await Room.findOne({ code: c });
  if (!room) throw new EngineError('NOT_FOUND', 'No room with that code (it may have expired)', 404);
  return room;
}

function changed(room) {
  if (room) roomEvents.emit('changed', room);
  return room;
}

/** Public view of a room for one viewer. */
export function roomState(room, viewerId, now = Date.now()) {
  const doc = room.toObject ? room.toObject() : room;
  const you = viewerId ? sideOf(doc, viewerId) : null;
  const active = doc.status === 'active';
  return {
    code: doc.code,
    status: doc.status,
    quickMatch: Boolean(doc.quickMatch),
    topic: { id: String(doc.topicId), title: doc.topicTitle, category: doc.topicCategory, description: doc.topicDescription },
    players: { for: playerOn(doc, 'for'), against: playerOn(doc, 'against') },
    you,
    isHost: viewerId ? String(doc.hostId) === String(viewerId) : false,
    maxRounds: doc.maxRounds,
    turnTimeLimitSec: doc.turnTimeLimitSec,
    turnIndex: doc.turnIndex,
    totalTurns: totalTurns(doc),
    currentTurn: active
      ? { side: sideOfTurn(doc.turnIndex), roundNumber: roundOfTurn(doc.turnIndex), deadline: doc.turnDeadline }
      : null,
    turns: (doc.turns || []).map((t) => ({ roundNumber: t.roundNumber, side: t.side, text: t.text, timedOut: t.timedOut, submittedAt: t.submittedAt })),
    scores: doc.scores?.for ? doc.scores : null,
    winner: doc.winner,
    forfeitedBy: doc.forfeitedBy,
    judge: doc.judge?.source ? doc.judge : null,
    feedback: doc.judge?.source ? doc.feedback : null,
    createdAt: doc.createdAt,
    startedAt: doc.startedAt,
    completedAt: doc.completedAt,
    expiresAt: doc.expiresAt,
    serverTime: new Date(now).toISOString(),
  };
}

export async function createRoom({ userId, username, topicId, position, maxRounds, turnTimeLimitSec, quickMatch = false, now = Date.now() }) {
  if (!isValidObjectId(topicId)) throw new EngineError('INVALID', 'Invalid topicId');
  const topic = await Topic.findById(topicId).lean();
  if (!topic) throw new EngineError('NOT_FOUND', 'Topic not found', 404);

  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await Room.create({
        code: newCode(),
        topicId: topic._id,
        topicTitle: topic.title,
        topicCategory: topic.category || '',
        topicDescription: topic.description || '',
        hostId: userId,
        hostName: username,
        hostPosition: position,
        maxRounds,
        turnTimeLimitSec,
        quickMatch,
        expiresAt: new Date(now + (quickMatch ? QUICK_MATCH_TTL_MS : ROOM_WAITING_TTL_MS)),
      });
    } catch (err) {
      if (err?.code !== 11000) throw err; // code collision: try another
    }
  }
  throw new EngineError('INTERNAL', 'Could not allocate a room code, please try again', 500);
}

/** Join as the second player. Idempotent for people already in the room. */
export async function joinRoom({ code, userId, username, now = Date.now() }) {
  const room = await loadRoom(code);
  if (sideOf(room, userId)) return room; // host or existing guest: just return the room

  const updated = await Room.findOneAndUpdate(
    { _id: room._id, status: 'waiting', guestId: null, hostId: { $ne: userId } },
    {
      $set: {
        guestId: userId,
        guestName: username,
        status: 'active',
        startedAt: new Date(now),
        turnIndex: 0,
        turnDeadline: new Date(now + room.turnTimeLimitSec * 1000),
        expiresAt: null,
      },
    },
    { new: true, runValidators: true }
  );
  if (updated) return changed(updated);

  const current = await Room.findById(room._id);
  if (current && sideOf(current, userId)) return current;
  if (current?.status === 'waiting') throw new EngineError('CONFLICT', 'Someone joined at the same moment; try again', 409);
  throw new EngineError('ROOM_FULL', 'This room already has two players', 409);
}

// ------------------------------------------------------------- quick match

const openQuickRooms = (userId, topicId) => ({
  quickMatch: true,
  status: 'waiting',
  guestId: null,
  hostId: { $ne: userId },
  ...(topicId ? { topicId } : {}),
});

async function randomTopicId() {
  const [t] = await Topic.aggregate([{ $sample: { size: 1 } }, { $project: { _id: 1 } }]);
  if (!t) throw new EngineError('NOT_FOUND', 'There are no topics to debate yet', 404);
  return String(t._id);
}

/** Cancel a waiting room only if nobody has joined it. Returns true if cancelled. */
async function cancelIfStillWaiting(roomId, now) {
  const res = await Room.updateOne(
    { _id: roomId, status: 'waiting', guestId: null },
    { $set: { status: 'cancelled', expiresAt: null, completedAt: new Date(now) } }
  );
  return res.modifiedCount === 1;
}

/** Join the oldest open quick-match room from someone else, if any. */
async function joinOldestOpen({ userId, username, topicId, olderThan, now }) {
  const filter = openQuickRooms(userId, topicId);
  if (olderThan) filter._id = { $lt: olderThan };
  for (let attempt = 0; attempt < 3; attempt++) {
    const candidate = await Room.findOne(filter).sort({ _id: 1 }).select('code');
    if (!candidate) return null;
    try {
      return await joinRoom({ code: candidate.code, userId, username, now });
    } catch (err) {
      if (err?.code === 'ROOM_FULL' || err?.code === 'CONFLICT') continue; // someone beat us; try the next one
      throw err;
    }
  }
  return null;
}

/**
 * Pair the user with another player looking for a match, or open a
 * quick-match room and wait. topicId = null means any topic.
 * Returns { room, matched } where matched means the debate has started.
 *
 * Simultaneous searches: after opening a room, the user looks for an open
 * room with a smaller _id from someone else. Of any two such rooms exactly
 * one is "older", so exactly one player moves into the other's room —
 * they never both wait and never cross over.
 */
export async function quickMatch({ userId, username, topicId = null, now = Date.now() }) {
  if (topicId && !isValidObjectId(topicId)) throw new EngineError('INVALID', 'Invalid topicId');
  if (topicId && !(await Topic.exists({ _id: topicId }))) throw new EngineError('NOT_FOUND', 'Topic not found', 404);

  // Already searching: keep the same room (pressing the button twice is harmless).
  const existing = await Room.findOne({ quickMatch: true, status: 'waiting', hostId: userId });
  if (existing) return { room: existing, matched: false };

  for (let attempt = 0; attempt < 3; attempt++) {
    const joined = await joinOldestOpen({ userId, username, topicId, now });
    if (joined) return { room: joined, matched: true };

    const mine = await createRoom({
      userId,
      username,
      topicId: topicId || (await randomTopicId()),
      position: Math.random() < 0.5 ? 'for' : 'against',
      ...QUICK_MATCH_FORMAT,
      quickMatch: true,
      now,
    });

    // Did someone open a room at the same moment? The newer room moves.
    const older = await Room.exists({ ...openQuickRooms(userId, topicId), _id: { $lt: mine._id } });
    if (!older) return { room: mine, matched: false };
    if (!(await cancelIfStillWaiting(mine._id, now))) {
      // Someone joined our room in the meantime: we're matched.
      return { room: await Room.findById(mine._id), matched: true };
    }
    const moved = await joinOldestOpen({ userId, username, topicId, olderThan: mine._id, now });
    if (moved) return { room: moved, matched: true };
    // The older room filled up first; start over.
  }
  throw new EngineError('CONFLICT', 'Matchmaking is busy, please try again', 409);
}

/** Read access: rooms are public (players see their side; others spectate). */
export async function getRoomForUser({ code }) {
  return loadRoom(code);
}

function judgingUpdate(room, now) {
  return { status: 'judging', turnDeadline: null, judgingStartedAt: new Date(now) };
}

/** Append a turn (real or timed-out) if it's still turn `index`. Returns the updated room or null. */
async function appendTurn(room, { index, userId, text, timedOut, now }) {
  const side = sideOfTurn(index);
  const nextIndex = index + 1;
  const finished = nextIndex >= totalTurns(room);
  const $set = finished
    ? { turnIndex: nextIndex, ...judgingUpdate(room, now) }
    : { turnIndex: nextIndex, turnDeadline: new Date(now + room.turnTimeLimitSec * 1000) };

  const updated = await Room.findOneAndUpdate(
    { _id: room._id, status: 'active', turnIndex: index },
    { $push: { turns: { roundNumber: roundOfTurn(index), side, userId, text: timedOut ? '' : text, timedOut, submittedAt: new Date(now) } }, $set },
    { new: true, runValidators: true }
  );
  if (updated) {
    changed(updated);
    if (finished) runJudging(updated._id); // fire and forget; broadcasts when done
  }
  return updated;
}

export async function submitTurn({ code, userId, text, now = Date.now() }) {
  const body = String(text || '').trim();
  if (body.length < MIN_TURN_CHARS) throw new EngineError('INVALID', `Argument must be at least ${MIN_TURN_CHARS} characters`);
  if (body.length > MAX_TURN_CHARS) throw new EngineError('INVALID', `Argument must be at most ${MAX_TURN_CHARS} characters`);

  const room = await loadRoom(code);
  const mySide = sideOf(room, userId);
  if (!mySide) throw new EngineError('FORBIDDEN', 'You are not a player in this room', 403);
  if (room.status === 'waiting') throw new EngineError('NOT_STARTED', 'Waiting for your opponent to join', 409);
  if (room.status !== 'active') throw new EngineError('ROOM_CLOSED', 'This debate has ended', 409);
  if (sideOfTurn(room.turnIndex) !== mySide) throw new EngineError('NOT_YOUR_TURN', 'It is your opponent’s turn', 409);

  const index = room.turnIndex;
  const late = now > new Date(room.turnDeadline).getTime() + TURN_GRACE_MS;
  const updated = await appendTurn(room, { index, userId, text: body, timedOut: late, now });
  if (!updated) throw new EngineError('CONFLICT', 'The turn moved on before your argument arrived', 409);
  return { room: updated, late };
}

/** Records timed-out turns for every active room past its deadline. Returns the rooms changed. */
export async function sweepTimeouts(now = Date.now()) {
  const due = await Room.find({ status: 'active', turnDeadline: { $lt: new Date(now - TURN_GRACE_MS) } }).limit(50);
  const out = [];
  for (const room of due) {
    const side = sideOfTurn(room.turnIndex);
    const { userId } = playerOn(room, side);
    const updated = await appendTurn(room, { index: room.turnIndex, userId, text: '', timedOut: true, now });
    if (updated) out.push(updated);
  }
  return out;
}

/** Re-runs judging for rooms stuck in 'judging' (e.g. the process restarted mid-judge). */
export async function sweepStaleJudging(now = Date.now()) {
  const stale = await Room.find({ status: 'judging', judgingStartedAt: { $lt: new Date(now - JUDGING_STALE_MS) } }).limit(10);
  await Promise.all(stale.map((r) => runJudging(r._id, { now })));
  return stale.length;
}

const judgingInFlight = new Set();
let judgeImpl = judgeRoom;
export function _setRoomJudgeForTests(fn) {
  judgeImpl = fn || judgeRoom;
}

export async function runJudging(roomId, { now = Date.now() } = {}) {
  const key = String(roomId);
  if (judgingInFlight.has(key)) return null;
  judgingInFlight.add(key);
  try {
    const room = await Room.findById(roomId);
    if (!room || room.status !== 'judging') return null;
    // Refresh the timestamp so a parallel stale-sweep doesn't start a second judge.
    await Room.updateOne({ _id: room._id, status: 'judging' }, { $set: { judgingStartedAt: new Date(now) } });
    const result = await judgeImpl({ room: room.toObject() });
    const updated = await Room.findOneAndUpdate(
      { _id: room._id, status: 'judging' },
      { $set: { scores: result.scores, winner: result.winner, judge: result.judge, feedback: result.feedback, status: 'completed', completedAt: new Date() } },
      { new: true, runValidators: true }
    );
    if (updated) safely(onRoomCompleted)(updated); // XP + Elo for both players
    return changed(updated);
  } catch (err) {
    console.error('[rooms] judging failed; will retry:', err?.name || 'error', err?.message || '');
    return null;
  } finally {
    judgingInFlight.delete(key);
  }
}

/** Host cancels a waiting room, or a player forfeits an active debate. */
export async function leaveRoom({ code, userId, now = Date.now() }) {
  const room = await loadRoom(code);
  const side = sideOf(room, userId);
  if (!side) throw new EngineError('FORBIDDEN', 'You are not a player in this room', 403);

  if (room.status === 'waiting') {
    const updated = await Room.findOneAndUpdate(
      { _id: room._id, status: 'waiting' },
      { $set: { status: 'cancelled', expiresAt: null, completedAt: new Date(now) } },
      { new: true }
    );
    if (updated) return changed(updated);
  } else if (room.status === 'active') {
    const updated = await Room.findOneAndUpdate(
      { _id: room._id, status: 'active' },
      { $set: { status: 'abandoned', forfeitedBy: side, winner: otherSide(side), turnDeadline: null, completedAt: new Date(now) } },
      { new: true }
    );
    if (updated) {
      safely(onRoomCompleted)(updated); // a forfeit still counts for Elo
      return changed(updated);
    }
  }
  throw new EngineError('ROOM_CLOSED', 'This debate has already ended', 409);
}

let sweeper = null;
/** Starts the background timeout / stale-judging sweep (once per process). */
export function startRoomSweeper(intervalMs = 2000) {
  if (sweeper) return;
  sweeper = setInterval(() => {
    sweepTimeouts().catch((e) => console.error('[rooms] timeout sweep failed:', e?.message || e));
    sweepStaleJudging().catch((e) => console.error('[rooms] judging sweep failed:', e?.message || e));
  }, intervalMs);
  sweeper.unref?.();
}
export function stopRoomSweeper() {
  if (sweeper) clearInterval(sweeper);
  sweeper = null;
}
