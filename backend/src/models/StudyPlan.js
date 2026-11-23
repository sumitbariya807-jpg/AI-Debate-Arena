import mongoose from 'mongoose';

export const TASK_KINDS = ['daily', 'aptitude', 'exam', 'interview', 'coding', 'debate'];

const taskSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: TASK_KINDS, required: true },
    label: { type: String, required: true, maxlength: 200 },
    to: { type: String, required: true, maxlength: 300 }, // in-app link
    minutes: { type: Number, default: 15 },
    done: { type: Boolean, default: false },
    doneAt: { type: Date, default: null },
  },
  { _id: false }
);

const daySchema = new mongoose.Schema(
  {
    date: { type: String, required: true }, // YYYY-MM-DD
    focus: { type: String, default: '' },
    tasks: { type: [taskSchema], default: [] },
  },
  { _id: false }
);

// One active plan per user; generating a new one replaces it.
const studyPlanSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    weeks: { type: Number, min: 1, max: 4, required: true },
    minutesPerDay: { type: Number, min: 15, max: 180, required: true },
    goal: { type: String, default: '', maxlength: 120 },
    focusTopics: [{ category: String, topic: String, accuracy: Number }],
    startDate: { type: String, required: true },
    days: { type: [daySchema], default: [] },
  },
  { timestamps: true }
);

export const StudyPlan = mongoose.model('StudyPlan', studyPlanSchema);
