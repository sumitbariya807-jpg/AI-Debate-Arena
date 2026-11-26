import '../test-support/env.js';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { User } from '../src/models/User.js';
import { Question } from '../src/models/Assessment.js';
import { ensureAssessmentSeed } from '../src/services/assessmentSeed.js';
import { parseCsv, csvToObjects } from '../src/utils/csv.js';
import { signJwt } from '../src/utils/jwt.js';
import { startServer, request } from '../test-support/server.js';
import { skipReason, connectFresh, dropAndDisconnect } from '../test-support/realDb.js';

describe('CSV parser (no DB)', () => {
  it('handles quotes, escaped quotes, embedded commas and newlines', () => {
    const rows = parseCsv('a,b,c\r\n"x, y","say ""hi""","line1\nline2"\n\n1,2,3');
    assert.deepEqual(rows, [['a', 'b', 'c'], ['x, y', 'say "hi"', 'line1\nline2'], ['1', '2', '3']]);
  });
  it('maps rows to lower-cased headers and strips a BOM', () => {
    const { headers, rows } = csvToObjects('﻿Category,Text\nverbal, hello ');
    assert.deepEqual(headers, ['category', 'text']);
    assert.deepEqual(rows, [{ category: 'verbal', text: 'hello' }]);
  });
});

describe('question import and client error reports (real MongoDB)', { skip: skipReason }, () => {
  let srv;
  let admin;
  let user;
  const H = (u) => (u ? { Authorization: `Bearer ${signJwt({ sub: u._id.toString(), role: u.role })}` } : {});
  const api = (method, path, u, body) => request(srv.base, method, path, { headers: { 'Content-Type': 'application/json', ...H(u) }, body });
  const CSV = [
    'category,topic,difficulty,text,option_a,option_b,option_c,option_d,answer,explanation',
    'quantitative,percentages,easy,What is 50% of 80?,20,40,60,80,B,Half of 80 is 40.',
    'verbal,synonyms,easy,"Synonym of ""rapid""?",Slow,Quick,Late,Calm,2,Rapid means quick.',
    'quantitative,percentages,easy,What is 50% of 80?,20,40,60,80,B,duplicate row',
    'history,dates,easy,Year of X?,1,2,,,A,',
    'logical,series,medium,Next: 1 2 4 8?,10,12,16,18,Z,',
    'logical,series,impossible,Next: 1 3 5?,6,7,8,9,B,',
  ].join('\n');

  before(async () => {
    delete process.env.DISABLE_PROGRESS;
    await connectFresh(`ada_test_import_${process.pid}`);
    await ensureAssessmentSeed();
    admin = await User.create({ username: 'im_admin', email: 'ima@example.test', passwordHash: 'x', role: 'admin' });
    user = await User.create({ username: 'im_user', email: 'imu@example.test', passwordHash: 'x' });
    srv = await startServer();
  });
  after(async () => {
    await srv?.close();
    await dropAndDisconnect();
  });

  it('validates rows, previews with dryRun and imports the valid ones', async () => {
    assert.equal((await api('POST', '/api/admin/assessments/questions/import', user, { csv: CSV })).status, 403);
    const before = await Question.countDocuments();
    const dry = await api('POST', '/api/admin/assessments/questions/import', admin, { csv: CSV, dryRun: true });
    assert.equal(dry.status, 200);
    assert.deepEqual([dry.body.rows, dry.body.valid, dry.body.created], [6, 2, 0]);
    assert.deepEqual(dry.body.errors.map((e) => e.line), [4, 5, 6, 7]);
    assert.match(dry.body.errors.find((e) => e.line === 5).error, /unknown "history"/);
    assert.match(dry.body.errors.find((e) => e.line === 6).error, /answer/);
    assert.match(dry.body.errors.find((e) => e.line === 7).error, /difficulty/);
    assert.equal(await Question.countDocuments(), before, 'dry run writes nothing');

    const real = await api('POST', '/api/admin/assessments/questions/import', admin, { csv: CSV });
    assert.equal(real.status, 201);
    assert.equal(real.body.created, 2);
    const q = await Question.findOne({ text: 'Synonym of "rapid"?' }).lean();
    assert.deepEqual([q.answer, q.options[q.answer], q.category], [1, 'Quick', 'verbal']);

    const again = await api('POST', '/api/admin/assessments/questions/import', admin, { csv: CSV });
    assert.deepEqual([again.body.created, again.body.skipped], [0, 2], 'existing questions are skipped');
  });

  it('rejects a CSV without the required columns', async () => {
    const r = await api('POST', '/api/admin/assessments/questions/import', admin, { csv: 'text,answer\nHi?,A' });
    assert.equal(r.status, 400);
    assert.match(r.body.error, /category/);
  });

  it('stores browser error reports and shows them to admins only', async () => {
    const r = await api('POST', '/api/telemetry/errors', null, { message: 'TypeError: x is undefined', stack: 'at Foo', path: '/practice/coding', kind: 'render' });
    assert.equal(r.status, 202);
    const signedIn = await api('POST', '/api/telemetry/errors', user, { message: 'Second error' });
    assert.equal(signedIn.status, 202);
    assert.equal((await api('POST', '/api/telemetry/errors', null, { message: '' })).status, 400);
    assert.equal((await api('GET', '/api/admin/client-errors', user)).status, 403);
    const list = await api('GET', '/api/admin/client-errors', admin);
    assert.equal(list.status, 200);
    assert.equal(list.body.errors[0].message, 'Second error', 'newest first');
    assert.equal(String(list.body.errors[0].userId), String(user._id));
    assert.equal(list.body.errors[1].path, '/practice/coding');
    assert.ok(list.body.last24h >= 2);
  });
});
