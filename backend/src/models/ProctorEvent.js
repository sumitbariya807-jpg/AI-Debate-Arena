import mongoose from 'mongoose';

// Proctoring events for interviews, debates, exams, aptitude and coding.
// Violations count towards warnings; snapshots are small webcam stills.
// Everything here is deleted automatically after 30 days (TTL index).
export const PROCTOR_KINDS = ['interview', 'debate', 'room', 'exam', 'aptitude', 'coding'];
export const PROCTOR_VIOLATIONS = ['tab_hidden', 'window_blur', 'fullscreen_exit', 'camera_off', 'mic_off'];
export const PROCTOR_TYPES = [...PROCTOR_VIOLATIONS, 'snapshot'];
export const PROCTOR_RETENTION_DAYS = 30;

const ProctorEventSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    kind: { type: String, enum: PROCTOR_KINDS, required: true },
    refId: { type: String, required: true, maxlength: 64 },
    type: { type: String, enum: PROCTOR_TYPES, required: true },
    strike: { type: Number, default: 0 }, // 1-based violation number in this session; 0 for snapshots
    snapshot: { type: String, default: '' }, // small JPEG data URL
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
ProctorEventSchema.index({ userId: 1, kind: 1, refId: 1, createdAt: -1 });
ProctorEventSchema.index({ createdAt: 1 }, { expireAfterSeconds: PROCTOR_RETENTION_DAYS * 24 * 3600 });

export const ProctorEvent = mongoose.model('ProctorEvent', ProctorEventSchema);
