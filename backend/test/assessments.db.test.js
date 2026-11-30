import '../test-support/env.js';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { User } from '../src/models/User.js';
import { Question, QuestionCategory, ExamConfig, ExamAttempt, InterviewTemplate } from '../src/models/Assessment.js';
import { QuizAttempt, Interview } from '../src/models/Practice.js';
import { ensureAssessmentSeed } from '../src/services/assessmentSeed.js';
import { sweepExpiredExams, scoreExam } from '../src/services/assessments.js';
import { answerInterview, startInterview } from '../src/services/interviews.js';
import { heuristicFollowUp, heuristicResumeQuestions } from '../src/services/ai/practiceAi.js';
import { signJwt } from '../src/utils/jwt.js';
import { startServer, request } from '../test-support/server.js';
import { skipReason, connectFresh, dropAndDisconnect } from '../test-support/realDb.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const LONG = 'In my last internship I led a team of 3 and, as a result, we cut report time by 40% because we automated the SQL queries and validated them weekly.';

describe('assessment helpers (no DB)', () => {
  it('scores exams with negative marking and never below zero', () => {
    const qs = [{ category: 'a', answer: 0 }, { category: 'a', answer: 1 }, { category: 'b', answer: 2 }, { category: 'b', answer: 0 }];
    const cfg = { marksPerCorrect: 1, negativeMark: 0.25, passPercent: 50 };
    const r = scoreExam(cfg, qs, [{ selected: 0 }, { selected: 0 }, { selected: -1 }, { selected: 0 }]);
    assert.deepEqual([r.correct, r.wrong, r.unanswered, r.score, r.maxScore, r.percent, r.passed], [2, 1, 1, 1.75, 4, 43.8, false]);
    assert.deepEqual(r.perCategory.b, { correct: 1, wrong: 0, unanswered: 1, total: 2 });
    assert.equal(scoreExam(cfg, qs, qs.map(() => ({ selected: 3 }))).score, 0, 'floored at zero');
  });
  it('asks follow-ups for thin answers only', () => {
    assert.match(heuristicFollowUp('I am good at teamwork.'), /example/);
    assert.equal(heuristicFollowUp(LONG), null);
  });
  it('builds résumé questions from project and skill lines', () => {
    const qs = heuristicResumeQuestions('B.Tech CSE 2025\nBuilt a library management system in Java with MySQL\nSkills: Python, SQL, React');
    assert.equal(qs.length, 2);
    assert.match(qs[0], /library management/);
    assert.match(qs[1], /Python/);
  });
});

