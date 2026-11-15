import '../test-support/env.js';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { User } from '../src/models/User.js';
import { Topic } from '../src/models/Topic.js';
import { Debate } from '../src/models/Debate.js';
import { signJwt } from '../src/utils/jwt.js';
import { startServer, request } from '../test-support/server.js';
import { skipReason, connectFresh, dropAndDisconnect } from '../test-support/realDb.js';

const MAKE_ADMIN = fileURLToPath(new URL('../scripts/make-admin.mjs', import.meta.url));

describe('Admin API, live roles and make-admin (real MongoDB)', { skip: skipReason }, () => {
  let srv;
  let uri;
  let root;
  let alice;
  let bob;
  // Tokens deliberately carry the WRONG role to prove the database role is used.
  const H = (doc, tokenRole = 'user') => ({
    Authorization: `Bearer ${signJwt({ sub: doc._id.toString(), role: tokenRole })}`,
    'Content-Type': 'application/json',
  });
  const mk = (username, role = 'user', extra = {}) => User.create({ username, email: `${username}@example.test`, passwordHash: 'x', role, ...extra });
  const call = (method, path, headers, body) => request(srv.base, method, path, { headers, body });

  before(async () => {
    uri = await connectFresh(`ada_test_admin_${process.pid}`);
    root = await mk('root_admin', 'admin');
    alice = await mk('alice', 'user', { fullName: 'Alice Smith' });
    bob = await mk('bob');
    for (let i = 0; i < 23; i++) await mk(`filler_${String(i).padStart(2, '0')}`);
    await mk('dot.user');
    srv = await startServer();
  });
  after(async () => {
    await srv?.close();
    await dropAndDisconnect();
  });

  it('authorises with the role stored in the database, not the token', async () => {
    assert.equal((await call('GET', '/api/admin/stats', H(root, 'user'))).status, 200);
    assert.equal((await call('GET', '/api/admin/stats', H(alice, 'admin'))).status, 403);
    const ghost = await mk('ghost', 'admin');
    const headers = H(ghost, 'admin');
    await User.deleteOne({ _id: ghost._id });
    assert.equal((await call('GET', '/api/profile', headers)).status, 401);
  });

  it('lists users with paging, search, role filter and limits', async () => {
    let r = await call('GET', '/api/admin/users', H(root));
    assert.equal(r.body.users.length, 20);
    assert.equal(r.body.total, 27);
    assert.equal(r.body.pages, 2);
    assert.equal((await call('GET', '/api/admin/users?page=2', H(root))).body.users.length, 7);
    assert.equal((await call('GET', '/api/admin/users?q=ALICE', H(root))).body.total, 1);
    assert.equal((await call('GET', '/api/admin/users?q=Smith', H(root))).body.total, 1);
    assert.equal((await call('GET', '/api/admin/users?q=dot.user', H(root))).body.total, 1);
    assert.equal((await call('GET', `/api/admin/users?q=${encodeURIComponent('.*')}`, H(root))).body.total, 0);
    r = await call('GET', '/api/admin/users?role=admin', H(root));
    assert.deepEqual(r.body.users.map((u) => u.username), ['root_admin']);
    assert.equal((await call('GET', '/api/admin/users?limit=500', H(root))).status, 400);
    assert.equal((await call('GET', '/api/admin/users', H(alice))).status, 403);
    assert.doesNotMatch((await call('GET', '/api/admin/users', H(root))).text, /passwordHash/);
  });

  it('counts debates per user and reports AI health', async () => {
    const topic = await Topic.create({ category: 'Tech', title: 'Counting debates topic' });
    await Debate.create({ userId: alice._id, topicId: topic._id, rounds: [{ roundNumber: 1, userArgument: 'a', aiResponse: 'b', aiSource: 'mock' }] });
    await Debate.create({
      userId: alice._id,
      topicId: topic._id,
      status: 'completed',
      completedAt: new Date(),
      rounds: [
        { roundNumber: 1, userArgument: 'a', aiResponse: 'b', aiSource: 'gemini' },
        { roundNumber: 2, userArgument: 'c', aiResponse: 'd', aiSource: 'mock' },
      ],
      judge: { source: 'heuristic', fallbackReason: 'not_configured' },
    });
    const u = (await call('GET', '/api/admin/users?q=alice', H(root))).body.users[0];
    assert.deepEqual(u.debates, { total: 2, completed: 1 });

    const s = (await call('GET', '/api/admin/stats', H(root))).body;
    assert.equal(s.totalDebates, 1);
    assert.equal(s.activeDebates, 1);
    assert.equal(s.totalUsers, 27);
    assert.deepEqual(s.ai.opponentReplies, { gemini: 1, mock: 2 });
    assert.equal(s.ai.judged.heuristic, 1);
    assert.equal(s.ai.judgeFallbackReasons.not_configured, 1);
    assert.equal(s.ai.configured, false);
    assert.ok(s.ai.liveSinceRestart.serverStartedAt);
  });

  it('changes roles with guards, effective immediately', async () => {
    const role = (target, actor, value) => call('PATCH', `/api/admin/users/${target}/role`, H(actor), { role: value });
    let r = await role(alice._id, root, 'admin');
    assert.equal(r.status, 200);
    assert.equal(r.body.changed, true);
    assert.equal((await call('GET', '/api/admin/stats', H(alice, 'user'))).status, 200);
    assert.equal((await role(alice._id, root, 'admin')).body.changed, false);
    assert.equal((await role(root._id, root, 'user')).status, 400); // no self-demotion
    assert.equal((await role(root._id, alice, 'user')).status, 200);
    assert.equal((await call('GET', '/api/admin/stats', H(root, 'admin'))).status, 403);
    assert.equal((await role(alice._id, alice, 'user')).status, 400); // last admin, self
    assert.equal(await User.countDocuments({ role: 'admin' }), 1);
    assert.equal((await role(bob._id, alice, 'superuser')).status, 400);
    assert.equal((await role(new mongoose.Types.ObjectId(), alice, 'admin')).status, 404);
    assert.equal((await role('xyz', alice, 'admin')).status, 400);
    assert.equal((await role(bob._id, bob, 'admin')).status, 403);
  });

  it('make-admin script promotes, demotes, lists and protects the last admin', async () => {
    const run = (...args) => {
      try {
        return { code: 0, out: execFileSync(process.execPath, [MAKE_ADMIN, ...args], { env: { ...process.env, MONGODB_URI: uri }, encoding: 'utf8', stdio: 'pipe' }) };
      } catch (e) {
        return { code: e.status, out: String(e.stdout) + String(e.stderr) };
      }
    };
    assert.match(run('bob').out, /bob is now admin/);
    assert.equal((await User.findById(bob._id)).role, 'admin');
    assert.match(run('bob@example.test').out, /already admin/);
    const missing = run('nobody');
    assert.equal(missing.code, 1);
    assert.match(missing.out, /No user found/);
    const list = run('--list').out;
    assert.match(list, /alice/);
    assert.doesNotMatch(list, /filler/);
    run('bob', '--demote');
    assert.equal((await User.findById(bob._id)).role, 'user');
    const last = run('alice', '--demote');
    assert.equal(last.code, 1);
    assert.match(last.out, /last admin/);
    const usage = run();
    assert.equal(usage.code, 1);
    assert.match(usage.out, /Usage/);
    assert.doesNotMatch(usage.out + list, /mongodb:\/\//);
  });
});
