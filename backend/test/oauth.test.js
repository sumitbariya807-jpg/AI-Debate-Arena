import '../test-support/env.js';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { User } from '../src/models/User.js';
import { installMemoryDb } from '../test-support/memoryDb.js';
import { startServer } from '../test-support/server.js';
import { userForIdentity } from '../src/services/oauth.js';

process.env.GOOGLE_CLIENT_ID = 'test-client.apps.googleusercontent.com';
process.env.GOOGLE_CLIENT_SECRET = 'test-secret';
process.env.PUBLIC_APP_URL = 'https://app.example.test';

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const idToken = (claims) => `${b64({ alg: 'none' })}.${b64(claims)}.sig`;

describe('Sign in with Google (OAuth)', () => {
  let srv;
  const people = [];
  let tokenClaims;
  const realFetch = globalThis.fetch;
  before(async () => {
    installMemoryDb();
    // Users collection stand-in for the OAuth code paths
    const match = (u, q) => (q.oauth ? u.oauth?.some((o) => o.provider === q.oauth.$elemMatch.provider && o.sub === q.oauth.$elemMatch.sub) : q.email ? u.email === q.email : q.username ? u.username === q.username : String(u._id) === String(q._id));
    User.findOne = async (q) => people.find((u) => match(u, q)) || null;
    User.exists = async (q) => (people.some((u) => match(u, q)) ? { _id: 1 } : null);
    User.create = async (d) => { const u = { _id: String(people.length + 1).padStart(24, '0'), tokenVersion: 0, ...d }; people.push(u); return u; };
    User.updateOne = async (f, upd) => { const u = people.find((x) => String(x._id) === String(f._id)); if (upd.$push?.oauth) (u.oauth ||= []).push(upd.$push.oauth); Object.assign(u, upd.$set || {}); return { matchedCount: 1 }; };
    const realFindById = User.findById;
    User.findById = (id) => { const u = people.find((x) => String(x._id) === String(id)); return u ? Object.assign(Promise.resolve(u), { select: () => ({ lean: async () => u }) }) : realFindById(id); };
    // Google's token endpoint is simulated; everything else uses the real fetch
    globalThis.fetch = async (url, opts) => {
      if (String(url) === 'https://oauth2.googleapis.com/token') {
        const form = new URLSearchParams(String(opts.body));
        assert.ok(form.get('code_verifier'), 'PKCE verifier sent');
        return new Response(JSON.stringify({ id_token: idToken(tokenClaims) }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      return realFetch(url, opts);
    };
    srv = await startServer();
  });
  after(() => { globalThis.fetch = realFetch; return srv.close(); });

  async function startFlow() {
    const res = await realFetch(`${srv.base}/api/auth/oauth/google?next=/practice`, { redirect: 'manual' });
    assert.equal(res.status, 302);
    const loc = new URL(res.headers.get('location'));
    assert.equal(loc.host, 'accounts.google.com');
    assert.equal(loc.searchParams.get('code_challenge_method'), 'S256');
    assert.equal(loc.searchParams.get('redirect_uri'), 'https://app.example.test/api/auth/oauth/google/callback');
    const cookie = res.headers.get('set-cookie').split(';')[0];
    return { state: loc.searchParams.get('state'), nonce: loc.searchParams.get('nonce'), cookie };
  }
  const callback = (q, cookie) => realFetch(`${srv.base}/api/auth/oauth/google/callback?${new URLSearchParams(q)}`, { redirect: 'manual', headers: cookie ? { cookie } : {} });

  it('lists Google as available and Microsoft as not configured', async () => {
    const r = await (await realFetch(`${srv.base}/api/auth/providers`)).json();
    assert.deepEqual(r, { google: true, microsoft: false });
  });

  it('creates a verified account and signs the user in', async () => {
    const { state, nonce, cookie } = await startFlow();
    tokenClaims = { iss: 'https://accounts.google.com', aud: process.env.GOOGLE_CLIENT_ID, sub: 'g-123', email: 'Priya.S@gmail.com', email_verified: true, name: 'Priya S', nonce, exp: Math.floor(Date.now() / 1000) + 600 };
    const res = await callback({ code: 'abc', state }, cookie);
    assert.equal(res.status, 302);
    assert.equal(res.headers.get('location'), 'https://app.example.test/practice');
    assert.match(res.headers.get('set-cookie'), /ada_session=/);
    const u = people.find((x) => x.email === 'priya.s@gmail.com');
    assert.ok(u && u.emailVerified && u.oauth[0].sub === 'g-123');
  });

  it('rejects a wrong state, a missing cookie, and a token for another app', async () => {
    const { state, nonce, cookie } = await startFlow();
    let res = await callback({ code: 'abc', state: 'forged' }, cookie);
    assert.match(res.headers.get('location'), /oauth_error=/);
    res = await callback({ code: 'abc', state });
    assert.match(res.headers.get('location'), /oauth_error=/);
    const again = await startFlow();
    tokenClaims = { iss: 'https://accounts.google.com', aud: 'someone-else', sub: 'g-9', email: 'x@gmail.com', email_verified: true, nonce: again.nonce, exp: Math.floor(Date.now() / 1000) + 600 };
    res = await callback({ code: 'abc', state: again.state }, again.cookie);
    assert.match(decodeURIComponent(res.headers.get('location')), /invalid sign-in token/);
    void nonce;
  });

  it('never links an existing account through an unverified email', async () => {
    people.push({ _id: 'ffffffffffffffffffffffff', username: 'victim', email: 'victim@example.com', role: 'user', oauth: [] });
    await assert.rejects(userForIdentity({ provider: 'microsoft', sub: 'ms-1', email: 'victim@example.com', emailVerified: false }), /already uses/);
    const linked = await userForIdentity({ provider: 'google', sub: 'g-v', email: 'victim@example.com', emailVerified: true });
    assert.equal(linked.created, false);
    assert.equal(linked.user.username, 'victim');
  });
});
