import '../test-support/env.js';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { User } from '../src/models/User.js';
import { Topic } from '../src/models/Topic.js';
import { hashPassword } from '../src/utils/password.js';
import { installMemoryDb, oid } from '../test-support/memoryDb.js';
import { startServer, request, authHeaders } from '../test-support/server.js';

describe('API error handling and auth basics', () => {
  let srv;
  let db;
  let userId;
  before(async () => {
    db = installMemoryDb();
    userId = db.addUser();
    srv = await startServer();
  });
  after(() => srv.close());

  const noStack = (res) => assert.doesNotMatch(res.text, /at .*\.js:\d+/);

  it('rejects a malformed :id with 400 and keeps running', async () => {
    const res = await request(srv.base, 'GET', '/api/debates/abc', { headers: authHeaders(userId) });
    assert.equal(res.status, 400);
    noStack(res);
  });

  it('rejects fake topic ids, missing topicId and unknown topics', async () => {
    const h = authHeaders(userId);
    assert.equal((await request(srv.base, 'POST', '/api/debates', { headers: h, body: { topicId: 'seed-1' } })).status, 400);
    assert.equal((await request(srv.base, 'POST', '/api/debates', { headers: h, body: {} })).status, 400);
    assert.equal((await request(srv.base, 'POST', '/api/debates', { headers: h, body: { topicId: oid() } })).status, 404);
  });

  it('returns 400 for malformed JSON', async () => {
    const res = await request(srv.base, 'POST', '/api/debates', { headers: authHeaders(userId), raw: '{bad' });
    assert.equal(res.status, 400);
    assert.equal(res.body.error, 'Malformed JSON body');
  });

  it('maps a Mongoose ValidationError to 400 with field messages', async () => {
    const realError = new User({}).validateSync();
    const saved = { findOne: User.findOne, create: User.create };
    User.findOne = async () => null;
    User.create = async () => {
      throw realError;
    };
    try {
      const res = await request(srv.base, 'POST', '/api/auth/register', { body: { username: 'carol', email: 'c@x.com', password: 'secret123', acceptTerms: true } });
      assert.equal(res.status, 400);
      assert.equal(res.body.error, 'Validation failed');
    } finally {
      Object.assign(User, saved);
    }
  });

  it('maps a duplicate-key race on register to 409', async () => {
    const saved = { findOne: User.findOne, create: User.create };
    User.findOne = async () => null;
    User.create = async () => {
      throw Object.assign(new Error('E11000'), { code: 11000, keyPattern: { email: 1 } });
    };
    try {
      const res = await request(srv.base, 'POST', '/api/auth/register', { body: { username: 'alice', email: 'a@x.com', password: 'secret123', acceptTerms: true } });
      assert.equal(res.status, 409);
    } finally {
      Object.assign(User, saved);
    }
  });

  it('hides internal error details behind a generic 500', async () => {
    const original = User.findById;
    User.findById = (id) => ({
      select: (fields) => (fields === '-passwordHash' ? Promise.reject(new Error('secret internal detail')) : original(id).select()),
    });
    try {
      const res = await request(srv.base, 'GET', '/api/profile', { headers: authHeaders(userId) });
      assert.equal(res.status, 500);
      assert.equal(res.body.error, 'Internal server error');
      assert.doesNotMatch(res.text, /secret internal detail/);
    } finally {
      User.findById = original;
    }
  });

  it('returns JSON 404 for unknown API routes', async () => {
    const res = await request(srv.base, 'GET', '/api/nope');
    assert.equal(res.status, 404);
    assert.match(res.body.error, /Route not found/);
  });

  it('registers with a blank full name and logs in', async () => {
    const saved = { findOne: User.findOne, create: User.create };
    const passwordHash = await hashPassword('secret123');
    User.findOne = async () => null;
    User.create = async (doc) => ({ ...doc, _id: oid(), role: 'user' });
    try {
      const reg = await request(srv.base, 'POST', '/api/auth/register', { body: { fullName: '', username: 'bob', email: 'b@x.com', password: 'secret123', acceptTerms: true } });
      assert.equal(reg.status, 201);
      User.findOne = async () => ({ _id: oid(), role: 'user', passwordHash });
      const ok = await request(srv.base, 'POST', '/api/auth/login', { body: { emailOrUsername: 'bob', password: 'secret123' } });
      assert.equal(ok.status, 200);
      assert.ok(ok.body.token);
      const bad = await request(srv.base, 'POST', '/api/auth/login', { body: { emailOrUsername: 'bob', password: 'nope' } });
      assert.equal(bad.status, 401);
    } finally {
      Object.assign(User, saved);
    }
  });

  it('rejects tokens for missing or deleted users', async () => {
    assert.equal((await request(srv.base, 'GET', '/api/profile')).status, 401);
    assert.equal((await request(srv.base, 'GET', '/api/profile', { headers: authHeaders(oid()) })).status, 401);
    assert.equal((await request(srv.base, 'GET', '/api/profile', { headers: { Authorization: 'Bearer junk' } })).status, 401);
  });

  it('lists topics publicly', async () => {
    const original = Topic.find;
    Topic.find = () => ({ sort: async () => [] });
    try {
      const res = await request(srv.base, 'GET', '/api/topics');
      assert.equal(res.status, 200);
      assert.deepEqual(res.body.topics, []);
    } finally {
      Topic.find = original;
    }
  });

  it('reports health as 503 when the database is not connected', async () => {
    const res = await request(srv.base, 'GET', '/health');
    assert.equal(res.status, 503);
    assert.equal(res.body.db, 'disconnected');
  });

  it('never allows CORS from arbitrary origins', async () => {
    const res = await fetch(srv.base + '/api/topics', { method: 'OPTIONS', headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'GET' } });
    assert.notEqual(res.headers.get('access-control-allow-origin'), '*');
    assert.notEqual(res.headers.get('access-control-allow-origin'), 'https://evil.example');
    const ok = await fetch(srv.base + '/api/topics', { method: 'OPTIONS', headers: { Origin: 'http://localhost:5173', 'Access-Control-Request-Method': 'GET' } });
    assert.equal(ok.headers.get('access-control-allow-origin'), 'http://localhost:5173');
  });
});
