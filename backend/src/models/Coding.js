import mongoose from 'mongoose';

export const CODE_LANGUAGES = ['javascript', 'python', 'c', 'cpp', 'java'];
export const SUBMISSION_STATUSES = ['accepted', 'wrong_answer', 'runtime_error', 'time_limit', 'compile_error', 'runner_unavailable'];

// stdin -> stdout test case. Output is compared after trimming trailing
// whitespace on each line, so a final newline never matters.
const testSchema = new mongoose.Schema(
  {
    input: { type: String, default: '', maxlength: 100_000 },
    expected: { type: String, default: '', maxlength: 100_000 },
    hidden: { type: Boolean, default: false },
  },
  { _id: false }
);

const codingProblemSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, match: /^[a-z0-9-]{2,60}$/ },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    difficulty: { type: String, enum: ['easy', 'medium', 'hard'], default: 'easy' },
    topic: { type: String, trim: true, lowercase: true, maxlength: 60, default: 'general' },
    statement: { type: String, required: true, maxlength: 6000 },
    inputFormat: { type: String, default: '', maxlength: 2000 },
    outputFormat: { type: String, default: '', maxlength: 2000 },
    starter: {
      javascript: { type: String, default: '', maxlength: 10_000 },
      python: { type: String, default: '', maxlength: 10_000 },
      c: { type: String, default: '', maxlength: 10_000 },
      cpp: { type: String, default: '', maxlength: 10_000 },
      java: { type: String, default: '', maxlength: 10_000 },
    },
    tests: { type: [testSchema], validate: [(v) => v.length >= 1 && v.length <= 30, 'Between 1 and 30 tests'] },
    timeLimitMs: { type: Number, min: 500, max: 10_000, default: 2000 },
    xp: { type: Number, min: 0, max: 200, default: 30 },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const codeSubmissionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    problemId: { type: mongoose.Schema.Types.ObjectId, ref: 'CodingProblem', required: true, index: true },
    language: { type: String, enum: CODE_LANGUAGES, required: true },
    code: { type: String, required: true, maxlength: 50_000 },
    status: { type: String, enum: SUBMISSION_STATUSES, required: true },
    passed: { type: Number, default: 0 },
    total: { type: Number, default: 0 },
    timeMs: { type: Number, default: 0 },
    // Only the first failing test's details (hidden tests are never revealed)
    firstFailure: {
      index: Number,
      hidden: Boolean,
      input: String,
      expected: String,
      actual: String,
      stderr: String,
    },
    compileOutput: { type: String, default: '' },
  },
  { timestamps: true }
);
codeSubmissionSchema.index({ userId: 1, problemId: 1, createdAt: -1 });

export const CodingProblem = mongoose.model('CodingProblem', codingProblemSchema);
export const CodeSubmission = mongoose.model('CodeSubmission', codeSubmissionSchema);
