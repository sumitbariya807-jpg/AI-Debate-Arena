import '../test-support/env.js';
import http from 'node:http';
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { aiHealth, recordAiOutcome, recordProbe, _resetAiHealth } from '../src/services/ai/health.js';
import { User } from '../src/models/User.js';
import { signJwt } from '../src/utils/jwt.js';
import { startServer, request } from '../test-support/server.js';
import { skipReason, connectFresh, dropAndDisconnect } from '../test-support/realDb.js';

describe('AI health monitor (no DB)', () => {
  let savedKey;
  let hook;
  let received;
  before(async () => {
    savedKey = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = 'test-key';
    received = [];
    hook = http.createServer((req, res) => {
      let b = '';
      req.on('data', (c) => (b += c)).on('end', () => {
        received.push(JSON.parse(b));
        res.end('ok');
      });
    });
    await new Promise((r) => hook.listen(0, '127.0.0.1', r));
    process.env.ALERT_WEBHOOK_URL = `http://127.0.0.1:${hook.address().port}/hook`;
  });
  after(() => {
    if (savedKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = savedKey;
    delete process.env.ALERT_WEBHOOK_URL;
    hook.close();
  });
  beforeEach(async () => {
    await new Promise((r) => setTimeout(r, 150)); // let a previous test's alert arrive first
    _resetAiHealth();
    received.length = 0;
  });

  it('reports not_configured without a key', () => {
    delete process.env.GEMINI_API_KEY;
    assert.equal(aiHealth().status, 'not_configured');
    process.env.GEMINI_API_KEY = 'test-key';
  });

  it('is ok when calls succeed and degraded when many fail', () => {
    for (let i = 0; i < 6; i++) recordAiOutcome(true);
    assert.equal(aiHealth().status, 'ok');
    recordAiOutcome(false, 'timeout');
    recordAiOutcome(true);
    for (let i = 0; i < 3; i++) recordAiOutcome(false, 'timeout'); // 4 of 11 failed (36%)
    assert.equal(aiHealth().status, 'ok', 'below 40% is still ok');
    recordAiOutcome(false, 'timeout'); // 5 of 12 (42%)
    assert.equal(aiHealth().status, 'degraded');
    assert.match(aiHealth().message, /timeout/);
  });

  it('goes down on config errors (e.g. a retired model) and alerts the webhook once', async () => {
    recordAiOutcome(true);
    recordAiOutcome(false, 'config');
    assert.equal(aiHealth().status, 'down');
    recordAiOutcome(false, 'config');
    await new Promise((r) => setTimeout(r, 200));
    assert.equal(received.length, 1, 'one alert, not one per failure');
    assert.match(received[0].text, /Gemini is down/);
    assert.equal(received[0].content, received[0].text, 'works for Slack and Discord');
  });

  it('flags a failed start-up probe before any user hits it', async () => {
    recordProbe({ ok: false, kind: 'config', message: 'models/gemini-1.5-pro is not found. Model may be retired' });
    const h = aiHealth();
    assert.equal(h.status, 'down');
    assert.match(h.message, /Start-up check failed/);
  });
});

describe('daily AI quota (real MongoDB)', { skip: skipReason }, () => {
  let srv;
  let user;
  let admin;
  before(async () => {
    process.env.AI_DAILY_LIMIT = '3';
    await connectFresh(`ada_test_quota_${process.pid}`);
    user = await User.create({ username: 'q_user', email: 'qu@example.test', passwordHash: 'x' });
    admin = await User.create({ username: 'q_admin', email: 'qa@example.test', passwordHash: 'x', role: 'admin' });
    srv = await startServer();
  });
  after(async () => {
    delete process.env.AI_DAILY_LIMIT;
    await srv?.close();
    await dropAndDisconnect();
  });
  const H = (u) => ({ Authorization: `Bearer ${signJwt({ sub: String(u._id), role: u.role })}` });

  it('blocks AI requests over the daily limit, but not admins or non-AI features', async () => {
    const check = (u) => request(srv.base, 'POST', '/api/practice/fact-check', { headers: H(u), body: { text: 'The earth orbits the sun.' } });
    for (let i = 0; i < 3; i++) assert.equal((await check(user)).status, 200);
    const over = await check(user);
    assert.equal(over.status, 429);
    assert.equal(over.body.code, 'AI_QUOTA');
    assert.equal((await check(admin)).status, 200, 'admins are exempt');
    assert.equal((await request(srv.base, 'GET', '/api/practice/aptitude/catalog', { headers: H(user) })).status, 200, 'non-AI features still work');
    const usage = await request(srv.base, 'GET', '/api/me/ai-usage', { headers: H(user) });
    assert.deepEqual(usage.body, { used: 4, limit: 3 });
  });
});
