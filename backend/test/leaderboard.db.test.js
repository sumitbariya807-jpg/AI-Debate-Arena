import '../test-support/env.js';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { User } from '../src/models/User.js';
import { Topic } from '../src/models/Topic.js';
import { Debate } from '../src/models/Debate.js';
import { startServer, request } from '../test-support/server.js';
import { skipReason, connectFresh, dropAndDisconnect } from '../test-support/realDb.js';

describe('Leaderboard (real MongoDB)', { skip: skipReason }, () => {
  let srv;
  let topicId;
  const mkUser = (username) => User.create({ username, email: `${username}@example.test`, passwordHash: 'x' });
  const completed = (userId, overall, winner) =>
    Debate.create({
      userId,
      topicId,
      status: 'completed',
      completedAt: new Date(),
      score: { logic: overall, factAccuracy: overall, persuasiveness: overall, communication: overall, rebuttal: overall, overall },
      winner,
      rounds: [{ roundNumber: 1, userArgument: 'a', aiResponse: 'b', aiSource: 'mock' }],
    });

  before(async () => {
    await connectFresh(`ada_test_leaderboard_${process.pid}`);
    topicId = (await Topic.create({ category: 'Tech', title: 'Leaderboard topic' }))._id;

    const lucky = await mkUser('lucky_once'); // one perfect debate: must NOT be ranked
    await completed(lucky._id, 10, 'user');

    const steady = await mkUser('steady');
    for (const s of [8, 7, 9]) await completed(steady._id, s, 'user');

    const solid = await mkUser('solid');
    for (const [s, w] of [[8, 'user'], [8, 'ai'], [8, 'draw'], [8, 'user']]) await completed(solid._id, s, w);

    const weak = await mkUser('weak');
    for (const s of [3, 4, 5]) await completed(weak._id, s, 'ai');
    // An unfinished debate and an unscored legacy one must be ignored
    await Debate.create({ userId: weak._id, topicId, rounds: [] });
    await Debate.create({ userId: weak._id, topicId, completedAt: new Date(), rounds: [] });

    const gone = await mkUser('deleted_player');
    for (const s of [9.5, 9.5, 9.5]) await completed(gone._id, s, 'user');
    await User.deleteOne({ _id: gone._id });

    srv = await startServer();
  });
  after(async () => {
    await srv?.close();
    await dropAndDisconnect();
  });

  it('ranks only players with enough completed debates, best average first', async () => {
    const r = await request(srv.base, 'GET', '/api/leaderboard');
    assert.equal(r.status, 200);
    assert.equal(r.body.minDebates, 3);
    assert.deepEqual(r.body.leaderboard.map((x) => x.username), ['steady', 'solid', 'weak']);
    assert.equal(r.body.unrankedPlayers, 1); // lucky_once
  });

  it('reports correct per-player stats', async () => {
    const { body } = await request(srv.base, 'GET', '/api/leaderboard');
    const steady = body.leaderboard.find((x) => x.username === 'steady');
    assert.equal(steady.totalDebates, 3);
    assert.equal(steady.wins, 3);
    assert.equal(steady.averageScore, 8);
    assert.equal(steady.bestScore, 9);
    assert.equal(steady.winRate, 100);
    const solid = body.leaderboard.find((x) => x.username === 'solid');
    assert.equal(solid.wins, 2);
    assert.equal(solid.draws, 1);
    assert.equal(solid.winRate, 50);
    const weak = body.leaderboard.find((x) => x.username === 'weak');
    assert.equal(weak.totalDebates, 3, 'unfinished and unscored debates are ignored');
  });

  it('breaks average-score ties on wins', async () => {
    const tie = await mkUser('tie_more_wins');
    for (const w of ['user', 'user', 'user', 'user']) await completed(tie._id, 8, w);
    const { body } = await request(srv.base, 'GET', '/api/leaderboard');
    const names = body.leaderboard.map((x) => x.username);
    assert.ok(names.indexOf('tie_more_wins') < names.indexOf('solid'));
    assert.ok(!names.includes('deleted_player'));
    assert.ok(body.leaderboard.every((x) => mongoose.isValidObjectId(String(x.userId))));
  });
});
