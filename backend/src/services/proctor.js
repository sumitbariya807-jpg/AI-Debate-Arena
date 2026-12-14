// Proctoring rules shared by interviews, debates, exams, aptitude and coding.
// Each session allows MAX_WARNINGS violations (tab switch, other app, leaving
// full screen, camera/mic off); the next one blocks the account from all
// proctored activities until an admin unblocks it. Counted on the server, so
// reloading the page does not reset anything.
import { ProctorEvent, PROCTOR_KINDS, PROCTOR_TYPES, PROCTOR_VIOLATIONS } from '../models/ProctorEvent.js';
import { User } from '../models/User.js';
import { EngineError } from './debateEngine.js';

export const MAX_WARNINGS = 3;
const MAX_SNAPSHOTS_PER_SESSION = 30;
const MAX_SNAPSHOT_CHARS = 80_000; // ~60 KB JPEG
const DOUBLE_FIRE_MS = 2500; // blur + visibilitychange fire together for one switch

const LABELS = {
  tab_hidden: 'switched to another tab',
  window_blur: 'switched to another app or window',
  fullscreen_exit: 'left full screen',
  camera_off: 'turned the camera off',
  mic_off: 'turned the microphone off',
};

function cleanSnapshot(s) {
  if (typeof s !== 'string' || !s) return '';
  if (!/^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(s) || s.length > MAX_SNAPSHOT_CHARS) return '';
  return s;
}

export async function proctorStatus(userId) {
  const u = await User.findById(userId).select('proctor').lean();
  const p = u?.proctor || {};
  return { blocked: Boolean(p.blockedAt), blockedAt: p.blockedAt || null, reason: p.blockedReason || '', maxWarnings: MAX_WARNINGS };
}

async function sessionStrikes(userId, kind, refId) {
  return ProctorEvent.countDocuments({ userId, kind, refId, type: { $in: PROCTOR_VIOLATIONS } });
}

export async function recordProctorEvent({ userId, kind, refId, type, snapshot, now = Date.now() }) {
  if (!PROCTOR_KINDS.includes(kind)) throw new EngineError('INVALID', 'Unknown activity');
  if (!PROCTOR_TYPES.includes(type)) throw new EngineError('INVALID', 'Unknown event');
  const ref = String(refId || '').slice(0, 64);
  if (!ref) throw new EngineError('INVALID', 'Missing session id');

  const status = await proctorStatus(userId);
  if (status.blocked) return { ...status, strikes: await sessionStrikes(userId, kind, ref), warningsLeft: 0 };

  if (type === 'snapshot') {
    const count = await ProctorEvent.countDocuments({ userId, kind, refId: ref, type: 'snapshot' });
    const img = cleanSnapshot(snapshot);
    if (img && count < MAX_SNAPSHOTS_PER_SESSION) await ProctorEvent.create({ userId, kind, refId: ref, type, snapshot: img });
    const strikes = await sessionStrikes(userId, kind, ref);
    return { ...status, strikes, warningsLeft: Math.max(0, MAX_WARNINGS - strikes) };
  }

  // One real switch often produces two events (blur + hidden): count it once.
  const last = await ProctorEvent.findOne({ userId, kind, refId: ref, type: { $in: PROCTOR_VIOLATIONS } }).sort({ createdAt: -1 }).lean();
  if (last && now - new Date(last.createdAt).getTime() < DOUBLE_FIRE_MS) {
    const strikes = await sessionStrikes(userId, kind, ref);
    return { ...status, strikes, warningsLeft: Math.max(0, MAX_WARNINGS - strikes), duplicate: true };
  }

  const strike = (await sessionStrikes(userId, kind, ref)) + 1;
  await ProctorEvent.create({ userId, kind, refId: ref, type, strike, snapshot: cleanSnapshot(snapshot) });

  if (strike > MAX_WARNINGS) {
    const reason = `${strike} proctoring violations in one ${kind === 'room' ? 'live debate' : kind} (last: ${LABELS[type]})`;
    await User.updateOne({ _id: userId, 'proctor.blockedAt': null }, { $set: { 'proctor.blockedAt': new Date(now), 'proctor.blockedReason': reason } });
    return { blocked: true, blockedAt: new Date(now), reason, strikes: strike, warningsLeft: 0, maxWarnings: MAX_WARNINGS, label: LABELS[type] };
  }
  return { blocked: false, strikes: strike, warningsLeft: MAX_WARNINGS - strike, maxWarnings: MAX_WARNINGS, label: LABELS[type] };
}

// ------------------------------------------------------------------ admin
export async function proctorOverview() {
  const [blocked, recent] = await Promise.all([
    User.find({ 'proctor.blockedAt': { $ne: null } }).select('_id username fullName email proctor').sort({ 'proctor.blockedAt': -1 }).limit(100).lean(),
    ProctorEvent.find({ type: { $in: PROCTOR_VIOLATIONS } }).sort({ createdAt: -1 }).limit(60).populate('userId', 'username').lean(),
  ]);
  return {
    maxWarnings: MAX_WARNINGS,
    blocked: blocked.map((u) => ({ id: u._id, username: u.username, fullName: u.fullName, email: u.email, blockedAt: u.proctor.blockedAt, reason: u.proctor.blockedReason })),
    recent: recent.map((e) => ({ id: e._id, username: e.userId?.username || '(deleted)', userId: e.userId?._id || null, kind: e.kind, refId: e.refId, type: e.type, label: LABELS[e.type], strike: e.strike, hasSnapshot: Boolean(e.snapshot), at: e.createdAt })),
  };
}

export async function userProctorEvents(userId) {
  return ProctorEvent.find({ userId }).sort({ createdAt: -1 }).limit(40).select('kind refId type strike snapshot createdAt').lean();
}

export async function unblockUser(userId) {
  const r = await User.updateOne({ _id: userId }, { $set: { 'proctor.blockedAt': null, 'proctor.blockedReason': '' } });
  if (!r.matchedCount) throw new EngineError('NOT_FOUND', 'User not found', 404);
  return { ok: true };
}
