// Coding round: problems, sample runs and judged submissions. Code is executed
// by the separate, sandboxed runner service (runner/); this module never runs
// user code itself. Hidden test inputs and outputs never leave the server.
import mongoose from 'mongoose';
import { CodingProblem, CodeSubmission, CODE_LANGUAGES } from '../models/Coding.js';
import { EngineError } from './debateEngine.js';
import { award, safely } from './progress.js';

export const LANGUAGE_LABELS = { javascript: 'JavaScript', python: 'Python 3', c: 'C (C17)', cpp: 'C++17', java: 'Java 17' };

// Used when a problem has no starter for a language. Java code must be in a
// public class called Main.
export const DEFAULT_STARTERS = {
  javascript: "const input = require('fs').readFileSync(0, 'utf8');\nconst lines = input.split('\\n');\n// your code here\n",
  python: "import sys\nlines = sys.stdin.read().split('\\n')\n# your code here\n",
  c: '#include <stdio.h>\n\nint main(void) {\n    // read with scanf, print with printf\n    return 0;\n}\n',
  cpp: '#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    // your code here\n    return 0;\n}\n',
  java: 'import java.util.*;\nimport java.io.*;\n\npublic class Main {\n    public static void main(String[] args) throws IOException {\n        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));\n        // your code here\n    }\n}\n',
};

// RUNNER_TIMEOUT_MS: raise on hosts where the runner sleeps when idle (Render free: ~1 min to wake)
const RUN_TIMEOUT_MS = Number(process.env.RUNNER_TIMEOUT_MS) || 45_000;

/** Compare program output with the expected output, ignoring trailing whitespace per line. */
export function outputsMatch(actual, expected) {
  const norm = (s) =>
    String(s ?? '')
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((l) => l.replace(/\s+$/, ''))
      .join('\n')
      .replace(/\n+$/, '');
  return norm(actual) === norm(expected);
}

function runnerConfig() {
  const url = process.env.RUNNER_URL;
  const token = process.env.RUNNER_TOKEN;
  if (!url || !token) throw new EngineError('RUNNER_UNAVAILABLE', 'The code runner is not configured on this server.', 503);
  return { url: url.replace(/\/$/, ''), token };
}

/**
 * Sends code + test inputs to the runner. Resolves { compile, results }.
 * Throws a 503 EngineError when it can't be reached.
 */
export async function callRunner({ language, code, inputs, timeLimitMs }) {
  const { url, token } = runnerConfig();
  let res;
  try {
    res = await fetch(`${url}/run`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ language, code, tests: inputs.map((input) => ({ input })), timeLimitMs }),
      signal: AbortSignal.timeout(RUN_TIMEOUT_MS),
    });
  } catch (err) {
    console.error('[coding] runner unreachable:', err?.name || err?.message);
    throw new EngineError('RUNNER_UNAVAILABLE', 'The code runner is unavailable right now. Please try again in a minute.', 503);
  }
  const body = await res.json().catch(() => null);
  if (res.status === 503) throw new EngineError('RUNNER_BUSY', 'The code runner is busy. Please try again in a few seconds.', 503);
  if (res.status === 400) throw new EngineError('INVALID_CODE', body?.error || 'The runner rejected this code.', 400);
  if (!res.ok || !Array.isArray(body?.results)) {
    console.error('[coding] runner error', res.status, body?.error);
    throw new EngineError('RUNNER_UNAVAILABLE', 'The code runner failed. Please try again.', 503);
  }
  if (body.compile?.startFailed) throw new EngineError('RUNNER_UNAVAILABLE', 'This language is not installed on the code runner.', 503);
  return { compile: body.compile || null, results: body.results };
}

const compileFailed = (compile) => compile && !compile.ok;

function judge(tests, results) {
  let passed = 0;
  let status = 'accepted';
  let firstFailure = null;
  let timeMs = 0;
  const details = tests.map((t, i) => {
    const r = results[i];
    timeMs = Math.max(timeMs, r?.timeMs || 0);
    let verdict;
    if (!r || r.startFailed) verdict = 'runtime_error';
    else if (r.timedOut) verdict = 'time_limit';
    else if (r.exitCode !== 0) verdict = 'runtime_error';
    else verdict = outputsMatch(r.stdout, t.expected) ? 'passed' : 'wrong_answer';
    if (verdict === 'passed') passed++;
    else if (!firstFailure) {
      status = verdict;
      firstFailure = {
        index: i,
        hidden: Boolean(t.hidden),
        ...(t.hidden ? {} : { input: t.input, expected: t.expected, actual: (r?.stdout || '').slice(0, 2000) }),
        stderr: (r?.stderr || '').slice(0, 1500),
      };
    }
    return { verdict, r };
  });
  return { status, passed, total: tests.length, timeMs, firstFailure, details };
}

const publicProblem = (p, extra = {}) => ({
  id: String(p._id),
  slug: p.slug,
  title: p.title,
  difficulty: p.difficulty,
  topic: p.topic,
  xp: p.xp,
  ...extra,
});

export async function listProblems(userId) {
  const uid = new mongoose.Types.ObjectId(String(userId));
  const [problems, mine] = await Promise.all([
    CodingProblem.find({ active: true }).sort({ difficulty: 1, createdAt: 1 }).lean(),
    CodeSubmission.aggregate([
      { $match: { userId: uid } },
      { $group: { _id: '$problemId', attempts: { $sum: 1 }, solved: { $max: { $cond: [{ $eq: ['$status', 'accepted'] }, 1, 0] } } } },
    ]),
  ]);
  const order = { easy: 0, medium: 1, hard: 2 };
  const byId = new Map(mine.map((m) => [String(m._id), m]));
  return problems
    .sort((a, b) => order[a.difficulty] - order[b.difficulty])
    .map((p) => publicProblem(p, { solved: Boolean(byId.get(String(p._id))?.solved), attempts: byId.get(String(p._id))?.attempts || 0 }));
}

