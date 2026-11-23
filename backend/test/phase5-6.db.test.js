import '../test-support/env.js';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { User } from '../src/models/User.js';
import { Topic } from '../src/models/Topic.js';
import { Debate } from '../src/models/Debate.js';
import { Room } from '../src/models/Room.js';
import { XpEvent } from '../src/models/XpEvent.js';
import { QuizAttempt, Exhibition } from '../src/models/Practice.js';
import { Question } from '../src/models/Assessment.js';
import { ensureAssessmentSeed } from '../src/services/assessmentSeed.js';
import { award, onAiDebateCompleted, onRoomCompleted, levelFromXp, eloUpdate, touchStreak } from '../src/services/progress.js';
import { runExhibition } from '../src/services/practice.js';
import { answerInterview } from '../src/services/interviews.js';
import { heuristicInterview, extractClaims } from '../src/services/ai/practiceAi.js';
import { signJwt } from '../src/utils/jwt.js';
import { startServer, request } from '../test-support/server.js';
import { skipReason, connectFresh, dropAndDisconnect } from '../test-support/realDb.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

describe('progress maths (no DB)', () => {
  it('levels grow with XP', () => {
    assert.equal(levelFromXp(0).level, 1);
    assert.equal(levelFromXp(99).level, 1);
    assert.equal(levelFromXp(100).level, 2);
    assert.equal(levelFromXp(300).level, 3);
    assert.ok(levelFromXp(150).progress > 0 && levelFromXp(150).progress < 1);
  });
  it('Elo is zero-sum and favours upsets', () => {
    const even = eloUpdate(1200, 1200, 1);
    assert.equal(even.deltaA, 16);
    assert.equal(even.a + even.b, 2400);
    assert.ok(eloUpdate(1000, 1400, 1).deltaA > eloUpdate(1400, 1000, 1).deltaA);
  });
  it('streaks count consecutive days and reset after a gap', () => {
    const u = { streak: { current: 0, best: 0, lastDay: null } };
    const day = (d) => Date.parse(`2026-03-${String(d).padStart(2, '0')}T12:00:00Z`);
    touchStreak(u, day(1));
    touchStreak(u, day(2));
    touchStreak(u, day(2)); // same day: no change
    touchStreak(u, day(3));
    assert.equal(u.streak.current, 3);
    touchStreak(u, day(6));
    assert.equal(u.streak.current, 1);
    assert.equal(u.streak.best, 3);
  });
  it('interview heuristic rewards specifics and labels itself', () => {
    const r = heuristicInterview(['q1', 'q2'], ['', 'In my last project I led a team of 4 and, as a result, cut load time by 40% because we cached queries.']);
    assert.equal(r.source, 'heuristic');
    assert.equal(r.feedback.perQuestion[0].score, 0);
    assert.ok(r.feedback.perQuestion[1].score > 5);
    assert.match(r.feedback.summary, /not an AI/);
  });
  it('fact-check fallback extracts claim-like sentences', () => {
    const c = extractClaims('I think so. Studies show 70% of teams agree. Also, it is nice.');
    assert.deepEqual(c, ['Studies show 70% of teams agree.']);
  });
});

