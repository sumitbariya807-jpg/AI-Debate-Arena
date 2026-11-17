import '../test-support/env.js';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { User } from '../src/models/User.js';
import { Topic } from '../src/models/Topic.js';
import { Room } from '../src/models/Room.js';
import { signJwt } from '../src/utils/jwt.js';
import { sweepTimeouts } from '../src/services/roomEngine.js';
import { startServer, request } from '../test-support/server.js';
import { skipReason, connectFresh, dropAndDisconnect } from '../test-support/realDb.js';

// A room-socket client that records every message and can wait for one.
function roomClient(url, token) {
  return new Promise((resolve) => {
    const ws = new WebSocket(url, ['debate-v1', `jwt.${token}`]);
    const messages = [];
    const waiters = [];
    ws.on('message', (raw) => {
      const m = JSON.parse(raw.toString());
      messages.push(m);
      for (const w of [...waiters]) if (w.pred(m)) {
        waiters.splice(waiters.indexOf(w), 1);
        w.resolve(m);
      }
    });
    ws.on('unexpected-response', (_q, res) => resolve({ status: res.statusCode }));
    ws.on('error', () => {});
    ws.on('open', () =>
      resolve({
        ws,
        messages,
        send: (m) => ws.send(JSON.stringify(m)),
        waitFor: (pred, ms = 5000) =>
          new Promise((res, rej) => {
            const hit = messages.find(pred);
            if (hit) return res(hit);
            const w = { pred, resolve: res };
            waiters.push(w);
            setTimeout(() => {
              const i = waiters.indexOf(w);
              if (i >= 0) waiters.splice(i, 1);
              rej(new Error('timed out waiting for message'));
            }, ms);
          }),
        clear: () => messages.splice(0),
        close: () => ws.close(),
      })
    );
  });
}

