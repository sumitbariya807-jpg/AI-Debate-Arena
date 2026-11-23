import '../test-support/env.js';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { User } from '../src/models/User.js';
import { CodeSubmission } from '../src/models/Coding.js';
import { ensureAssessmentSeed } from '../src/services/assessmentSeed.js';
import { outputsMatch } from '../src/services/coding.js';
import { buildDays } from '../src/services/studyPlan.js';
import { signJwt } from '../src/utils/jwt.js';
import { startServer, request } from '../test-support/server.js';
import { skipReason, connectFresh, dropAndDisconnect } from '../test-support/realDb.js';
import { createRunnerServer } from '../../runner/src/server.js';
import { execute } from '../../runner/src/execute.js';

const TOKEN = 'test-runner-token-0123456789';
const SUM_JS = "const l=require('fs').readFileSync(0,'utf8').split('\\n');console.log(l[1].trim().split(/\\s+/).map(Number).reduce((a,b)=>a+b,0));";
const listen = (server) => new Promise((r) => server.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${server.address().port}`)));

describe('code runner (no DB)', () => {
  it('runs JavaScript against stdin and reports output, errors and timeouts', async () => {
    const { results: [ok, err] } = await execute({ language: 'javascript', code: "const s=require('fs').readFileSync(0,'utf8');console.log(s.trim().toUpperCase());if(s.includes('boom'))throw new Error('x')", tests: [{ input: 'hi' }, { input: 'boom' }] });
    assert.equal(ok.stdout.trim(), 'HI');
    assert.equal(ok.exitCode, 0);
    assert.notEqual(err.exitCode, 0);
    assert.match(err.stderr, /Error/);
    const { results: [slow] } = await execute({ language: 'javascript', code: 'while(true){}', tests: [{ input: '' }], timeLimitMs: 500 });
    assert.equal(slow.timedOut, true);
  });
  it('gives user code an empty environment', async () => {
    process.env.SECRET_FOR_TEST = 'should-not-leak';
    const { results: [r] } = await execute({ language: 'javascript', code: 'console.log(process.env.SECRET_FOR_TEST || "none")', tests: [{ input: '' }] });
    assert.equal(r.stdout.trim(), 'none');
  });
  it('compares output ignoring trailing whitespace', () => {
    assert.ok(outputsMatch('1\n2  \n\n', '1\n2'));
    assert.ok(outputsMatch('a\r\nb\r\n', 'a\nb'));
    assert.ok(!outputsMatch('1 2', '12'));
  });
  it('requires the shared token', async () => {
    const server = createRunnerServer({ token: TOKEN });
    const base = await listen(server);
    try {
      const r = await fetch(`${base}/run`, { method: 'POST', body: '{}' });
      assert.equal(r.status, 401);
      const bad = await fetch(`${base}/run`, { method: 'POST', headers: { authorization: `Bearer ${TOKEN}` }, body: JSON.stringify({ language: 'cobol', code: 'x', tests: [{ input: '' }] }) });
      assert.equal(bad.status, 400);
    } finally {
      server.close();
    }
  });
});

describe('study plan builder (no DB)', () => {
  it('schedules a daily challenge every day and a mock exam each week', () => {
    const days = buildDays({
      startDate: '2026-01-05',
      weeks: 2,
      minutesPerDay: 60,
      focus: [{ category: 'quantitative', topic: 'percentages' }, { category: 'logical', topic: null }],
      codingSlugs: ['fizzbuzz'],
      examId: 'e1',
      targetRole: 'Analyst',
    });
    assert.equal(days.length, 14);
    assert.equal(days[0].date, '2026-01-05');
    assert.equal(days[13].date, '2026-01-18');
    assert.ok(days.every((d) => d.tasks[0].kind === 'daily'));
    assert.deepEqual(days.filter((d) => d.tasks.some((t) => t.kind === 'exam')).map((d) => d.date), ['2026-01-11', '2026-01-18']);
    assert.match(days[0].tasks[1].to, /topic=percentages/);
    assert.ok(days.some((d) => d.tasks.some((t) => t.kind === 'coding' && t.to === '/practice/coding/fizzbuzz')));
    assert.ok(days.some((d) => d.tasks.some((t) => t.kind === 'interview' && /Analyst/.test(t.label))));
  });
  it('fits fewer tasks into a shorter day', () => {
    const short = buildDays({ startDate: '2026-01-05', weeks: 1, minutesPerDay: 15, focus: [{ category: 'verbal' }], codingSlugs: ['a'], examId: null, targetRole: '' });
    assert.ok(short.every((d) => d.tasks.length <= 2));
  });
});

describe('coding round and study plan API (real MongoDB)', { skip: skipReason }, () => {
  let srv;
  let runner;
  let user;
  let admin;
  const H = (u) => ({ Authorization: `Bearer ${signJwt({ sub: u._id.toString(), role: u.role })}`, 'Content-Type': 'application/json' });
  const api = (method, path, u, body) => request(srv.base, method, path, { headers: H(u), body });

  before(async () => {
    delete process.env.DISABLE_PROGRESS;
    await connectFresh(`ada_test_coding_${process.pid}`);
    const seeded = await ensureAssessmentSeed();
    assert.ok(seeded.codingProblems >= 8);
    runner = createRunnerServer({ token: TOKEN });
    process.env.RUNNER_URL = await listen(runner);
    process.env.RUNNER_TOKEN = TOKEN;
    user = await User.create({ username: 'cp_user', email: 'cpu@example.test', passwordHash: 'x' });
    admin = await User.create({ username: 'cp_admin', email: 'cpa@example.test', passwordHash: 'x', role: 'admin' });
    srv = await startServer();
  });
  after(async () => {
    await srv?.close();
    runner?.close();
    delete process.env.RUNNER_URL;
    await dropAndDisconnect();
  });

  it('lists problems and hides hidden tests', async () => {
    const list = await api('GET', '/api/practice/coding', user);
    assert.equal(list.status, 200);
    assert.ok(list.body.problems.length >= 8);
    assert.equal(list.body.summary.solved, 0);
    const p = await api('GET', '/api/practice/coding/sum-of-numbers', user);
    assert.equal(p.status, 200);
    assert.equal(p.body.problem.samples.length, 2);
    assert.equal(p.body.problem.hiddenCount, 2);
    assert.ok(!JSON.stringify(p.body).includes('4000000000'), 'hidden expected output never sent');
  });

  it('runs samples and custom input without storing anything', async () => {
    const r = await api('POST', '/api/practice/coding/sum-of-numbers/run', user, { language: 'javascript', code: SUM_JS });
    assert.equal(r.status, 200);
    assert.equal(r.body.run.status, 'accepted');
    assert.equal(r.body.run.cases.length, 2);
    const c = await api('POST', '/api/practice/coding/sum-of-numbers/run', user, { language: 'javascript', code: SUM_JS, customInput: '2\n40 2\n' });
    assert.equal(c.body.run.stdout.trim(), '42');
    assert.equal(await CodeSubmission.countDocuments({}), 0);
  });

  it('judges submissions, hides hidden failures and awards XP once', async () => {
    const wrong = await api('POST', '/api/practice/coding/sum-of-numbers/submit', user, { language: 'javascript', code: 'console.log(6)' });
    assert.equal(wrong.status, 201);
    assert.equal(wrong.body.submission.status, 'wrong_answer');
    assert.equal(wrong.body.submission.firstFailure.index, 1);
    assert.equal(wrong.body.submission.firstFailure.expected, '-5', 'visible test details shown');

    const hiddenFail = await api('POST', '/api/practice/coding/sum-of-numbers/submit', user, { language: 'javascript', code: "const l=require('fs').readFileSync(0,'utf8').split('\\n');const n=l[1].trim().split(/\\s+/).map(Number);console.log(n.length===1?n[0]:n.reduce((a,b)=>a+b,0)%1000)" });
    assert.equal(hiddenFail.body.submission.status, 'wrong_answer');
    assert.equal(hiddenFail.body.submission.firstFailure.hidden, true);
    assert.equal(hiddenFail.body.submission.firstFailure.expected, undefined, 'hidden test not revealed');

    const ok = await api('POST', '/api/practice/coding/sum-of-numbers/submit', user, { language: 'javascript', code: SUM_JS });
    assert.equal(ok.body.submission.status, 'accepted');
    assert.equal(ok.body.submission.passed, 4);
    assert.equal(ok.body.submission.xp.amount, 20);
    const again = await api('POST', '/api/practice/coding/sum-of-numbers/submit', user, { language: 'javascript', code: SUM_JS });
    assert.equal(again.body.submission.xp, null, 'XP only on the first accept');
    const u = await User.findById(user._id).lean();
    assert.equal(u.stats.codingSolved, 1);
    assert.ok(u.badges.some((b) => b.key === 'first_solve'));

    const tle = await api('POST', '/api/practice/coding/fizzbuzz/submit', user, { language: 'javascript', code: 'while(true){}' });
    assert.equal(tle.body.submission.status, 'time_limit');
    const career = await api('GET', '/api/me/career', user);
    assert.equal(career.body.career.coding.solved, 1);
  });

  it('returns 503 with a clear message when the runner is down', async () => {
    const saved = process.env.RUNNER_URL;
    process.env.RUNNER_URL = 'http://127.0.0.1:1';
    try {
      const r = await api('POST', '/api/practice/coding/fizzbuzz/run', user, { language: 'javascript', code: 'console.log(1)' });
      assert.equal(r.status, 503);
      assert.equal(r.body.code, 'RUNNER_UNAVAILABLE');
      assert.match(r.body.error, /unavailable/);
    } finally {
      process.env.RUNNER_URL = saved;
    }
  });

  it('reports compile errors from compiled languages', async () => {
    // A stub runner: compilers aren't installed on dev machines; the real
    // C/C++/Java toolchains are checked by runner/test/selftest.js in Docker.
    const http = await import('node:http');
    const stub = http.createServer((req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ compile: { ok: false, output: "main.cpp:1:1: error: 'x' was not declared" }, results: [] }));
    });
    const saved = process.env.RUNNER_URL;
    process.env.RUNNER_URL = await listen(stub);
    try {
      const run = await api('POST', '/api/practice/coding/fizzbuzz/run', user, { language: 'cpp', code: 'int main(){return x;}' });
      assert.equal(run.status, 200);
      assert.equal(run.body.run.status, 'compile_error');
      assert.match(run.body.run.compileOutput, /not declared/);
      const sub = await api('POST', '/api/practice/coding/fizzbuzz/submit', user, { language: 'java', code: 'class X {' });
      assert.equal(sub.body.submission.status, 'compile_error');
      assert.equal(sub.body.submission.passed, 0);
      const p = await api('GET', '/api/practice/coding/fizzbuzz', user);
      assert.deepEqual(p.body.problem.languages.map((l) => l.key), ['javascript', 'python', 'c', 'cpp', 'java']);
      assert.match(p.body.problem.starter.java, /public class Main/);
      assert.equal((await api('POST', '/api/practice/coding/fizzbuzz/run', user, { language: 'rust', code: 'fn main(){}' })).status, 400);
    } finally {
      process.env.RUNNER_URL = saved;
      stub.close();
    }
  });

  it('lets admins manage problems and see coding results', async () => {
    assert.equal((await api('GET', '/api/admin/assessments/coding', user)).status, 403);
    const body = { slug: 'double-it', title: 'Double it', difficulty: 'easy', topic: 'math', statement: 'Print twice the input number.', tests: [{ input: '2', expected: '4' }, { input: '5', expected: '10', hidden: true }] };
    const allHidden = await api('POST', '/api/admin/assessments/coding', admin, { ...body, tests: [{ input: '1', expected: '2', hidden: true }] });
    assert.equal(allHidden.status, 400);
    const created = await api('POST', '/api/admin/assessments/coding', admin, body);
    assert.equal(created.status, 201);
    const solve = await api('POST', '/api/practice/coding/double-it/submit', user, { language: 'javascript', code: "console.log(Number(require('fs').readFileSync(0,'utf8'))*2)" });
    assert.equal(solve.body.submission.status, 'accepted');
    const list = await api('GET', '/api/admin/assessments/coding', admin);
    const row = list.body.problems.find((p) => p.slug === 'double-it');
    assert.deepEqual([row.submissions, row.solvers, row.acceptance], [1, 1, 100]);
    const del = await api('DELETE', `/api/admin/assessments/coding/${row._id}`, admin);
    assert.equal(del.body.deactivated, true);
    assert.equal((await api('GET', '/api/practice/coding/double-it', user)).status, 404);
    const results = await api('GET', '/api/admin/assessments/results?type=coding', admin);
    assert.ok(results.body.total >= 7);
    assert.ok(results.body.results.some((r) => r.title === 'Sum of numbers' && r.username === 'cp_user'));
  });

  it('generates, reads and updates a study plan', async () => {
    assert.equal((await api('GET', '/api/practice/plan', user)).body.plan, null);
    assert.equal((await api('POST', '/api/practice/plan', user, { weeks: 9 })).status, 400);
    const made = await api('POST', '/api/practice/plan', user, { weeks: 1, minutesPerDay: 60, goal: 'Campus placements' });
    assert.equal(made.status, 201);
    const plan = made.body.plan;
    assert.equal(plan.days.length, 7);
    assert.equal(plan.todayIndex, 0);
    assert.ok(plan.today.tasks.length >= 2);
    assert.ok(!plan.days.some((d) => d.tasks.some((t) => t.to === '/practice/coding/sum-of-numbers')), 'solved problems are skipped');
    const upd = await api('PATCH', '/api/practice/plan/days/0/tasks/0', user, { done: true });
    assert.equal(upd.status, 200);
    assert.equal(upd.body.plan.progress.done, 1);
    assert.equal((await api('PATCH', '/api/practice/plan/days/0/tasks/99', user, { done: true })).status, 404);
    const again = await api('POST', '/api/practice/plan', user, { weeks: 2 });
    assert.equal(again.body.plan.days.length, 14);
    assert.equal(again.body.plan.progress.done, 0, 'regenerating replaces the plan');
    assert.equal((await api('DELETE', '/api/practice/plan', user)).status, 200);
    assert.equal((await api('GET', '/api/practice/plan', user)).body.plan, null);
  });
});
