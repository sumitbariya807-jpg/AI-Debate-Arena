import mongoose from 'mongoose';

// Shared assessment data: one question bank used by aptitude practice and
// mock exams, admin-managed categories, exam configurations and interview
// templates. Seeded on first start (services/assessmentSeed.js).

export const DIFFICULTIES = ['easy', 'medium', 'hard'];

const CategorySchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, lowercase: true, trim: true, match: /^[a-z][a-z0-9_]{1,39}$/ },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    description: { type: String, trim: true, maxlength: 300, default: '' },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);
export const QuestionCategory = mongoose.model('QuestionCategory', CategorySchema);

const QuestionSchema = new mongoose.Schema(
  {
    key: { type: String, unique: true, sparse: true }, // stable id for seeded questions
    category: { type: String, required: true, index: true },
    topic: { type: String, required: true, trim: true, lowercase: true, maxlength: 60, index: true },
    difficulty: { type: String, enum: DIFFICULTIES, default: 'medium', index: true },
    text: { type: String, required: true, trim: true, maxlength: 1000 },
    // Optional shared context, e.g. a table for data interpretation
    passage: { type: String, trim: true, maxlength: 2000, default: '' },
    options: {
      type: [String],
      validate: { validator: (v) => Array.isArray(v) && v.length >= 2 && v.length <= 6 && v.every((o) => o && o.length <= 300), message: '2–6 options, each up to 300 characters' },
    },
    answer: { type: Number, required: true, min: 0 },
    explanation: { type: String, trim: true, maxlength: 1000, default: '' },
    active: { type: Boolean, default: true, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);
// Document-level check (works for create/save; update paths are validated by the admin API)
QuestionSchema.pre('validate', function checkAnswer(next) {
  if (Array.isArray(this.options) && this.answer >= this.options.length) {
    this.invalidate('answer', 'answer must be the index of one of the options');
  }
  next();
});
export const Question = mongoose.model('Question', QuestionSchema);

const ExamConfigSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    categories: { type: [String], default: [] }, // empty = all active categories
    difficulty: { type: String, enum: [...DIFFICULTIES, 'mixed'], default: 'mixed' },
    questionCount: { type: Number, min: 5, max: 100, default: 20 },
    durationMin: { type: Number, min: 5, max: 180, default: 20 },
    marksPerCorrect: { type: Number, min: 0.25, max: 10, default: 1 },
    negativeMark: { type: Number, min: 0, max: 5, default: 0.25 }, // deducted per wrong answer
    passPercent: { type: Number, min: 0, max: 100, default: 50 },
    // Integrity: shuffle answer options per student; require full screen;
    // auto-submit after this many tab switches / full-screen exits (0 = never)
    shuffleOptions: { type: Boolean, default: true },
    requireFullscreen: { type: Boolean, default: false },
    maxTabSwitches: { type: Number, min: 0, max: 20, default: 0 },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);
export const ExamConfig = mongoose.model('ExamConfig', ExamConfigSchema);

const ExamAnswerSchema = new mongoose.Schema(
  { selected: { type: Number, default: -1 }, marked: { type: Boolean, default: false }, savedAt: { type: Date, default: null } },
  { _id: false }
);

const ExamAttemptSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    configId: { type: mongoose.Schema.Types.ObjectId, ref: 'ExamConfig', required: true, index: true },
    config: { type: mongoose.Schema.Types.Mixed, required: true }, // snapshot at start
    questionIds: { type: [mongoose.Schema.Types.ObjectId], required: true },
    answers: { type: [ExamAnswerSchema], default: [] }, // option indexes in the ORIGINAL order
    // optionOrder[q][shownPosition] = original option index (per-student shuffle)
    optionOrder: { type: [[Number]], default: undefined },
    integrity: {
      tabSwitches: { type: Number, default: 0 },
      fullscreenExits: { type: Number, default: 0 },
      endedEarly: { type: Boolean, default: false }, // auto-submitted for too many switches
      events: { type: [{ type: { type: String }, at: Date, _id: false }], default: [] },
    },
    status: { type: String, enum: ['in_progress', 'submitted', 'auto_submitted'], default: 'in_progress', index: true },
    startedAt: { type: Date, required: true },
    deadline: { type: Date, required: true, index: true },
    submittedAt: { type: Date, default: null },
    result: {
      score: Number,
      maxScore: Number,
      percent: Number,
      correct: Number,
      wrong: Number,
      unanswered: Number,
      passed: Boolean,
      perCategory: { type: mongoose.Schema.Types.Mixed, default: null },
    },
  },
  { timestamps: true }
);
export const ExamAttempt = mongoose.model('ExamAttempt', ExamAttemptSchema);

export const INTERVIEW_CATEGORIES = ['technical', 'behavioural', 'hr', 'mixed'];

const InterviewTemplateSchema = new mongoose.Schema(
  {
    role: { type: String, required: true, lowercase: true, trim: true, maxlength: 40, index: true }, // e.g. software
    roleName: { type: String, required: true, trim: true, maxlength: 60 },
    category: { type: String, enum: INTERVIEW_CATEGORIES, required: true },
    questions: { type: [String], validate: { validator: (v) => v.length >= 3 && v.length <= 30 && v.every((q) => q.length >= 10 && q.length <= 500), message: '3–30 questions of 10–500 characters' } },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);
InterviewTemplateSchema.index({ role: 1, category: 1 }, { unique: true });
export const InterviewTemplate = mongoose.model('InterviewTemplate', InterviewTemplateSchema);