describe('Phase 4–6 features (real MongoDB)', { skip: skipReason }, () => {
  let srv;
  let topic;
  const mk = (username, extra = {}) => User.create({ username, email: `${username}@example.test`, passwordHash: 'x', ...extra });
  const H = (u) => ({ Authorization: `Bearer ${signJwt({ sub: u._id.toString(), role: 'user' })}`, 'Content-Type': 'application/json' });
  const api = (method, path, u, body) => request(srv.base, method, path, { headers: H(u), body });

  before(async () => {
    delete process.env.DISABLE_PROGRESS;
    await connectFresh(`ada_test_phase56_${process.pid}`);
    await ensureAssessmentSeed();
    topic = await Topic.create({ category: 'Work', title: 'Remote work is better', description: 'Productivity vs culture.' });
    srv = await startServer();
  });
  after(async () => {
    await srv?.close();
    await dropAndDisconnect();
  });

  describe('XP, badges and Elo', () => {
    it('awards XP once per item and unlocks badges', async () => {
      const u = await mk('xp_user');
      const debate = await Debate.create({ userId: u._id, topicId: topic._id, status: 'completed', completedAt: new Date(), winner: 'user', score: { logic: 8, factAccuracy: 8, persuasiveness: 8, communication: 8, rebuttal: 8, overall: 8.2 } });
      const first = await onAiDebateCompleted(debate);
      const again = await onAiDebateCompleted(debate);
      assert.equal(first.awarded, true);
      assert.equal(again.awarded, false, 'no double award');
      assert.deepEqual(first.newBadges.sort(), ['first_debate', 'first_win', 'high_score']);
      const fresh = await User.findById(u._id);
      assert.equal(fresh.stats.aiDebates, 1);
      assert.equal(fresh.xp, 20 + 41 + 25 + 3 * 25);
      assert.equal(fresh.streak.current, 1);
    });

    it('updates Elo for both players once per room, including forfeits', async () => {
      const [a, b] = [await mk('elo_a'), await mk('elo_b')];
      const room = await Room.create({
        code: 'ELO123', topicId: topic._id, topicTitle: 't', hostId: a._id, hostName: 'elo_a', hostPosition: 'for', guestId: b._id, guestName: 'elo_b',
        status: 'completed', winner: 'for', scores: { for: { overall: 7 }, against: { overall: 5 } },
      });
      const r = await onRoomCompleted(room);
      assert.equal(r.for, 1216);
      assert.equal(r.against, 1184);
      assert.equal(await onRoomCompleted(room), null, 'second call is ignored');
      const [fa, fb] = [await User.findById(a._id), await User.findById(b._id)];
      assert.equal(fa.elo, 1216);
      assert.equal(fb.elo, 1184);
      assert.equal(fa.stats.hvhWins, 1);
      assert.ok(fa.badges.some((x) => x.key === 'live_debater'));
    });

    it('exposes progress, weekly XP and Elo leaderboards', async () => {
      const u = await User.findOne({ username: 'xp_user' });
      const p = await api('GET', '/api/me/progress', u);
      assert.equal(p.status, 200);
      assert.ok(p.body.progress.level >= 2);
      assert.equal(p.body.progress.allBadges.length, 13);
      const week = await api('GET', '/api/leaderboard/xp?period=week', u);
      assert.ok(week.body.leaderboard.some((x) => x.username === 'xp_user' && x.xp > 0));
      assert.ok(week.body.leaderboard.every((x, i, a) => i === 0 || a[i - 1].xp >= x.xp), 'sorted by XP');
      const elo = await api('GET', '/api/leaderboard/elo', u);
      assert.deepEqual(elo.body.leaderboard.map((x) => x.username), ['elo_a', 'elo_b']);
      assert.equal(elo.body.leaderboard[0].league.key, 'silver');
    });
  });

  describe('aptitude arena', () => {
    let u;
    before(async () => {
      u = await mk('quiz_user');
    });

    it('serves 10 questions without answers and marks a perfect quiz', async () => {
      const start = await api('POST', '/api/practice/aptitude', u, { mode: 'random', category: 'logical', count: 10 });
      assert.equal(start.status, 201);
      const quiz = start.body.quiz;
      assert.equal(quiz.questions.length, 10);
      assert.ok(quiz.questions.every((q) => q.answer === undefined && q.explain === undefined), 'answers stay on the server');
      assert.ok(quiz.questions.every((q) => q.category === 'logical'));
      const ANSWER = new Map((await Question.find({}).lean()).map((q) => [String(q._id), q.answer]));
      const answers = quiz.questions.map((q) => ANSWER.get(q.id));
      const res = await api('POST', `/api/practice/aptitude/${quiz.id}/submit`, u, { answers });
      assert.equal(res.body.result.correct, 10);
      assert.equal(res.body.result.percent, 100);
      assert.ok(res.body.result.review.every((r) => typeof r.explanation === 'string'));
      assert.equal((await api('POST', `/api/practice/aptitude/${quiz.id}/submit`, u, { answers })).status, 409, 'no double submit');
      await wait(100);
      const fresh = await User.findById(u._id);
      assert.equal(fresh.stats.perfectQuizzes, 1);
      assert.ok(fresh.badges.some((b) => b.key === 'quiz_master'));
    });

    it('scores wrong and missing answers, and late submissions score zero', async () => {
      const ANSWER = new Map((await Question.find({}).lean()).map((q) => [String(q._id), q.answer]));
      const quiz = (await api('POST', '/api/practice/aptitude', u, { mode: 'timed' })).body.quiz;
      const answers = quiz.questions.map((q, i) => (i < 4 ? ANSWER.get(q.id) : i < 7 ? (ANSWER.get(q.id) + 1) % 4 : -1));
      assert.equal((await api('POST', `/api/practice/aptitude/${quiz.id}/submit`, u, { answers })).body.result.correct, 4);

      const late = (await api('POST', '/api/practice/aptitude', u, { mode: 'timed' })).body.quiz;
      // createdAt is immutable through Mongoose; backdate via the raw collection
      await QuizAttempt.collection.updateOne({ _id: new mongoose.Types.ObjectId(late.id) }, { $set: { createdAt: new Date(Date.now() - 30 * 60_000) } });
      const r = await api('POST', `/api/practice/aptitude/${late.id}/submit`, u, { answers: late.questions.map((q) => ANSWER.get(q.id)) });
      assert.equal(r.body.result.late, true);
      assert.equal(r.body.result.correct, 0);
    });

    it('protects quizzes from other users and bad input', async () => {
      const quiz = (await api('POST', '/api/practice/aptitude', u, {})).body.quiz;
      const other = await mk('quiz_other');
      assert.equal((await api('POST', `/api/practice/aptitude/${quiz.id}/submit`, other, { answers: [] })).status, 403);
      assert.equal((await api('POST', '/api/practice/aptitude', u, { category: 'astrology' })).status, 400);
      assert.equal((await api('POST', `/api/practice/aptitude/${quiz.id}/submit`, u, { answers: 'abc' })).status, 400);
      assert.ok((await api('GET', '/api/practice/aptitude/history', u)).body.attempts.length >= 2);
    });
  });

  describe('mock interviews', () => {
    it('asks 5 questions in order, then judges with a labelled fallback', async () => {
      const u = await mk('iv_user');
      let iv = (await api('POST', '/api/practice/interviews', u, { role: 'software' })).body.interview;
      assert.equal(iv.plannedBase, 5);
      assert.equal(iv.index, 0);
      assert.ok(iv.currentQuestion);
      for (let i = 0; i < 5; i++) {
        const r = await api('POST', `/api/practice/interviews/${iv.id}/answer`, u, { answer: `Answer ${i}: In my last project I led a team of 3 and, as a result, we shipped 20% faster because we automated our regression tests and reviewed failures every morning with the whole team.` });
        assert.equal(r.status, 200);
        iv = r.body.interview;
      }
      assert.equal(iv.status, 'completed');
      assert.equal(iv.judgeSource, 'heuristic');
      assert.equal(typeof iv.scores.overall, 'number');
      assert.equal(iv.feedback.perQuestion.length, 5, 'detailed answers get no follow-ups');
      assert.equal((await api('POST', `/api/practice/interviews/${iv.id}/answer`, u, { answer: 'more' })).status, 409);
      assert.equal((await api('POST', '/api/practice/interviews', u, { role: 'astronaut' })).status, 404);
      await wait(100);
      assert.ok((await User.findById(u._id)).badges.some((b) => b.key === 'interview_ready'));
    });

    it('uses Gemini output when available', async () => {
      const u = await mk('iv_ai');
      const iv = (await api('POST', '/api/practice/interviews', u, { role: 'data' })).body.interview;
      const doc = await mongoose.model('Interview').findById(iv.id);
      doc.answers = ['a', 'b', 'c', 'd'];
      doc.followUpsUsed = 2;
      await doc.save();
      const fake = async () => ({
        scores: { relevance: 8, structure: 7, clarity: 9, depth: 6, overall: 7.5 },
        feedback: { summary: 'Good', strengths: ['x'], improvements: ['y'], perQuestion: [] },
        source: 'gemini',
      });
      const done = await answerInterview({ userId: u._id, interviewId: iv.id, answer: 'last', _evaluate: fake });
      assert.equal(done.judgeSource, 'gemini');
      assert.equal(done.scores.overall, 7.5);
    });
  });

  describe('AI vs AI exhibitions', () => {
    it('generates alternating turns, then judges', async () => {
      const u = await mk('ex_user');
      const r = await api('POST', '/api/practice/exhibitions', u, { topicId: String(topic._id), maxRounds: 2 });
      assert.equal(r.status, 201);
      let ex;
      for (let i = 0; i < 40; i++) {
        ex = (await api('GET', `/api/practice/exhibitions/${r.body.exhibition._id}`, u)).body.exhibition;
        if (ex.status === 'completed' || ex.status === 'failed') break;
        await wait(50);
      }
      assert.equal(ex.status, 'completed');
      assert.deepEqual(ex.turns.map((t) => t.side), ['for', 'against', 'for', 'against']);
      assert.ok(ex.turns.every((t) => t.source === 'mock'));
      assert.ok(['for', 'against', 'draw'].includes(ex.winner));
      assert.equal(ex.judge.source, 'heuristic');
    });

    it('marks an exhibition failed instead of hanging if generation breaks', async () => {
      const u = await mk('ex_fail');
      const ex = await Exhibition.create({ createdBy: u._id, topicId: topic._id, topicTitle: 't', maxRounds: 1 });
      await runExhibition(ex._id, { _turn: async () => { throw new Error('boom'); } });
      assert.equal((await Exhibition.findById(ex._id)).status, 'failed');
    });
  });

  describe('profile, DNA and career readiness', () => {
    it('edits the profile with validation', async () => {
      const u = await mk('prof_user');
      const r = await api('PATCH', '/api/me/profile', u, { bio: 'Hello', avatarColor: 'sage', targetRole: 'Data Analyst' });
      assert.equal(r.body.user.avatarColor, 'sage');
      assert.equal(r.body.user.passwordHash, undefined);
      assert.equal((await api('PATCH', '/api/me/profile', u, { avatarColor: 'neon' })).status, 400);
      assert.equal((await api('PATCH', '/api/me/profile', u, { bio: 'x'.repeat(281) })).status, 400);
    });

    it('builds Debate DNA and a readiness score from activity', async () => {
      const u = await User.findOne({ username: 'xp_user' });
      await Debate.updateOne({ userId: u._id }, { $set: { rounds: [{ roundNumber: 1, userArgument: 'Because data shows 40% gains, therefore we should act. However, costs matter?', aiResponse: 'x', aiSource: 'mock' }] } });
      const dna = (await api('GET', '/api/me/dna', u)).body.dna;
      assert.equal(dna.debates, 1);
      assert.equal(dna.averages.logic, 8);
      assert.ok(dna.traits.find((t) => t.key === 'evidence').value > 0);
      const career = (await api('GET', '/api/me/career', u)).body.career;
      assert.equal(career.parts.find((p) => p.key === 'communication').value, 80);
      assert.equal(career.parts.find((p) => p.key === 'aptitude').value, null);
      assert.ok(career.nextSteps.some((s) => s.to === '/practice/aptitude' || s.to === '/practice/exams'));
      const empty = (await api('GET', '/api/me/dna', await mk('dna_empty'))).body.dna;
      assert.equal(empty.debates, 0);
    });
  });

  describe('fact-check', () => {
    it('extracts claims and is honest without an AI key', async () => {
      const u = await mk('fc_user');
      const r = await api('POST', '/api/practice/fact-check', u, { text: 'Remote work rose 300% since 2019. People like it.' });
      assert.equal(r.status, 200);
      assert.equal(r.body.source, 'heuristic');
      assert.equal(r.body.reason, 'not_configured');
      assert.equal(r.body.claims.length, 1);
      assert.equal(r.body.claims[0].verdict, 'unverifiable');
      assert.equal((await api('POST', '/api/practice/fact-check', u, { text: '' })).status, 400);
    });
  });

  describe('spectating and invitations', () => {
    it('lists live rooms, lets anyone read them, and delivers invites', async () => {
      const [host, guest, viewer] = [await mk('inv_host'), await mk('inv_guest'), await mk('inv_viewer')];
      const room = (await api('POST', '/api/rooms', host, { topicId: String(topic._id), position: 'for', maxRounds: 1, turnTimeLimitSec: 60 })).body.room;

      assert.equal((await api('POST', `/api/rooms/${room.code}/invite`, host, { username: 'nobody_here' })).status, 404);
      assert.equal((await api('POST', `/api/rooms/${room.code}/invite`, guest, { username: 'inv_viewer' })).status, 403, 'only the host invites');
      assert.equal((await api('POST', `/api/rooms/${room.code}/invite`, host, { username: 'inv_guest' })).status, 201);
      assert.equal((await api('POST', `/api/rooms/${room.code}/invite`, host, { username: 'inv_guest' })).status, 201, 'repeat invite is harmless');
      const inbox = (await api('GET', '/api/rooms/invites', guest)).body.invites;
      assert.equal(inbox.length, 1);
      assert.equal(inbox[0].roomCode, room.code);
      assert.equal(inbox[0].from, 'inv_host');

      await api('POST', '/api/rooms/join', guest, { code: room.code });
      assert.equal((await api('GET', '/api/rooms/invites', guest)).body.invites.length, 0, 'accepted by joining');

      const live = (await api('GET', '/api/rooms/live', viewer)).body.live;
      assert.ok(live.some((r) => r.code === room.code));
      const view = await api('GET', `/api/rooms/${room.code}`, viewer);
      assert.equal(view.status, 200);
      assert.equal(view.body.room.you, null, 'spectators have no side');
      assert.equal((await api('POST', `/api/rooms/${room.code}/invite`, host, { username: 'inv_viewer' })).status, 409, 'cannot invite once started');

      const mine = (await api('GET', '/api/me/rooms', guest)).body.rooms;
      assert.ok(mine.some((r) => r.code === room.code && r.you === 'against'));
    });
  });
});