describe('Human vs Human rooms (real MongoDB)', { skip: skipReason }, () => {
  let srv;
  let topicId;
  const users = {};
  const H = (u) => ({ Authorization: `Bearer ${signJwt({ sub: u._id.toString(), role: 'user' })}`, 'Content-Type': 'application/json' });
  const tok = (u) => signJwt({ sub: u._id.toString(), role: 'user' });
  const api = (method, path, u, body) => request(srv.base, method, path, { headers: H(u), body });
  const create = (u, body = {}) => api('POST', '/api/rooms', u, { topicId: String(topicId), position: 'for', maxRounds: 2, turnTimeLimitSec: 60, ...body });
  const join = (u, code) => api('POST', '/api/rooms/join', u, { code });

  before(async () => {
    await connectFresh(`ada_test_rooms_${process.pid}`);
    for (const name of ['host', 'guest', 'stranger', 'racer1', 'racer2']) {
      users[name] = await User.create({ username: name, email: `${name}@example.test`, passwordHash: 'x' });
    }
    topicId = (await Topic.create({ category: 'Work', title: 'Remote work is better than office work', description: 'Productivity vs culture.' }))._id;
    srv = await startServer();
  });
  after(async () => {
    await srv?.close();
    await dropAndDisconnect();
  });

  describe('creating and joining', () => {
    it('creates a waiting room with a 6-character code', async () => {
      const r = await create(users.host);
      assert.equal(r.status, 201);
      assert.match(r.body.room.code, /^[A-HJ-NP-Z2-9]{6}$/);
      assert.equal(r.body.room.status, 'waiting');
      assert.equal(r.body.room.you, 'for');
      assert.equal(r.body.room.isHost, true);
      assert.equal(r.body.room.topic.title, 'Remote work is better than office work');
      assert.ok(r.body.room.expiresAt);
    });

    it('validates creation input', async () => {
      assert.equal((await create(users.host, { topicId: 'nope' })).status, 400);
      assert.equal((await create(users.host, { topicId: '6af9bc131ecf7c2757683b5e' })).status, 404);
      assert.equal((await create(users.host, { maxRounds: 9 })).status, 400);
      assert.equal((await api('POST', '/api/rooms', users.host)).status, 400);
      assert.equal((await request(srv.base, 'POST', '/api/rooms', { body: { topicId: String(topicId) } })).status, 401);
    });

    it('lets a second player join; the room starts with FOR to speak', async () => {
      const { code } = (await create(users.host)).body.room;
      const lobby = await api('GET', `/api/rooms/${code}`, users.stranger);
      assert.equal(lobby.status, 200, 'waiting rooms are visible so people can join');
      assert.equal(lobby.body.room.you, null);

      const hostJoin = await join(users.host, code);
      assert.equal(hostJoin.body.room.status, 'waiting', "the host 'joining' their own room changes nothing");

      const j = await join(users.guest, code.toLowerCase());
      assert.equal(j.status, 200);
      assert.equal(j.body.room.status, 'active');
      assert.equal(j.body.room.you, 'against');
      assert.equal(j.body.room.currentTurn.side, 'for');
      assert.equal(j.body.room.currentTurn.roundNumber, 1);
      assert.equal(j.body.room.expiresAt, null);
      assert.equal(j.body.room.players.against.name, 'guest');

      assert.equal((await join(users.guest, code)).status, 200, 'joining again is harmless');
      const full = await join(users.stranger, code);
      assert.equal(full.status, 409);
      assert.match(full.body.error, /already has two players/);
      assert.equal((await api('GET', `/api/rooms/${code}`, users.stranger)).body.room.you, null, 'strangers can watch but have no side');
    });

    it('rejects bad and unknown codes', async () => {
      assert.equal((await join(users.guest, 'abc')).status, 400);
      assert.equal((await join(users.guest, 'ZZZZZZ')).status, 404);
    });

    it('lets exactly one of two simultaneous joiners in', async () => {
      const { code } = (await create(users.host)).body.room;
      const results = await Promise.all([join(users.racer1, code), join(users.racer2, code)]);
      assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
      const room = await Room.findOne({ code });
      assert.ok(['racer1', 'racer2'].includes(room.guestName));
    });
  });

  describe('live match over /ws/room', () => {
    let code;
    let host;
    let guest;

    before(async () => {
      code = (await create(users.host)).body.room.code;
      await join(users.guest, code);
      host = await roomClient(srv.roomWsUrl, tok(users.host));
      guest = await roomClient(srv.roomWsUrl, tok(users.guest));
    });
    after(() => {
      host?.close();
      guest?.close();
    });

    it('authenticates the socket; spectators can watch but not play', async () => {
      assert.equal((await roomClient(srv.roomWsUrl, signJwt({ sub: '6af9bc131ecf7c2757683b5e', role: 'user' }))).status, 401);
      const stranger = await roomClient(srv.roomWsUrl, tok(users.stranger));
      stranger.send({ action: 'SUBSCRIBE', code });
      const s = await stranger.waitFor((m) => m.type === 'STATE');
      assert.equal(s.room.you, null);
      stranger.send({ action: 'TURN', code, text: 'Spectator trying to speak.' });
      assert.equal((await stranger.waitFor((m) => m.type === 'ERROR')).code, 'FORBIDDEN');
      stranger.close();
    });

    it('sends state and presence on subscribe', async () => {
      host.send({ action: 'SUBSCRIBE', code });
      guest.send({ action: 'SUBSCRIBE', code });
      const s = await host.waitFor((m) => m.type === 'STATE');
      assert.equal(s.room.you, 'for');
      const p = await host.waitFor((m) => m.type === 'PRESENCE' && m.online.length === 2);
      assert.equal(p.online.length, 2);
    });

    it('enforces turn order and pushes each turn to both players', async () => {
      guest.clear();
      guest.send({ action: 'TURN', code, text: 'Against speaking out of turn.' });
      assert.equal((await guest.waitFor((m) => m.type === 'ERROR')).code, 'NOT_YOUR_TURN');

      host.clear();
      guest.clear();
      host.send({ action: 'TURN', code, text: 'Remote work saves 50 minutes a day because commuting disappears.' });
      assert.equal((await host.waitFor((m) => m.type === 'TURN_ACCEPTED')).late, false);
      const gs = await guest.waitFor((m) => m.type === 'STATE' && m.room.turnIndex === 1);
      assert.equal(gs.room.turns[0].side, 'for');
      assert.equal(gs.room.currentTurn.side, 'against');

      host.clear();
      host.send({ action: 'TURN', code, text: 'Trying to go twice.' });
      assert.equal((await host.waitFor((m) => m.type === 'ERROR')).code, 'NOT_YOUR_TURN');
    });

    it('times out a turn on the server even if the player is silent', async () => {
      await Room.updateOne({ code }, { $set: { turnDeadline: new Date(Date.now() - 60_000) } });
      host.clear();
      const changed = await sweepTimeouts();
      assert.equal(changed.length, 1);
      const s = await host.waitFor((m) => m.type === 'STATE' && m.room.turnIndex === 2);
      assert.equal(s.room.turns[1].timedOut, true);
      assert.equal(s.room.turns[1].side, 'against');
      assert.equal(s.room.currentTurn.roundNumber, 2);
      assert.equal((await sweepTimeouts()).length, 0, 'nothing else is overdue');
    });

    it('records a late argument as a timed-out turn', async () => {
      await Room.updateOne({ code }, { $set: { turnDeadline: new Date(Date.now() - 60_000) } });
      host.clear();
      host.send({ action: 'TURN', code, text: 'This arrives after the deadline.' });
      assert.equal((await host.waitFor((m) => m.type === 'TURN_ACCEPTED')).late, true);
      const room = await Room.findOne({ code });
      assert.equal(room.turns[2].timedOut, true);
      assert.equal(room.turns[2].text, '');
    });

    it('survives a disconnect: presence drops, reconnect restores full state', async () => {
      host.clear();
      guest.close();
      await host.waitFor((m) => m.type === 'PRESENCE' && m.online.length === 1);
      guest = await roomClient(srv.roomWsUrl, tok(users.guest));
      guest.send({ action: 'SUBSCRIBE', code });
      const s = await guest.waitFor((m) => m.type === 'STATE');
      assert.equal(s.room.turns.length, 3);
      assert.equal(s.room.currentTurn.side, 'against');
      await host.waitFor((m) => m.type === 'PRESENCE' && m.online.length === 2);
    });

    it('judges the debate after the last turn and pushes the result to both', async () => {
      host.clear();
      guest.clear();
      guest.send({ action: 'TURN', code, text: 'Collaboration suffers when teams never meet; however, hybrid could work.' });
      await guest.waitFor((m) => m.type === 'STATE' && m.room.status === 'judging');
      const done = await host.waitFor((m) => m.type === 'STATE' && m.room.status === 'completed', 10_000);
      const r = done.room;
      assert.equal(r.judge.source, 'heuristic');
      assert.ok(['for', 'against', 'draw'].includes(r.winner));
      assert.equal(typeof r.scores.for.overall, 'number');
      assert.equal(typeof r.scores.against.overall, 'number');
      assert.ok(r.feedback.for && r.feedback.against);
      assert.equal(r.currentTurn, null);

      guest.clear();
      guest.send({ action: 'TURN', code, text: 'Too late, it is over.' });
      assert.equal((await guest.waitFor((m) => m.type === 'ERROR')).code, 'ROOM_CLOSED');
    });
  });

  describe('quick match', () => {
    let otherTopicId;
    const quick = (u, topic) => api('POST', '/api/rooms/quick', u, topic ? { topicId: String(topic) } : {});
    const mk = (name) => User.create({ username: name, email: `${name}@example.test`, passwordHash: 'x' });
    const reset = () => Room.deleteMany({ quickMatch: true });

    before(async () => {
      otherTopicId = (await Topic.create({ category: 'Tech', title: 'Should coding be compulsory?' }))._id;
    });

    it('opens a searching room when nobody is waiting, then pairs the next player', async () => {
      await reset();
      const [a, b] = [await mk('qm_a'), await mk('qm_b')];
      const first = await quick(a);
      assert.equal(first.status, 201);
      assert.equal(first.body.matched, false);
      assert.equal(first.body.room.status, 'waiting');
      assert.equal(first.body.room.quickMatch, true);
      assert.equal(first.body.room.maxRounds, 3);
      assert.equal(first.body.room.turnTimeLimitSec, 120);
      const ttl = new Date(first.body.room.expiresAt) - Date.now();
      assert.ok(ttl > 9 * 60_000 && ttl <= 10 * 60_000, 'quick searches give up after 10 minutes');

      const second = await quick(b);
      assert.equal(second.status, 200);
      assert.equal(second.body.matched, true);
      assert.equal(second.body.room.code, first.body.room.code);
      assert.equal(second.body.room.status, 'active');
      assert.notEqual(second.body.room.you, first.body.room.you, 'players get opposite sides');
    });

    it('returns the same search if pressed twice', async () => {
      await reset();
      const c = await mk('qm_c');
      const one = await quick(c);
      const two = await quick(c);
      assert.equal(two.body.room.code, one.body.room.code);
      assert.equal(await Room.countDocuments({ quickMatch: true, status: 'waiting' }), 1);
    });

    it('respects a chosen topic; "any topic" matches anyone', async () => {
      await reset();
      const [d, e, f] = [await mk('qm_d'), await mk('qm_e'), await mk('qm_f')];
      const onTopic = await quick(d, topicId);
      assert.equal(onTopic.body.room.topic.id, String(topicId));
      const otherTopic = await quick(e, otherTopicId);
      assert.equal(otherTopic.body.matched, false, 'different topic: no match');
      const any = await quick(f);
      assert.equal(any.body.matched, true);
      assert.equal(any.body.room.code, onTopic.body.room.code, 'any-topic joins the oldest open search');
    });

    it('pairs two players who press at the same moment instead of leaving both waiting', async () => {
      for (let i = 0; i < 5; i++) {
        await reset();
        const [x, y] = [await mk(`qm_x${i}`), await mk(`qm_y${i}`)];
        const [rx, ry] = await Promise.all([quick(x), quick(y)]);
        assert.equal(rx.body.room.code === ry.body.room.code || rx.body.matched || ry.body.matched, true);
        const rooms = await Room.find({ quickMatch: true, status: { $in: ['waiting', 'active'] } });
        assert.equal(rooms.length, 1, `run ${i}: exactly one live room`);
        assert.equal(rooms[0].status, 'active', `run ${i}: and it has started`);
      }
    });

    it('with three simultaneous players, two are paired and one keeps searching', async () => {
      await reset();
      const players = [await mk('qm_t1'), await mk('qm_t2'), await mk('qm_t3')];
      await Promise.all(players.map((p) => quick(p)));
      assert.equal(await Room.countDocuments({ quickMatch: true, status: 'active' }), 1);
      assert.equal(await Room.countDocuments({ quickMatch: true, status: 'waiting' }), 1);
    });

    it('stopping a search cancels it; the next player opens a new one', async () => {
      await reset();
      const [g, h] = [await mk('qm_g'), await mk('qm_h')];
      const s = await quick(g);
      const stop = await api('POST', `/api/rooms/${s.body.room.code}/leave`, g);
      assert.equal(stop.body.room.status, 'cancelled');
      const next = await quick(h);
      assert.equal(next.body.matched, false);
      assert.notEqual(next.body.room.code, s.body.room.code);
    });

    it('validates the topic', async () => {
      assert.equal((await quick(users.stranger, 'nope')).status, 400);
      assert.equal((await quick(users.stranger, '6af9bc131ecf7c2757683b5e')).status, 404);
    });
  });

  describe('leaving', () => {
    it('host leaving a waiting room cancels it', async () => {
      const { code } = (await create(users.host)).body.room;
      const r = await api('POST', `/api/rooms/${code}/leave`, users.host);
      assert.equal(r.body.room.status, 'cancelled');
      assert.equal((await join(users.guest, code)).status, 409);
    });

    it('leaving an active debate forfeits it to the opponent', async () => {
      const { code } = (await create(users.host)).body.room;
      await join(users.guest, code);
      const r = await api('POST', `/api/rooms/${code}/leave`, users.guest);
      assert.equal(r.body.room.status, 'abandoned');
      assert.equal(r.body.room.forfeitedBy, 'against');
      assert.equal(r.body.room.winner, 'for');
      assert.equal((await api('POST', `/api/rooms/${code}/leave`, users.host)).status, 409);
      assert.equal((await api('POST', `/api/rooms/${code}/leave`, users.stranger)).status, 403);
    });
  });
});
