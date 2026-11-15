import '../test-support/env.js';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { User } from '../src/models/User.js';
import { Topic } from '../src/models/Topic.js';
import { STARTER_TOPICS } from '../scripts/seed-topics.mjs';
import { startServer, request, authHeaders } from '../test-support/server.js';
import { skipReason, connectFresh, dropAndDisconnect } from '../test-support/realDb.js';

const SEED_SCRIPT = fileURLToPath(new URL('../scripts/seed-topics.mjs', import.meta.url));

describe('Topics API and seed script (real MongoDB)', { skip: skipReason }, () => {
  let srv;
  let uri;
  let admin;
  let user;
  before(async () => {
    uri = await connectFresh(`ada_test_topics_${process.pid}`);
    const a = await User.create({ username: 't_admin', email: 'ta@example.test', passwordHash: 'x', role: 'admin' });
    const u = await User.create({ username: 't_user', email: 'tu@example.test', passwordHash: 'x', role: 'user' });
    admin = authHeaders(a._id.toString());
    user = authHeaders(u._id.toString());
    srv = await startServer();
  });
  after(async () => {
    await srv?.close();
    await dropAndDisconnect();
  });

  const post = (h, body) => request(srv.base, 'POST', '/api/topics', { headers: h, body });
  const patch = (id, h, body) => request(srv.base, 'PATCH', `/api/topics/${id}`, { headers: h, body });

  let aiId;
  it('creates topics with normalised whitespace', async () => {
    const r = await post(admin, { category: '  Technology ', title: 'Should   AI be   regulated?', description: '  Think about safety.  ' });
    assert.equal(r.status, 201);
    assert.equal(r.body.topic.title, 'Should AI be regulated?');
    assert.equal(r.body.topic.category, 'Technology');
    assert.equal(r.body.topic.description, 'Think about safety.');
    aiId = r.body.topic._id;
  });

  it('rejects duplicates case-insensitively, including regex characters', async () => {
    assert.equal((await post(admin, { category: 'Technology', title: 'SHOULD AI BE REGULATED?' })).status, 409);
    assert.equal((await post(admin, { category: 'Tech', title: 'Is C++ (2026) faster than Rust?' })).status, 201);
    assert.equal((await post(admin, { category: 'Tech', title: 'is c++ (2026) faster than rust?' })).status, 409);
  });

  it('validates input and requires an admin', async () => {
    assert.equal((await post(admin, { category: 'Tech', title: 'Hi' })).status, 400);
    assert.equal((await post(admin, { category: 'Tech', title: 'A valid motion here', description: 'x'.repeat(601) })).status, 400);
    assert.equal((await post(admin, { title: 'No category motion' })).status, 400);
    assert.equal((await post(user, { category: 'Tech', title: 'User-made motion' })).status, 403);
    assert.equal((await post({}, { category: 'Tech', title: 'Anon motion' })).status, 401);
  });

  it('edits topics with the same rules', async () => {
    const mars = await post(admin, { category: 'Space Exploration', title: 'Should humans colonise Mars?' });
    assert.equal((await patch(aiId, admin, { description: 'Updated context.' })).body.topic.description, 'Updated context.');
    assert.equal((await patch(aiId, admin, { title: 'should ai be regulated?' })).status, 200);
    assert.equal((await patch(aiId, admin, { title: 'Should humans colonise Mars?' })).status, 409);
    assert.equal((await patch(mars.body.topic._id, admin, { category: 'Science' })).body.topic.category, 'Science');
    assert.equal((await patch(aiId, admin, {})).status, 400);
    assert.equal((await patch('abc', admin, { description: 'x' })).status, 400);
    assert.equal((await patch('6af9bc131ecf7c2757683b5e', admin, { description: 'x' })).status, 404);
    assert.equal((await patch(aiId, user, { description: 'hijack' })).status, 403);
  });

  it('seed script: dry run, insert, idempotent re-run, never overwrites edits', async () => {
    const run = (...args) => execFileSync(process.execPath, [SEED_SCRIPT, ...args], { env: { ...process.env, MONGODB_URI: uri }, encoding: 'utf8' });
    const before = await Topic.countDocuments();
    assert.match(run('--dry-run'), /Dry run: 15 to add/);
    assert.equal(await Topic.countDocuments(), before);
    assert.match(run(), /15 added, 0 already present/);
    await Topic.updateOne({ title: STARTER_TOPICS[0].title }, { $set: { description: 'Admin edited this.' } });
    const again = run();
    assert.match(again, /0 added, 15 already present/);
    assert.doesNotMatch(again, /mongodb:\/\//);
    assert.equal((await Topic.findOne({ title: STARTER_TOPICS[0].title })).description, 'Admin edited this.');
  });
});
