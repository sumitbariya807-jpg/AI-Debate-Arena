import '../test-support/env.js';
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { User } from '../src/models/User.js';
import { hashPassword, verifyPassword } from '../src/utils/password.js';
import { loginLimiterByName, loginLimiterByIp, registerLimiterByIp } from '../src/routes/auth.js';
import { oid } from '../test-support/memoryDb.js';
import { startServer, request } from '../test-support/server.js';

describe('password hashing', () => {
  it('verifies correct passwords and rejects wrong ones', async () => {
    const stored = await hashPassword('correct horse');
    assert.equal(await verifyPassword('correct horse', stored), true);
    assert.equal(await verifyPassword('wrong horse', stored), false);
  });

  it('accepts hashes made by the previous (sync) implementation', async () => {
    const { pbkdf2Sync } = await import('node:crypto');
    const salt = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
    const legacy = `${salt}$${pbkdf2Sync('legacy-pass', salt, 120000, 32, 'sha256').toString('hex')}`;
    assert.equal(await verifyPassword('legacy-pass', legacy), true);
  });

  it('returns false instead of throwing for malformed stored hashes', async () => {
    for (const bad of ['', 'nodollar', 'a$b$c', 'salt$nothex!', 'salt$abcd', '$' + 'a'.repeat(64), null, undefined, 42]) {
      assert.equal(await verifyPassword('x', bad), false, `stored=${String(bad)}`);
    }
    assert.equal(await verifyPassword(undefined, await hashPassword('x')), false);
  });
});

describe('login and registration limits', () => {
  let srv;
  let stored;
  const saved = {};
  before(async () => {
    stored = await hashPassword('secret1');
    saved.findOne = User.findOne;
    saved.create = User.create;
    // Only "known" exists; any other name is an unknown user.
    User.findOne = async (q) => {
      const names = q.$or.map((c) => c.email ?? c.username);
      return names.includes('known') ? { _id: oid(), role: 'user', passwordHash: stored } : null;
    };
    User.create = async (doc) => ({ ...doc, _id: oid(), role: 'user' });
    srv = await startServer();
  });
  after(async () => {
    Object.assign(User, saved);
    await srv.close();
  });
  beforeEach(() => {
    loginLimiterByName.reset();
    loginLimiterByIp.reset();
    registerLimiterByIp.reset();
  });

  const login = (emailOrUsername, password) => request(srv.base, 'POST', '/api/auth/login', { body: { emailOrUsername, password } });

  it('blocks the 11th attempt on one account within 15 minutes, even with the right password', async () => {
    for (let i = 0; i < 10; i++) assert.equal((await login('known', 'wrong')).status, 401);
    const blocked = await login('known', 'secret1');
    assert.equal(blocked.status, 429);
    assert.match(blocked.body.error, /Too many login attempts/);
  });

  it('counts the account name case-insensitively', async () => {
    for (let i = 0; i < 10; i++) await login(i % 2 ? 'KNOWN' : 'known', 'wrong');
    assert.equal((await login('Known', 'secret1')).status, 429);
  });

  it('limits one IP spraying many accounts', async () => {
    for (let i = 0; i < 30; i++) assert.equal((await login(`user_${i}`, 'guess')).status, 401);
    const blocked = await login('known', 'secret1');
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.body && (await fetch(srv.base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ emailOrUsername: 'x_y', password: 'p' }) })).headers.get('retry-after')) > 0);
  });

  it('still logs in normally under the limit', async () => {
    const ok = await login('known', 'secret1');
    assert.equal(ok.status, 200);
    assert.ok(ok.body.token);
  });

  it('answers unknown users like wrong passwords', async () => {
    const unknown = await login('nobody_here', 'secret1');
    const wrong = await login('known', 'nope');
    assert.equal(unknown.status, 401);
    assert.deepEqual(unknown.body, wrong.body);
  });

  it('limits registrations per IP', async () => {
    const register = (i) =>
      request(srv.base, 'POST', '/api/auth/register', { body: { username: `new_user_${i}`, email: `n${i}@example.test`, password: 'secret123', acceptTerms: true } });
    for (let i = 0; i < 10; i++) assert.equal((await register(i)).status, 201);
    assert.equal((await register(10)).status, 429);
  });

  it('rejects absurdly long passwords before hashing', async () => {
    assert.equal((await login('known', 'x'.repeat(201))).status, 400);
    const reg = await request(srv.base, 'POST', '/api/auth/register', { body: { username: 'longpw', email: 'l@example.test', password: 'x'.repeat(201), acceptTerms: true } });
    assert.equal(reg.status, 400);
  });
});
