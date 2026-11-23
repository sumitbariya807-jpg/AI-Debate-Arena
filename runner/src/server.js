// Minimal HTTP API for the code runner. Only the backend should reach it:
// compose keeps it on an internal network, and every request must carry the
// shared RUNNER_TOKEN.
import http from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { execute, validateRequest, LANGUAGES } from './execute.js';

const MAX_BODY = 4 * 1024 * 1024;
const MAX_QUEUE = 20;

function authorised(req, token) {
  const got = Buffer.from(String(req.headers.authorization || '').replace(/^Bearer /, ''));
  const want = Buffer.from(token);
  return got.length === want.length && timingSafeEqual(got, want);
}

const send = (res, status, body) => {
  if (res.writableEnded) return;
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
};

export function createRunnerServer({ token = process.env.RUNNER_TOKEN, concurrency = Number(process.env.RUNNER_CONCURRENCY || 2) } = {}) {
  if (!token || token.length < 16) throw new Error('RUNNER_TOKEN must be set (16+ characters)');
  let active = 0;
  const queue = [];
  const acquire = () => (active < concurrency ? (active++, Promise.resolve()) : new Promise((r) => queue.push(r)));
  const release = () => {
    const next = queue.shift();
    if (next) next();
    else active--;
  };

  return http.createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/health') return send(res, 200, { ok: true, languages: Object.entries(LANGUAGES).map(([key, l]) => ({ key, label: l.label })) });
    if (req.method !== 'POST' || req.url !== '/run') return send(res, 404, { error: 'Not found' });
    if (!authorised(req, token)) return send(res, 401, { error: 'Unauthorised' });
    if (queue.length >= MAX_QUEUE) return send(res, 503, { error: 'Runner busy' });
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        send(res, 413, { error: 'Request too large' });
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', async () => {
      if (res.writableEnded) return;
      let body;
      try {
        body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      } catch {
        return send(res, 400, { error: 'Invalid JSON' });
      }
      const invalid = validateRequest(body);
      if (invalid) return send(res, 400, { error: invalid });
      await acquire();
      try {
        send(res, 200, await execute(body));
      } catch (err) {
        send(res, 500, { error: 'Execution failed', detail: String(err?.message || err).slice(0, 200) });
      } finally {
        release();
      }
    });
  });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT || 4000);
  createRunnerServer().listen(port, () => console.log(`Code runner listening on ${port}`));
}