export async function getProblem(slug, userId) {
  const p = await CodingProblem.findOne({ slug: String(slug).toLowerCase(), active: true }).lean();
  if (!p) throw new EngineError('NOT_FOUND', 'Problem not found', 404);
  const submissions = await CodeSubmission.find({ userId, problemId: p._id }).sort({ createdAt: -1 }).limit(10).select('language status passed total timeMs createdAt').lean();
  return publicProblem(p, {
    statement: p.statement,
    inputFormat: p.inputFormat,
    outputFormat: p.outputFormat,
    starter: Object.fromEntries(CODE_LANGUAGES.map((l) => [l, p.starter?.[l] || DEFAULT_STARTERS[l]])),
    timeLimitMs: p.timeLimitMs,
    languages: CODE_LANGUAGES.map((key) => ({ key, label: LANGUAGE_LABELS[key] })),
    samples: p.tests.filter((t) => !t.hidden).map((t) => ({ input: t.input, expected: t.expected })),
    hiddenCount: p.tests.filter((t) => t.hidden).length,
    solved: submissions.some((s) => s.status === 'accepted'),
    submissions: submissions.map((s) => ({ id: String(s._id), language: s.language, status: s.status, passed: s.passed, total: s.total, timeMs: s.timeMs, at: s.createdAt })),
  });
}

async function loadForRun(slug, language) {
  if (!CODE_LANGUAGES.includes(language)) throw new EngineError('BAD_LANGUAGE', 'Unsupported language', 400);
  const p = await CodingProblem.findOne({ slug: String(slug).toLowerCase(), active: true }).lean();
  if (!p) throw new EngineError('NOT_FOUND', 'Problem not found', 404);
  return p;
}

/** Runs the visible sample tests only (or custom input); nothing is stored. */
export async function runSamples({ slug, language, code, customInput }) {
  const p = await loadForRun(slug, language);
  if (typeof customInput === 'string') {
    const { compile, results: [r] } = await callRunner({ language, code, inputs: [customInput], timeLimitMs: p.timeLimitMs });
    if (compileFailed(compile)) return { custom: true, status: 'compile_error', compileOutput: compile.output };
    return { custom: true, stdout: (r?.stdout || '').slice(0, 4000), stderr: r?.stderr || '', timedOut: Boolean(r?.timedOut), exitCode: r?.exitCode ?? -1, timeMs: r?.timeMs || 0 };
  }
  const samples = p.tests.filter((t) => !t.hidden);
  const { compile, results } = await callRunner({ language, code, inputs: samples.map((t) => t.input), timeLimitMs: p.timeLimitMs });
  if (compileFailed(compile)) return { custom: false, status: 'compile_error', compileOutput: compile.output, passed: 0, total: samples.length, cases: [] };
  const j = judge(samples, results);
  return {
    custom: false,
    status: j.status,
    passed: j.passed,
    total: j.total,
    cases: samples.map((t, i) => ({
      input: t.input,
      expected: t.expected,
      actual: (results[i]?.stdout || '').slice(0, 2000),
      stderr: results[i]?.stderr || '',
      verdict: j.details[i].verdict,
      timeMs: results[i]?.timeMs || 0,
    })),
  };
}

/** Judges against every test (visible + hidden), stores the submission and awards XP on the first accept. */
export async function submitSolution({ userId, slug, language, code, now = Date.now() }) {
  const p = await loadForRun(slug, language);
  const { compile, results } = await callRunner({ language, code, inputs: p.tests.map((t) => t.input), timeLimitMs: p.timeLimitMs });
  const j = compileFailed(compile)
    ? { status: 'compile_error', passed: 0, total: p.tests.length, timeMs: 0, firstFailure: null, compileOutput: compile.output }
    : judge(p.tests, results);
  const sub = await CodeSubmission.create({
    userId,
    problemId: p._id,
    language,
    code,
    status: j.status,
    passed: j.passed,
    total: j.total,
    timeMs: j.timeMs,
    firstFailure: j.firstFailure || undefined,
    compileOutput: j.compileOutput || '',
  });
  let xp = null;
  if (j.status === 'accepted') {
    // refId = problem, so XP is earned once per problem however often it's solved
    const r = await safely(award)(userId, { amount: p.xp, reason: 'coding', refId: p._id, statDelta: { codingSolved: 1 }, now });
    xp = r?.awarded ? r : null;
  }
  return {
    id: String(sub._id),
    status: j.status,
    passed: j.passed,
    total: j.total,
    timeMs: j.timeMs,
    firstFailure: j.firstFailure,
    compileOutput: j.compileOutput || null,
    xp: xp ? { amount: xp.xp, newBadges: xp.newBadges } : null,
  };
}

export async function codingSummary(userId) {
  const uid = new mongoose.Types.ObjectId(String(userId));
  const [agg] = await CodeSubmission.aggregate([
    { $match: { userId: uid } },
    { $group: { _id: null, submissions: { $sum: 1 }, accepted: { $sum: { $cond: [{ $eq: ['$status', 'accepted'] }, 1, 0] } }, solvedSet: { $addToSet: { $cond: [{ $eq: ['$status', 'accepted'] }, '$problemId', null] } } } },
  ]);
  const total = await CodingProblem.countDocuments({ active: true });
  const solved = agg ? agg.solvedSet.filter(Boolean).length : 0;
  return { solved, totalProblems: total, submissions: agg?.submissions || 0, acceptance: agg?.submissions ? Math.round((agg.accepted / agg.submissions) * 100) : null };
}