describe('Interview, exam and aptitude modules (real MongoDB)', { skip: skipReason }, () => {
  let srv;
  let admin;
  let user;
  const H = (u) => ({ Authorization: `Bearer ${signJwt({ sub: u._id.toString(), role: u.role })}`, 'Content-Type': 'application/json' });
  const api = (method, path, u, body) => request(srv.base, method, path, { headers: H(u), body });
  const answerOf = async (id) => (await Question.findById(id).lean()).answer;

  before(async () => {
    delete process.env.DISABLE_PROGRESS;
    await connectFresh(`ada_test_assess_${process.pid}`);
    const seeded = await ensureAssessmentSeed();
    assert.equal(seeded.categories, 5);
    assert.ok(seeded.questions >= 50);
    assert.equal((await ensureAssessmentSeed()).questions, 0, 'seeding is idempotent');
    admin = await User.create({ username: 'as_admin', email: 'asa@example.test', passwordHash: 'x', role: 'admin' });
    user = await User.create({ username: 'as_user', email: 'asu@example.test', passwordHash: 'x' });
    srv = await startServer();
  });
  after(async () => {
    await srv?.close();
    await dropAndDisconnect();
  });

  describe('aptitude practice', () => {
    it('lists five categories with topics and counts', async () => {
      const r = await api('GET', '/api/practice/aptitude/catalog', user);
      assert.deepEqual(r.body.categories.map((c) => c.key), ['quantitative', 'logical', 'verbal', 'data_interpretation', 'technical']);
      const di = r.body.categories.find((c) => c.key === 'data_interpretation');
      assert.ok(di.count >= 8 && di.topics.some((t) => t.topic === 'tables'));
      assert.equal(r.body.daily.status, 'available');
    });

    it('topic practice is untimed, filtered, and hides answers until submit', async () => {
      const r = await api('POST', '/api/practice/aptitude', user, { mode: 'topic', category: 'data_interpretation', topic: 'tables', count: 5 });
      assert.equal(r.status, 201);
      const quiz = r.body.quiz;
      assert.equal(quiz.timeLimitSec, null);
      assert.ok(quiz.questions.length >= 1 && quiz.questions.every((q) => q.topic === 'tables' && q.passage && q.answer === undefined));
      const answers = await Promise.all(quiz.questions.map((q) => answerOf(q.id)));
      const res = await api('POST', `/api/practice/aptitude/${quiz.id}/submit`, user, { answers });
      assert.equal(res.body.result.correct, quiz.questions.length);
      assert.ok(res.body.result.review.every((x) => typeof x.explanation === 'string'));
    });

    it('timed practice has a limit; difficulty filters apply', async () => {
      const r = await api('POST', '/api/practice/aptitude', user, { mode: 'timed', category: 'quantitative', difficulty: 'easy', count: 5 });
      assert.equal(r.body.quiz.timeLimitSec, r.body.quiz.questions.length * 60);
      assert.ok(r.body.quiz.questions.every((q) => q.difficulty === 'easy' && q.category === 'quantitative'));
      assert.equal((await api('POST', '/api/practice/aptitude', user, { mode: 'topic', category: 'quantitative' })).status, 400, 'topic needs a topic');
      assert.equal((await api('POST', '/api/practice/aptitude', user, { mode: 'random', category: 'astrology' })).status, 400);
    });

    it('daily challenge: same questions for everyone, once per day', async () => {
      const other = await User.create({ username: 'as_other', email: 'aso@example.test', passwordHash: 'x' });
      const mine = (await api('POST', '/api/practice/aptitude', user, { mode: 'daily' })).body.quiz;
      const theirs = (await api('POST', '/api/practice/aptitude', other, { mode: 'daily' })).body.quiz;
      assert.equal(mine.questions.length, 5);
      assert.deepEqual(mine.questions.map((q) => q.id), theirs.questions.map((q) => q.id));
      const again = await api('POST', '/api/practice/aptitude', user, { mode: 'daily' });
      assert.equal(again.body.quiz.id, mine.id, 'an unfinished daily challenge is resumed');
      await api('POST', `/api/practice/aptitude/${mine.id}/submit`, user, { answers: [] });
      const third = await api('POST', '/api/practice/aptitude', user, { mode: 'daily' });
      assert.equal(third.status, 409);
      assert.equal((await api('GET', '/api/practice/aptitude/catalog', user)).body.daily.status, 'submitted');
    });
  });

  describe('mock exams', () => {
    let exam;
    before(async () => {
      exam = (await api('GET', '/api/practice/exams', user)).body.exams.find((e) => e.title === 'Quant sprint');
    });

    it('lists configured exams with their rules', async () => {
      const r = await api('GET', '/api/practice/exams', user);
      assert.equal(r.body.exams.length, 4);
      assert.equal(exam.questionCount, 10);
      assert.equal(exam.negativeMark, 0.25);
    });

    it('records tab switches and ends the attempt after the allowed number', async () => {
      const strict = await api('POST', '/api/admin/assessments/exams', admin, { title: 'Strict proctored test', categories: ['verbal'], questionCount: 5, durationMin: 10, maxTabSwitches: 2, requireFullscreen: true });
      assert.equal(strict.status, 201);
      // A separate student, so other tests' counts aren't affected
      const proctored = await User.create({ username: 'as_proctored', email: 'asp@example.test', passwordHash: 'x' });
      const start = (await api('POST', `/api/practice/exams/${strict.body.exam._id}/start`, proctored)).body.attempt;
      assert.equal(start.config.requireFullscreen, true);
      assert.equal(start.config.maxTabSwitches, 2);
      const ev = (type) => api('POST', `/api/practice/exam-attempts/${start.id}/event`, proctored, { type });
      assert.equal((await ev('copy_paste')).status, 400);
      assert.deepEqual((await ev('tab_hidden')).body, { recorded: true, total: 1, max: 2, remaining: 1 });
      assert.equal((await ev('fullscreen_exit')).body.remaining, 0);
      const over = (await ev('tab_hidden')).body;
      assert.equal(over.endedEarly, true);
      assert.equal(over.attempt.status, 'auto_submitted');
      assert.deepEqual(over.attempt.integrity, { tabSwitches: 2, fullscreenExits: 1, endedEarly: true });
      assert.equal((await ev('tab_hidden')).body.recorded, false, 'nothing recorded after the attempt ended');
      const results = await api('GET', '/api/admin/assessments/results?type=exams', admin);
      assert.equal(results.body.results.find((r) => r._id === start.id).integrity.tabSwitches, 2);
      await api('DELETE', `/api/admin/assessments/exams/${strict.body.exam._id}`, admin);
    });

    it('starts, resumes, saves answers and marks, then scores with negative marking', async () => {
      const start = await api('POST', `/api/practice/exams/${exam.id}/start`, user);
      assert.equal(start.status, 201);
      const a = start.body.attempt;
      assert.equal(a.questions.length, 10);
      assert.ok(a.questions.every((q) => q.answer === undefined && q.category === 'quantitative'));
      assert.equal((await api('POST', `/api/practice/exams/${exam.id}/start`, user)).body.attempt.id, a.id, 'resumes the open attempt');

      // Options are shuffled per student: find the correct one by its text
      const right = await Promise.all(a.questions.map(async (q) => {
        const db = await Question.findById(q.id).lean();
        return q.options.indexOf(db.options[db.answer]);
      }));
      const dbOptions = await Promise.all(a.questions.map(async (q) => (await Question.findById(q.id).lean()).options));
      assert.ok(a.questions.some((q, i) => q.options.join('|') !== dbOptions[i].join('|')), 'options are shuffled for this student');
      assert.ok(a.questions.every((q, i) => [...q.options].sort().join('|') === [...dbOptions[i]].sort().join('|')), 'same options, different order');
      for (let i = 0; i < 6; i++) await api('PATCH', `/api/practice/exam-attempts/${a.id}/answer`, user, { index: i, selected: right[i] });
      for (let i = 6; i < 8; i++) await api('PATCH', `/api/practice/exam-attempts/${a.id}/answer`, user, { index: i, selected: (right[i] + 1) % 4 });
      const mark = await api('PATCH', `/api/practice/exam-attempts/${a.id}/answer`, user, { index: 9, marked: true });
      assert.equal(mark.body.saved.marked, true);
      await api('PATCH', `/api/practice/exam-attempts/${a.id}/answer`, user, { index: 8, selected: right[8] });
      await api('PATCH', `/api/practice/exam-attempts/${a.id}/answer`, user, { index: 8, selected: -1 }); // cleared
      assert.equal((await api('PATCH', `/api/practice/exam-attempts/${a.id}/answer`, user, { index: 99, selected: 0 })).status, 400);
      assert.equal((await api('PATCH', `/api/practice/exam-attempts/${a.id}/answer`, user, { index: 0, selected: 9 })).status, 400);

      const reload = (await api('GET', `/api/practice/exam-attempts/${a.id}`, user)).body.attempt;
      assert.equal(reload.answers[9].marked, true);
      assert.equal(reload.answers[8].selected, -1);

      const done = (await api('POST', `/api/practice/exam-attempts/${a.id}/submit`, user)).body.attempt;
      assert.equal(done.status, 'submitted');
      assert.deepEqual([done.result.correct, done.result.wrong, done.result.unanswered, done.result.score], [6, 2, 2, 5.5]);
      assert.equal(done.result.percent, 55);
      assert.equal(done.result.passed, false, 'pass mark is 60%');
      assert.ok(done.questions.every((q) => typeof q.answer === 'number' && 'explanation' in q));
      done.questions.slice(0, 6).forEach((q, i) => assert.equal(q.answer, right[i], 'review shows the answer in the student’s order'));
      done.questions.slice(0, 6).forEach((q) => assert.equal(q.given, q.answer));
      assert.deepEqual(done.integrity, { tabSwitches: 0, fullscreenExits: 0, endedEarly: false });
      assert.equal((await api('POST', `/api/practice/exam-attempts/${a.id}/submit`, user)).body.attempt.result.score, 5.5, 'submit is idempotent');
      assert.equal((await api('PATCH', `/api/practice/exam-attempts/${a.id}/answer`, user, { index: 0, selected: 0 })).status, 409);
    });

    it('auto-submits when time runs out (on access and by the sweeper)', async () => {
      const a = (await api('POST', `/api/practice/exams/${exam.id}/start`, user)).body.attempt;
      await ExamAttempt.updateOne({ _id: a.id }, { $set: { deadline: new Date(Date.now() - 60_000) } });
      const late = await api('PATCH', `/api/practice/exam-attempts/${a.id}/answer`, user, { index: 0, selected: 0 });
      assert.equal(late.status, 409);
      assert.equal((await ExamAttempt.findById(a.id)).status, 'auto_submitted');

      const b = (await api('POST', `/api/practice/exams/${exam.id}/start`, user)).body.attempt;
      await ExamAttempt.updateOne({ _id: b.id }, { $set: { deadline: new Date(Date.now() - 60_000) } });
      assert.equal(await sweepExpiredExams(), 1);
      assert.equal((await ExamAttempt.findById(b.id)).status, 'auto_submitted');
    });

    it('keeps attempts private and lists history', async () => {
      const other = await User.findOne({ username: 'as_other' });
      const any = await ExamAttempt.findOne({ userId: user._id });
      assert.equal((await api('GET', `/api/practice/exam-attempts/${any._id}`, other)).status, 403);
      const h = (await api('GET', '/api/practice/exams/history', user)).body.attempts;
      assert.equal(h.length, 3);
      await wait(100);
      assert.ok((await User.findById(user._id)).stats.exams >= 1);
    });
  });

  describe('AI mock interview', () => {
    it('offers roles and categories from templates', async () => {
      const r = await api('GET', '/api/practice/interviews/catalog', user);
      const sw = r.body.roles.find((x) => x.role === 'software');
      assert.deepEqual(sw.categories.sort(), ['behavioural', 'hr', 'mixed', 'technical']);
    });

    it('asks contextual follow-ups (max 2) and produces a report', async () => {
      let iv = (await api('POST', '/api/practice/interviews', user, { role: 'software', category: 'technical' })).body.interview;
      assert.equal(iv.plannedBase, 5);
      assert.equal(iv.currentKind, 'base');
      // Short answer -> follow-up inserted next
      iv = (await api('POST', `/api/practice/interviews/${iv.id}/answer`, user, { answer: 'I would check the network.' })).body.interview;
      assert.equal(iv.currentKind, 'followup');
      // Answering a follow-up never triggers another follow-up
      iv = (await api('POST', `/api/practice/interviews/${iv.id}/answer`, user, { answer: 'Not sure.' })).body.interview;
      assert.equal(iv.currentKind, 'base');
      iv = (await api('POST', `/api/practice/interviews/${iv.id}/answer`, user, { answer: 'Short.' })).body.interview;
      assert.equal(iv.currentKind, 'followup', 'second follow-up');
      let guard = 0;
      while (iv.status === 'in_progress' && guard++ < 10) {
        iv = (await api('POST', `/api/practice/interviews/${iv.id}/answer`, user, { answer: 'Brief.' })).body.interview;
        if (iv.status === 'in_progress') assert.equal(iv.transcript.filter((t) => t.kind === 'followup').length <= 2, true);
      }
      assert.equal(iv.status, 'completed');
      assert.equal(iv.transcript.length, 7, '5 base + 2 follow-ups');
      assert.equal(iv.judgeSource, 'heuristic');
      assert.equal(iv.feedback.perQuestion.length, 7);
      assert.equal((await api('GET', '/api/practice/interviews/history', user)).body.interviews[0].category, 'technical');
    });

    it('uses résumé text to add questions', async () => {
      const resumeText = 'Final-year B.Tech student.\nBuilt a chat app with React and Node.js used by 200 students.\nSkills: Python, SQL, Excel';
      const iv = (await api('POST', '/api/practice/interviews', user, { role: 'data', category: 'mixed', resumeText })).body.interview;
      assert.equal(iv.usedResume, true);
      const doc = await Interview.findById(iv.id);
      assert.deepEqual(doc.kinds.slice(0, 3), ['base', 'resume', 'resume']);
      assert.match(doc.questions[1], /chat app/);
    });

    it('rejects unknown roles/categories and supports Gemini follow-ups', async () => {
      assert.equal((await api('POST', '/api/practice/interviews', user, { role: 'astronaut' })).status, 404);
      assert.equal((await api('POST', '/api/practice/interviews', user, { role: 'software', category: 'chess' })).status, 400);
      const iv = await startInterview({ userId: user._id, role: 'product', category: 'hr' });
      const r = await answerInterview({ userId: user._id, interviewId: iv.id, answer: LONG, _followUp: async () => ({ followUp: 'What would you do differently next time?' }) });
      assert.equal(r.currentQuestion, 'What would you do differently next time?');
    });
  });

  describe('analytics and career readiness', () => {
    it('reports accuracy by category/topic, weak topics and interview stats', async () => {
      const r = (await api('GET', '/api/practice/analytics', user)).body;
      assert.ok(r.practiceCount >= 2);
      assert.equal(r.examCount, 3);
      assert.ok(r.categories.quantitative.attempted > 0);
      assert.ok(Array.isArray(r.recommendations));
      assert.equal(r.interviews.count, 1);
      const career = (await api('GET', '/api/me/career', user)).body.career;
      assert.equal(career.examsTaken, 3);
      assert.ok(career.parts.find((p) => p.key === 'aptitude').value !== null);
      assert.ok(career.parts.find((p) => p.key === 'interview').value !== null);
    });
  });

  describe('admin management', () => {
    it('is admin-only', async () => {
      assert.equal((await api('GET', '/api/admin/assessments/questions', user)).status, 403);
    });

    it('manages categories', async () => {
      const c = await api('POST', '/api/admin/assessments/categories', admin, { key: 'general_knowledge', name: 'General knowledge' });
      assert.equal(c.status, 201);
      assert.equal((await api('POST', '/api/admin/assessments/categories', admin, { key: 'Bad Key!', name: 'x' })).status, 400);
      assert.equal((await api('POST', '/api/admin/assessments/categories', admin, { key: 'general_knowledge', name: 'dup' })).status, 409);
      const quant = await QuestionCategory.findOne({ key: 'quantitative' });
      assert.equal((await api('DELETE', `/api/admin/assessments/categories/${quant._id}`, admin)).status, 409, 'in use');
      const list = (await api('GET', '/api/admin/assessments/categories', admin)).body.categories;
      assert.ok(list.find((x) => x.key === 'quantitative').questionCount >= 12);
    });

    it('creates, edits, searches and retires questions', async () => {
      const body = { category: 'general_knowledge', topic: 'Geography', difficulty: 'easy', text: 'What is the capital of India?', options: ['Mumbai', 'New Delhi', 'Kolkata'], answer: 1, explanation: 'New Delhi.' };
      const q = await api('POST', '/api/admin/assessments/questions', admin, body);
      assert.equal(q.status, 201);
      assert.equal(q.body.question.topic, 'geography');
      assert.equal((await api('POST', '/api/admin/assessments/questions', admin, { ...body, answer: 5 })).status, 400, 'answer out of range');
      assert.equal((await api('POST', '/api/admin/assessments/questions', admin, { ...body, category: 'nope' })).status, 400);
      assert.equal((await api('PATCH', `/api/admin/assessments/questions/${q.body.question._id}`, admin, { options: ['A', 'B'] })).status, 200);
      assert.equal((await api('PATCH', `/api/admin/assessments/questions/${q.body.question._id}`, admin, { options: ['only one'] })).status, 400);
      const search = await api('GET', '/api/admin/assessments/questions?q=capital', admin);
      assert.equal(search.body.total, 1);
      assert.equal((await api('DELETE', `/api/admin/assessments/questions/${q.body.question._id}`, admin)).body.deleted, true);
      const used = await ExamAttempt.findOne({});
      const usedQ = used.questionIds[0];
      assert.equal((await api('DELETE', `/api/admin/assessments/questions/${usedQ}`, admin)).body.deactivated, true, 'used questions are retired, not deleted');
      assert.equal((await Question.findById(usedQ)).active, false);
    });

    it('configures exams and interview templates', async () => {
      const e = await api('POST', '/api/admin/assessments/exams', admin, { title: 'GK quick test', categories: ['general_knowledge'], questionCount: 5, durationMin: 5, negativeMark: 0 });
      assert.equal(e.status, 201);
      assert.equal((await api('POST', '/api/admin/assessments/exams', admin, { title: 'Bad', categories: ['nope'], questionCount: 5, durationMin: 5 })).status, 400);
      assert.equal((await api('PATCH', `/api/admin/assessments/exams/${e.body.exam._id}`, admin, { durationMin: 500 })).status, 400);
      const list = (await api('GET', '/api/admin/assessments/exams', admin)).body.exams;
      assert.equal(list.find((x) => x.title === 'Quant sprint').attempts, 3);

      const t = await api('POST', '/api/admin/assessments/templates', admin, { role: 'design', roleName: 'UX Designer', category: 'technical', questions: ['Walk me through your design process.', 'How do you run a usability test?', 'Tell me about a design you changed after feedback.'] });
      assert.equal(t.status, 201);
      assert.equal((await api('POST', '/api/admin/assessments/templates', admin, { role: 'design', roleName: 'UX', category: 'technical', questions: ['a', 'b', 'c'] })).status, 400);
      const cat = (await api('GET', '/api/practice/interviews/catalog', user)).body.roles;
      assert.ok(cat.some((r) => r.role === 'design'), 'new template is available to users');
    });

    it('lists results by type', async () => {
      const ex = (await api('GET', '/api/admin/assessments/results?type=exams', admin)).body;
      assert.equal(ex.total, 4, 'three attempts plus the proctored one');
      assert.equal(ex.results[0].username, 'as_user');
      assert.ok((await api('GET', '/api/admin/assessments/results?type=interviews', admin)).body.total >= 1);
      assert.ok((await api('GET', '/api/admin/assessments/results?type=practice', admin)).body.total >= 2);
    });
  });
});
