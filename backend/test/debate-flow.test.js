import '../test-support/env.js';
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { signJwt } from '../src/utils/jwt.js';
import { _resetEngineForTests, playRound, completeDebate } from '../src/services/debateEngine.js';
import { heuristicJudge } from '../src/services/ai/judge.js';
import { installMemoryDb, oid } from '../test-support/memoryDb.js';
import { startServer, request, authHeaders, connectWs, playTurn } from '../test-support/server.js';

describe('Human vs AI debate flow (WebSocket + REST)', () => {
  let srv;
  let db;
  let alice;
  let bob;
  let topicId;
  let sockA;
  const tok = (id) => signJwt({ sub: id, role: 'user' });

  before(async () => {
    db = installMemoryDb();
    alice = db.addUser();
    bob = db.addUser();
    topicId = db.addTopic();
    srv = await startServer();
    ({ sock: sockA } = await connectWs(srv.wsUrl, tok(alice), { origin: 'http://localhost:5173' }));
  });
  after(() => srv.close());
  beforeEach(() => _resetEngineForTests());

  const debateFor = (over = {}) => db.addDebate({ userId: alice, topicId, maxRounds: 2, ...over });

  describe('WebSocket authentication', () => {
    it('rejects missing, invalid and deleted-user tokens, and foreign origins', async () => {
      assert.equal((await connectWs(srv.wsUrl, null)).status, 401);
      assert.equal((await connectWs(srv.wsUrl, 'abc.def.ghi')).status, 401);
      assert.equal((await connectWs(srv.wsUrl, tok(oid()))).status, 401);
      assert.equal((await connectWs(srv.wsUrl, tok(alice), { origin: 'https://evil.example' })).status, 403);
    });
    it('accepts a valid token and echoes the protocol', () => {
      assert.equal(sockA.protocol, 'debate-v1');
    });
  });

  describe('rounds', () => {
    it('plays a round: server picks the number, persists it, replays chunks', async () => {
      const id = debateFor();
      const ev = await playTurn(sockA, { action: 'ARGUMENT', debateId: id, argument: 'Remote work saves two hours of commuting every day.', roundNumber: 99 });
      const end = ev.at(-1);
      assert.equal(ev[0].type, 'AI_START');
      assert.equal(end.type, 'AI_END');
      assert.equal(end.round.roundNumber, 1);
      assert.equal(end.round.aiSource, 'mock');
      assert.equal(end.aiFallback, 'not_configured');
      assert.equal(end.state.roundsRemaining, 1);
      assert.ok(end.state.roundDeadline);
      const stored = db.get(id).rounds;
      assert.equal(stored.length, 1);
      assert.equal(ev.filter((e) => e.type === 'AI_CHUNK').map((e) => e.chunk).join(''), stored[0].aiResponse);
    });

    it('lets only one of two simultaneous submissions through', async () => {
      const id = debateFor();
      const { sock: second } = await connectWs(srv.wsUrl, tok(alice));
      const [x, y] = await Promise.all([
        playTurn(sockA, { action: 'ARGUMENT', debateId: id, argument: 'First argument with evidence.' }),
        playTurn(second, { action: 'ARGUMENT', debateId: id, argument: 'Duplicate submit.' }),
      ]);
      assert.deepEqual([x.at(-1), y.at(-1)].map((e) => e.code || e.type).sort(), ['AI_END', 'BUSY']);
      assert.equal(db.get(id).rounds.length, 1);
    });

    it('enforces the round limit', async () => {
      const id = debateFor({ maxRounds: 1 });
      await playTurn(sockA, { action: 'ARGUMENT', debateId: id, argument: 'Only round allowed.' });
      const ev = await playTurn(sockA, { action: 'ARGUMENT', debateId: id, argument: 'One too many.' });
      assert.equal(ev.at(-1).code, 'ROUND_LIMIT');
    });

    it('validates ownership, ids, length and debate status', async () => {
      const { sock: sockB } = await connectWs(srv.wsUrl, tok(bob));
      assert.equal((await playTurn(sockB, { action: 'ARGUMENT', debateId: debateFor(), argument: 'Not my debate.' })).at(-1).code, 'FORBIDDEN');
      assert.equal((await playTurn(sockA, { action: 'ARGUMENT', debateId: 'nope', argument: 'bad id' })).at(-1).code, 'INVALID');
      assert.equal((await playTurn(sockA, { action: 'ARGUMENT', debateId: debateFor(), argument: 'x'.repeat(2001) })).at(-1).code, 'INVALID');
      const closed = debateFor({ status: 'completed', completedAt: new Date() });
      assert.equal((await playTurn(sockA, { action: 'ARGUMENT', debateId: closed, argument: 'Already over.' })).at(-1).code, 'DEBATE_CLOSED');
      assert.equal((await playTurn(sockA, { action: 'NONSENSE' })).at(-1).code, 'INVALID');
    });

    it('enforces the round timer on the server', async () => {
      assert.equal((await playTurn(sockA, { action: 'TIMEOUT', debateId: debateFor() })).at(-1).code, 'NOT_EXPIRED');

      const late = debateFor({ currentRoundStartedAt: new Date(Date.now() - 10 * 60_000) });
      const lateEnd = (await playTurn(sockA, { action: 'ARGUMENT', debateId: late, argument: 'Sent after the timer.' })).at(-1);
      assert.equal(lateEnd.round.timedOut, true);
      assert.equal(lateEnd.lateArgumentDiscarded, true);
      assert.equal(db.get(late).rounds[0].userArgument, '');

      const expired = debateFor({ currentRoundStartedAt: new Date(Date.now() - 3 * 60_000) });
      const exp = (await playTurn(sockA, { action: 'TIMEOUT', debateId: expired })).at(-1);
      assert.equal(exp.type, 'AI_END');
      assert.equal(exp.round.timedOut, true);
    });

    it('still plays debates created before the engine existed', async () => {
      const id = debateFor();
      const raw = db.get(id);
      for (const k of ['status', 'maxRounds', 'currentRoundStartedAt', 'userPosition', 'aiPosition']) delete raw[k];
      assert.equal((await playTurn(sockA, { action: 'ARGUMENT', debateId: id, argument: 'Legacy debate still playable.' })).at(-1).type, 'AI_END');
    });

    it('rate limits arguments per user', async () => {
      let code;
      for (let i = 0; i < 9; i++) code = (await playTurn(sockA, { action: 'ARGUMENT', debateId: `bad-${i}`, argument: 'spam spam' })).at(-1).code;
      assert.equal(code, 'RATE_LIMITED');
    });
  });

  describe('REST', () => {
    it('creates a debate with stance, rounds and timer', async () => {
      const res = await request(srv.base, 'POST', '/api/debates', {
        headers: authHeaders(alice),
        body: { topicId, position: 'against', maxRounds: 4, roundTimeLimitSec: 90 },
      });
      assert.equal(res.status, 201);
      assert.equal(res.body.debate.userPosition, 'against');
      assert.equal(res.body.debate.aiPosition, 'for');
      assert.equal(res.body.debate.maxRounds, 4);
      assert.equal(res.body.debate.state.roundTimeLimitSec, 90);
    });

    it('rejects invalid creation input', async () => {
      const h = authHeaders(alice);
      assert.equal((await request(srv.base, 'POST', '/api/debates', { headers: h, body: { topicId, maxRounds: 9 } })).status, 400);
      assert.equal((await request(srv.base, 'POST', '/api/debates', { headers: h, body: { topicId, position: 'sideways' } })).status, 400);
    });
  });

  describe('completion and judging', () => {
    const played = () =>
      debateFor({
        rounds: [
          { roundNumber: 1, userArgument: 'Remote work saves 50 minutes because commuting is gone.', aiResponse: 'Collaboration suffers.', aiSource: 'mock' },
          { roundNumber: 2, userArgument: 'Chat tools keep collaboration; therefore teams document more.', aiResponse: 'Trust needs presence.', aiSource: 'mock' },
        ],
      });
    const complete = (id, user = alice, body = {}) => request(srv.base, 'POST', `/api/debates/${id}/complete`, { headers: authHeaders(user), body });

    it('judges on the server and ignores client-supplied scores', async () => {
      const id = played();
      const res = await complete(id, alice, { judgePayload: { score: { overall: 10 }, winner: 'user' } });
      assert.equal(res.status, 200);
      assert.equal(res.body.debate.status, 'completed');
      assert.equal(res.body.debate.judge.source, 'heuristic');
      const expected = heuristicJudge({ debate: { ...db.get(id), rounds: db.get(id).rounds } });
      assert.equal(res.body.debate.score.overall, expected.score.overall);
      assert.notEqual(res.body.debate.score.overall, 10);
      assert.equal(typeof db.get(id).aiScore.overall, 'number');
    });

    it('is idempotent', async () => {
      const id = played();
      await complete(id);
      const first = db.get(id).completedAt;
      const again = await complete(id);
      assert.equal(again.status, 200);
      assert.equal(again.body.alreadyCompleted, true);
      assert.equal(String(db.get(id).completedAt), String(first));
    });

    it('rejects no-round debates, other users and bad ids', async () => {
      assert.equal((await complete(debateFor({ rounds: [] }))).status, 409);
      assert.equal((await complete(played(), bob)).status, 403);
      assert.equal((await complete('abc')).status, 400);
    });

    it('blocks new rounds while judging and detects a round added mid-judging', async () => {
      const id = played();
      let release;
      const pending = completeDebate({ debateId: id, userId: alice, _judge: (args) => new Promise((r) => (release = () => r(heuristicJudge(args)))) });
      await new Promise((r) => setTimeout(r, 20));
      const blocked = await playRound({ debateId: id, userId: alice, argument: 'Sneaky extra round' }).catch((e) => e);
      assert.equal(blocked.code, 'DEBATE_CLOSED');
      release();
      await pending;

      const id2 = played();
      const conflict = await completeDebate({
        debateId: id2,
        userId: alice,
        _judge: async (args) => {
          db.get(id2).rounds.push({ roundNumber: 3, userArgument: 'late', aiResponse: 'x', aiSource: 'mock', timedOut: false });
          return heuristicJudge(args);
        },
      }).catch((e) => e);
      assert.equal(conflict.code, 'CONFLICT');
      assert.equal(db.get(id2).completedAt, null);
    });
  });
});
