import mongoose from 'mongoose';
import { CRITERIA } from './Debate.js';

// Human vs Human debate room.
//
// Lifecycle: waiting → active → judging → completed
//            waiting → cancelled (host leaves) or deleted when it expires
//            active  → abandoned (a player forfeits)
//
// Turn order: each round FOR speaks, then AGAINST. Turn i (0-based) belongs
// to side i % 2 === 0 ? 'for' : 'against', in round floor(i / 2) + 1.

export const ROOM_STATUSES = ['waiting', 'active', 'judging', 'completed', 'cancelled', 'abandoned'];
export const SIDES = ['for', 'against'];
export const ROOM_ROUND_LIMITS = { min: 1, max: 5, default: 3 };
export const ROOM_TURN_TIME_SEC = { min: 30, max: 600, default: 120 };
export const ROOM_WAITING_TTL_MS = 30 * 60_000; // unjoined rooms disappear after 30 min
export const QUICK_MATCH_TTL_MS = 10 * 60_000; // unanswered quick-match searches end after 10 min
// Quick matches use one standard format so players aren't split across settings.
export const QUICK_MATCH_FORMAT = { maxRounds: 3, turnTimeLimitSec: 120 };
export const MAX_TURN_CHARS = 2000;

const ScoreSchema = new mongoose.Schema(
  Object.fromEntries([...CRITERIA, 'overall'].map((c) => [c, { type: Number, min: 0, max: 10 }])),
  { _id: false }
);

const FeedbackSchema = new mongoose.Schema(
  { strengths: { type: [String], default: [] }, improvements: { type: [String], default: [] } },
  { _id: false }
);

const TurnSchema = new mongoose.Schema(
  {
    roundNumber: { type: Number, required: true },
    side: { type: String, enum: SIDES, required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, default: '', maxlength: MAX_TURN_CHARS },
    timedOut: { type: Boolean, default: false },
    submittedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const RoomSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true },
    // true = opened by Quick match: any player looking for a match may join it.
    quickMatch: { type: Boolean, default: false },

    // Topic is copied at creation so the room stays readable if the topic is edited or deleted.
    topicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Topic', required: true },
    topicTitle: { type: String, required: true },
    topicCategory: { type: String, default: '' },
    topicDescription: { type: String, default: '' },

    hostId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    hostName: { type: String, required: true },
    hostPosition: { type: String, enum: SIDES, required: true },
    guestId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    guestName: { type: String, default: '' },

    maxRounds: { type: Number, min: ROOM_ROUND_LIMITS.min, max: ROOM_ROUND_LIMITS.max, default: ROOM_ROUND_LIMITS.default },
    turnTimeLimitSec: { type: Number, min: ROOM_TURN_TIME_SEC.min, max: ROOM_TURN_TIME_SEC.max, default: ROOM_TURN_TIME_SEC.default },

    status: { type: String, enum: ROOM_STATUSES, default: 'waiting', index: true },
    turnIndex: { type: Number, default: 0 },
    turnDeadline: { type: Date, default: null, index: true },
    turns: { type: [TurnSchema], default: [] },

    startedAt: { type: Date, default: null },
    judgingStartedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    forfeitedBy: { type: String, enum: [...SIDES, null], default: null },

    scores: { for: { type: ScoreSchema, default: null }, against: { type: ScoreSchema, default: null } },
    winner: { type: String, enum: ['for', 'against', 'draw', null], default: null },
    judge: {
      source: { type: String, enum: ['gemini', 'heuristic', null], default: null },
      model: { type: String, default: null },
      fallbackReason: { type: String, default: null },
      summary: { type: String, default: '' },
      roundFeedback: { type: [{ roundNumber: Number, comment: String, _id: false }], default: [] },
      judgedAt: { type: Date, default: null },
    },
    feedback: { for: { type: FeedbackSchema, default: () => ({}) }, against: { type: FeedbackSchema, default: () => ({}) } },

    // Only set while waiting; MongoDB's TTL monitor deletes the room after this.
    expiresAt: { type: Date, default: null },
  },
  { timestamps: true }
);

RoomSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
// Finding the oldest open quick-match room (optionally for one topic)
RoomSchema.index({ quickMatch: 1, status: 1, topicId: 1, createdAt: 1 });

export const Room = mongoose.model('Room', RoomSchema);

export const totalTurns = (room) => room.maxRounds * 2;
export const sideOfTurn = (index) => (index % 2 === 0 ? 'for' : 'against');
export const roundOfTurn = (index) => Math.floor(index / 2) + 1;
export const otherSide = (side) => (side === 'for' ? 'against' : 'for');

/** Which side a user plays in this room, or null if they aren't a player. */
export function sideOf(room, userId) {
  const id = String(userId);
  if (room.hostId && String(room.hostId) === id) return room.hostPosition;
  if (room.guestId && String(room.guestId) === id) return otherSide(room.hostPosition);
  return null;
}

/** The player (id + name) on a side. */
export function playerOn(room, side) {
  const hostSide = room.hostPosition;
  if (side === hostSide) return { userId: room.hostId ? String(room.hostId) : null, name: room.hostName };
  return { userId: room.guestId ? String(room.guestId) : null, name: room.guestName || null };
}
