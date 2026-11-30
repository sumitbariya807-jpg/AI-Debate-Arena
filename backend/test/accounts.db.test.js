import '../test-support/env.js';
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { User } from '../src/models/User.js';
import { QuizAttempt } from '../src/models/Practice.js';
import { StudyPlan } from '../src/models/StudyPlan.js';
import { EmailOutbox } from '../src/services/email.js';
import { registerLimiterByIp, loginLimiterByIp, loginLimiterByName } from '../src/routes/auth.js';
import { connectWs, startServer } from '../test-support/server.js';
import { skipReason, connectFresh, dropAndDisconnect } from '../test-support/realDb.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

describe('accounts, sessions and privacy (real MongoDB)', { skip: skipReason }, () => {
  let srv;
  // Minimal cookie-aware client
  function client() {
    let cookie = '';
    return {
      get cookie() {
        return cookie;
      },
      async call(method, path, body, { csrf = true, headers = {} } = {}) {
        const res = await fetch(srv.base + path, {
          method,
          headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...(csrf ? { 'x-ada-request': '1' } : {}), ...headers },
          body: body === undefined ? undefined : JSON.stringify(body),
        });
        const set = res.headers.getSetCookie?.() || [];
        for (const c of set) {
          const [pair] = c.split(';');
          if (pair.startsWith('ada_session=')) cookie = pair.endsWith('=') ? '' : pair;
        }
        return { status: res.status, body: await res.json().catch(() => null), setCookie: set.join('\n') };
      },
    };
  }
  const latestEmail = async (kind) => {
    for (let i = 0; i < 20; i++) {
      const e = await EmailOutbox.findOne({ kind }).sort({ $natural: -1 }).lean();
      if (e) return e;
      await wait(50);
    }
    return null;
  };
  const tokenIn = (link) => new URL(link).searchParams.get('token');

  before(async () => {
    await connectFresh(`ada_test_accounts_${process.pid}`);
    srv = await startServer();
  });
  // Every test signs up fresh accounts; keep the per-IP limits out of the way
  beforeEach(() => {
    registerLimiterByIp.reset();
    loginLimiterByIp.reset();
    loginLimiterByName.reset();
  });
  after(async () => {
    await srv?.close();
    await dropAndDisconnect();
  });

  it('requires accepting the terms and an 8+ character password', async () => {
    const c = client();
    const noTerms = await c.call('POST', '/api/auth/register', { username: 'acc_a', email: 'a@example.test', password: 'longenough1' });
    assert.equal(noTerms.status, 400);
    const short = await c.call('POST', '/api/auth/register', { username: 'acc_a', email: 'a@example.test', password: 'short1', acceptTerms: true });
    assert.equal(short.status, 400);
  });

  it('signs up with an httpOnly cookie, sends a verification email, and verifies', async () => {
    const c = client();
    const reg = await c.call('POST', '/api/auth/register', { username: 'acc_b', email: 'B@Example.test', password: 'longenough1', acceptTerms: true });
    assert.equal(reg.status, 201);
    assert.match(reg.setCookie, /ada_session=.+HttpOnly/i);
    assert.match(reg.setCookie, /SameSite=Lax/i);
    const me = await c.call('GET', '/api/profile', undefined, { csrf: false });
    assert.equal(me.status, 200);
    assert.equal(me.body.user.email, 'b@example.test', 'email stored lower-case');
    assert.equal(me.body.user.emailVerified, false);
    assert.ok(me.body.user.termsAcceptedAt);
    assert.equal(me.body.user.resetTokenHash, undefined, 'secrets never sent');

    const mail = await latestEmail('verify');
    assert.ok(mail, 'verification email stored in the outbox');
    assert.equal(mail.to, 'b@example.test');
    assert.equal((await c.call('POST', '/api/auth/verify', { token: 'x'.repeat(43) })).status, 400);
    const ok = await c.call('POST', '/api/auth/verify', { token: tokenIn(mail.link) });
    assert.equal(ok.status, 200);
    assert.equal((await c.call('POST', '/api/auth/verify', { token: tokenIn(mail.link) })).status, 400, 'single use');
    assert.equal((await User.findOne({ username: 'acc_b' }).lean()).emailVerified, true);
  });

  it('blocks cookie-authenticated writes without the CSRF header', async () => {
    const c = client();
    await c.call('POST', '/api/auth/register', { username: 'acc_c', email: 'c@example.test', password: 'longenough1', acceptTerms: true });
    const blocked = await c.call('PATCH', '/api/me/profile', { bio: 'hi' }, { csrf: false });
    assert.equal(blocked.status, 403);
    assert.equal(blocked.body.code, 'CSRF');
    assert.equal((await c.call('PATCH', '/api/me/profile', { bio: 'hi' })).status, 200);
  });

  it('logs out, and "sign out everywhere" invalidates every old token', async () => {
    const a = client();
    const reg = await a.call('POST', '/api/auth/register', { username: 'acc_d', email: 'd@example.test', password: 'longenough1', acceptTerms: true });
    const bearer = reg.body.token;
    const b = client();
    await b.call('POST', '/api/auth/login', { emailOrUsername: 'acc_d', password: 'longenough1' });
    assert.equal((await b.call('GET', '/api/profile', undefined, { csrf: false })).status, 200);

    const out = await b.call('POST', '/api/auth/logout');
    assert.match(out.setCookie, /ada_session=;/);
    assert.equal((await b.call('GET', '/api/profile', undefined, { csrf: false })).status, 401);

    assert.equal((await a.call('POST', '/api/auth/logout-all')).status, 200);
    const old = await fetch(`${srv.base}/api/profile`, { headers: { authorization: `Bearer ${bearer}` } });
    assert.equal(old.status, 401, 'old bearer token rejected');
    const ws = await connectWs(srv.wsUrl, bearer);
    assert.equal(ws.status, 401, 'old token rejected for WebSockets too');
  });

  it('accepts the session cookie for WebSockets', async () => {
    const c = client();
    await c.call('POST', '/api/auth/register', { username: 'acc_ws', email: 'ws@example.test', password: 'longenough1', acceptTerms: true });
    const { WebSocket } = await import('ws');
    const opened = await new Promise((resolve) => {
      const sock = new WebSocket(srv.wsUrl, ['debate-v1'], { headers: { cookie: c.cookie } });
      sock.on('open', () => {
        sock.close();
        resolve(true);
      });
      sock.on('unexpected-response', (_q, r) => resolve(r.statusCode));
      sock.on('error', () => {});
    });
    assert.equal(opened, true);
  });

  it('resets a forgotten password with a single-use link', async () => {
    const c = client();
    await c.call('POST', '/api/auth/register', { username: 'acc_e', email: 'e@example.test', password: 'oldpassword1', acceptTerms: true });
    const unknown = await c.call('POST', '/api/auth/forgot', { email: 'nobody@example.test' });
    const known = await c.call('POST', '/api/auth/forgot', { email: 'E@example.test' });
    assert.equal(unknown.status, 200);
    assert.deepEqual(unknown.body, known.body, 'same answer whether or not the account exists');
    const mail = await latestEmail('reset');
    assert.equal(mail.to, 'e@example.test');
    const token = tokenIn(mail.link);

    assert.equal((await c.call('POST', '/api/auth/reset', { token, password: 'short' })).status, 400);
    const other = client();
    const reset = await other.call('POST', '/api/auth/reset', { token, password: 'newpassword1' });
    assert.equal(reset.status, 200);
    assert.ok(other.cookie, 'signed in after reset');
    assert.equal((await c.call('GET', '/api/profile', undefined, { csrf: false })).status, 401, 'other sessions signed out');
    assert.equal((await other.call('POST', '/api/auth/reset', { token, password: 'another1234' })).status, 400, 'single use');
    assert.equal((await c.call('POST', '/api/auth/login', { emailOrUsername: 'acc_e', password: 'oldpassword1' })).status, 401);
    assert.equal((await c.call('POST', '/api/auth/login', { emailOrUsername: 'acc_e', password: 'newpassword1' })).status, 200);
  });

  it('expires reset links', async () => {
    const c = client();
    await c.call('POST', '/api/auth/register', { username: 'acc_f', email: 'f@example.test', password: 'oldpassword1', acceptTerms: true });
    await c.call('POST', '/api/auth/forgot', { email: 'f@example.test' });
    const mail = await latestEmail('reset');
    await User.updateOne({ username: 'acc_f' }, { $set: { resetTokenExpires: new Date(Date.now() - 1000) } });
    const r = await c.call('POST', '/api/auth/reset', { token: tokenIn(mail.link), password: 'newpassword1' });
    assert.equal(r.status, 400);
    assert.equal(r.body.code, 'TOKEN_INVALID');
  });

  it('changes the password and signs out other devices', async () => {
    const a = client();
    await a.call('POST', '/api/auth/register', { username: 'acc_g', email: 'g@example.test', password: 'oldpassword1', acceptTerms: true });
    const b = client();
    await b.call('POST', '/api/auth/login', { emailOrUsername: 'acc_g', password: 'oldpassword1' });
    assert.equal((await a.call('PATCH', '/api/me/password', { currentPassword: 'wrong-one', newPassword: 'newpassword1' })).status, 401);
    assert.equal((await a.call('PATCH', '/api/me/password', { currentPassword: 'oldpassword1', newPassword: 'newpassword1' })).status, 200);
    assert.equal((await a.call('GET', '/api/profile', undefined, { csrf: false })).status, 200, 'this device stays signed in');
    assert.equal((await b.call('GET', '/api/profile', undefined, { csrf: false })).status, 401, 'other device signed out');
  });

  it('exports all personal data without secrets', async () => {
    const c = client();
    await c.call('POST', '/api/auth/register', { username: 'acc_h', email: 'h@example.test', password: 'longenough1', acceptTerms: true });
    await c.call('POST', '/api/practice/plan', { weeks: 1 });
    const r = await c.call('GET', '/api/me/export', undefined, { csrf: false });
    assert.equal(r.status, 200);
    assert.equal(r.body.account.username, 'acc_h');
    assert.ok(r.body.studyPlan?.days?.length === 7);
    const text = JSON.stringify(r.body);
    assert.ok(!text.includes('passwordHash') && !text.includes('tokenVersion'), 'no secrets in export');
  });

  it('deletes the account and its data after confirmation', async () => {
    const c = client();
    await c.call('POST', '/api/auth/register', { username: 'acc_i', email: 'i@example.test', password: 'longenough1', acceptTerms: true });
    await c.call('POST', '/api/practice/plan', { weeks: 1 });
    const user = await User.findOne({ username: 'acc_i' }).lean();
    await QuizAttempt.create({ userId: user._id, category: 'mixed', questionIds: ['x'], total: 1, status: 'in_progress' }).catch(() => {});
    assert.equal((await c.call('DELETE', '/api/me', { password: 'longenough1' })).status, 400, 'needs the word DELETE');
    assert.equal((await c.call('DELETE', '/api/me', { password: 'wrong', confirm: 'DELETE' })).status, 401);
    const del = await c.call('DELETE', '/api/me', { password: 'longenough1', confirm: 'DELETE' });
    assert.equal(del.status, 200);
    assert.equal(await User.countDocuments({ username: 'acc_i' }), 0);
    assert.equal(await StudyPlan.countDocuments({ userId: user._id }), 0);
    assert.equal(await QuizAttempt.countDocuments({ userId: user._id }), 0);
    assert.equal((await c.call('GET', '/api/profile', undefined, { csrf: false })).status, 401);
  });

  it('records terms acceptance for older accounts', async () => {
    const c = client();
    await c.call('POST', '/api/auth/register', { username: 'acc_j', email: 'j@example.test', password: 'longenough1', acceptTerms: true });
    await User.updateOne({ username: 'acc_j' }, { $set: { termsAcceptedAt: null } });
    assert.equal((await c.call('POST', '/api/me/consent')).status, 200);
    assert.ok((await User.findOne({ username: 'acc_j' }).lean()).termsAcceptedAt);
  });
});
