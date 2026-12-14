import '../test-support/env.js';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { installMemoryDb } from '../test-support/memoryDb.js';
import { startServer, request, authHeaders } from '../test-support/server.js';

describe('admin user control endpoints', () => {
  let srv;
  let db;
  let userId;
  let adminId;
  before(async () => {
    db = installMemoryDb();
    userId = db.addUser('user');
    adminId = db.addUser('admin');
    srv = await startServer();
  });
  after(() => srv.close());

  it('refuses every new admin action to regular users', async () => {
    const h = authHeaders(userId);
    for (const [m, p] of [['GET', `/api/admin/users/${adminId}/overview`], ['POST', `/api/admin/users/${adminId}/block`], ['POST', `/api/admin/users/${adminId}/unblock`], ['DELETE', `/api/admin/users/${adminId}`]]) {
      const res = await request(srv.base, m, p, { headers: h, body: m === 'GET' ? undefined : {} });
      assert.equal(res.status, 403, `${m} ${p}`);
    }
  });

  it('stops an admin from blocking or deleting their own account', async () => {
    const h = authHeaders(adminId, 'admin');
    const block = await request(srv.base, 'POST', `/api/admin/users/${adminId}/block`, { headers: h, body: {} });
    assert.equal(block.status, 400);
    const del = await request(srv.base, 'DELETE', `/api/admin/users/${adminId}`, { headers: h });
    assert.equal(del.status, 400);
  });

  it('rejects malformed user ids', async () => {
    const res = await request(srv.base, 'GET', '/api/admin/users/not-an-id/overview', { headers: authHeaders(adminId, 'admin') });
    assert.equal(res.status, 400);
  });
});
