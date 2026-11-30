import './config/env.js'; // must stay first: loads .env before other modules

import mongoose from 'mongoose';
import dns from 'dns';

import { createServer } from './server.js';
import { ensureAssessmentSeed } from './services/assessmentSeed.js';
import { startExamSweeper } from './services/assessments.js';
import { probeModel } from './services/ai/gemini.js';
import { recordProbe } from './services/ai/health.js';

// Last line of defence: log instead of silently dying. Route errors are
// handled by asyncHandler + errorHandler; this only catches stray promises.
process.on('unhandledRejection', (reason) => {
  console.error('[unhandledRejection]', reason);
});

const { server } = createServer();
const PORT = process.env.PORT || 3001;

async function start() {
  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri) throw new Error('Missing MONGODB_URI');
  // Without a strong secret, logins can't be issued or verified safely.
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 16) {
    throw new Error('JWT_SECRET is missing or shorter than 16 characters (see .env.example)');
  }

  // Some networks can't resolve Atlas SRV records with the system resolver.
  // DNS_SERVERS: comma-separated resolvers, or "system" to leave DNS alone.
  // Only relevant for mongodb+srv:// URIs; defaults to Google DNS there to
  // keep the previous behaviour.
  if (mongoUri.startsWith('mongodb+srv://')) {
    const configured = (process.env.DNS_SERVERS || '8.8.8.8,8.8.4.4').trim();
    if (configured && configured !== 'system') {
      dns.setServers(configured.split(',').map((s) => s.trim()).filter(Boolean));
    }
  }

  // Listen first so the host sees the process is alive and /health can say
  // "database not connected" (503) instead of the container crash-looping.
  server.listen(PORT, () => {
    console.log(`Backend listening on port ${PORT}`);
  });

  await connectWithRetry(mongoUri);
  const seeded = await ensureAssessmentSeed();
  if (Object.values(seeded).some(Boolean)) console.log('Assessment content added:', seeded);
  startExamSweeper();
  // Check the Gemini key and model once, in the background
  if (process.env.GEMINI_API_KEY && process.env.AI_STARTUP_PROBE !== '0') {
    probeModel().then((r) => {
      recordProbe(r);
      console[r.ok ? 'log' : 'error'](`[ai] start-up check: ${r.ok ? 'OK' : 'FAILED'} — ${r.message}`);
    });
  }
}

const redact = (text) => {
  let out = String(text || '');
  if (process.env.MONGODB_URI) out = out.split(process.env.MONGODB_URI).join('<uri>');
  return out.replace(/(mongodb(\+srv)?:\/\/)[^@\s]*@/g, '$1<credentials>@');
};

function hintFor(err) {
  const m = String(err?.message || '');
  if (/querySrv|ENOTFOUND|EAI_AGAIN/i.test(m)) return 'The database host name could not be resolved: check the cluster address in MONGODB_URI.';
  if (/auth|Authentication failed|bad auth/i.test(m)) return 'Wrong database username or password in MONGODB_URI (special characters in the password must be URL-encoded).';
  if (/whitelist|IP|Server selection timed out|ETIMEDOUT|ECONNREFUSED/i.test(m)) return 'Could not reach the database: in MongoDB Atlas → Network Access, allow 0.0.0.0/0 (or this server\'s IP).';
  return 'Check MONGODB_URI.';
}

/** Keeps trying to connect (every 10 s) and explains each failure. */
async function connectWithRetry(uri) {
  for (let attempt = 1; ; attempt++) {
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
      console.log('Connected to MongoDB');
      return;
    } catch (err) {
      console.error(`[db] connection attempt ${attempt} failed: ${err?.name || 'Error'} - ${redact(err?.message)}`);
      console.error(`[db] hint: ${hintFor(err)}`);
      await mongoose.disconnect().catch(() => {});
      await new Promise((r) => setTimeout(r, 10_000));
    }
  }
}

start().catch((err) => {
  console.error('Fatal startup error:', err?.name || 'error', '-', redact(err?.message || err));
  process.exit(1);
});
