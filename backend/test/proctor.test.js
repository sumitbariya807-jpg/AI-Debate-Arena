import '../test-support/env.js';
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { User } from '../src/models/User.js';
import { ProctorEvent } from '../src/models/ProctorEvent.js';
import { installMemoryDb } from '../test-support/memoryDb.js';
import { startServer, request, authHeaders } from '../test-support/server.js';
import { recordProctorEvent, MAX_WARNINGS } from '../src/services/proctor.js';

// In-memory stand-ins for the proctoring collection and the user's block field.
function installProctorStore(users) {
  let events = [];
  const matches = (e, q) =>
    String(e.userId) === String(q.userId) && e.kind === q.kind && e.refId === q.refId &&
    (q.type?.$in ? q.type.$in.includes(e.type) : q.type ? e.type === q.type : true);
  ProctorEvent.countDocuments = async (q) => events.filter((e) => matches(e, q)).length;
  ProctorEvent.findOne = (q) => ({
    sort: () => ({ lean: async () => events.filter((e) => matches(e, q)).sort((a, b) => b.createdAt - a.createdAt)[0] || null }),
  });
  ProctorEvent.create = async (doc) => { events.push({ ...doc, createdAt: new Date(doc.at || Date.now()) }); return doc; };
  User.updateOne = async (filter, update) => {
    const u = users.get(String(filter._id));
    if (!u) return { matchedCount: 0 };
    u.proctor ||= {};
    if (filter['proctor.blockedAt'] === null && u.proctor.blockedAt) return { matchedCount: 1 };
    u.proctor.blockedAt = update.$set['proctor.blockedAt'];
    u.proctor.blockedReason = update.$set['proctor.blockedReason'];
    return { matchedCount: 1 };
  };
  return { reset: () => { events = []; }, all: () => events };
}

describe('proctoring: warnings, blocking and enforcement', () => {
  let srv;
  let db;
  let store;
  const users = new Map();
  let userId;
  before(async () => {
    db = installMemoryDb();
    userId = db.addUser();
    // memoryDb keeps users privately; give the proctor code the same lookup
    const realFindById = User.findById;
    User.findById = (id) => {
      const q = realFindById(id);
      return {
        select: () => ({
          lean: async () => {
            const base = await q.select().lean();
            if (!base) return null;
            const extra = users.get(String(id)) || {};
            return { ...base, ...extra };
          },
        }),
      };
    };
    users.set(userId, { proctor: {} });
    store = installProctorStore(users);
    srv = await startServer();
  });
  after(() => srv.close());
  beforeEach(() => { store.reset(); users.get(userId).proctor = {}; });

  it('warns three times, then blocks on the fourth violation', async () => {
    let t = 1_000_000;
    const results = [];
    for (let i = 0; i < 4; i++) {
      t += 10_000; // far enough apart not to be merged as one switch
      results.push(await recordProctorEvent({ userId, kind: 'interview', refId: 'iv1', type: 'tab_hidden', now: t }));
      store.all().at(-1).createdAt = new Date(t);
    }
    assert.deepEqual(results.slice(0, 3).map((r) => [r.strikes, r.warningsLeft, r.blocked]), [[1, 2, false], [2, 1, false], [3, 0, false]]);
    assert.equal(results[3].blocked, true);
    assert.equal(results[3].strikes, MAX_WARNINGS + 1);
    assert.ok(users.get(userId).proctor.blockedAt);
  });

  it('counts blur + hidden from one switch only once', async () => {
    const t = 2_000_000;
    await recordProctorEvent({ userId, kind: 'debate', refId: 'd1', type: 'window_blur', now: t });
    store.all().at(-1).createdAt = new Date(t);
    const second = await recordProctorEvent({ userId, kind: 'debate', refId: 'd1', type: 'tab_hidden', now: t + 500 });
    assert.equal(second.duplicate, true);
    assert.equal(second.strikes, 1);
  });

  it('keeps sessions separate and does not count snapshots as violations', async () => {
    await recordProctorEvent({ userId, kind: 'exam', refId: 'e1', type: 'fullscreen_exit', now: 1 });
    const snap = await recordProctorEvent({ userId, kind: 'exam', refId: 'e1', type: 'snapshot', snapshot: 'data:image/jpeg;base64,AAAA' });
    assert.equal(snap.strikes, 1);
    const other = await recordProctorEvent({ userId, kind: 'exam', refId: 'e2', type: 'fullscreen_exit', now: 2 });
    assert.equal(other.strikes, 1);
  });

  it('drops snapshots that are not small images', async () => {
    await recordProctorEvent({ userId, kind: 'coding', refId: 'c1', type: 'snapshot', snapshot: 'javascript:alert(1)' });
    assert.equal(store.all().length, 0);
  });

  it('refuses proctored activities over HTTP once blocked, and records events via the API', async () => {
    const h = authHeaders(userId);
    const ok = await request(srv.base, 'POST', '/api/proctor/events', { headers: h, body: { kind: 'aptitude', refId: 'q1', type: 'tab_hidden' } });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.strikes, 1);
    assert.equal((await request(srv.base, 'POST', '/api/proctor/events', { headers: h, body: { kind: 'nope', refId: 'q1', type: 'tab_hidden' } })).status, 400);

    users.get(userId).proctor.blockedAt = new Date();
    for (const [method, path, body] of [
      ['POST', '/api/debates', { topicId: new mongoose.Types.ObjectId().toString() }],
      ['POST', '/api/practice/interviews', { role: 'software' }],
      ['POST', '/api/practice/aptitude', { mode: 'random' }],
      ['POST', '/api/rooms', {}],
    ]) {
      const res = await request(srv.base, method, path, { headers: h, body });
      assert.equal(res.status, 403, `${path} should be refused`);
      assert.equal(res.body.code, 'PROCTOR_BLOCKED');
    }
    const status = await request(srv.base, 'GET', '/api/proctor/status', { headers: h });
    assert.equal(status.body.blocked, true);
  });
});
