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

  await mongoose.connect(mongoUri);
  console.log('Connected to MongoDB');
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

  server.listen(PORT, () => {
    console.log(`Backend listening on port ${PORT}`);
  });
}

start().catch((err) => {
  console.error('Fatal startup error:', err?.name || 'error', '-', String(err?.message || err).replace(process.env.MONGODB_URI || '\u0000', '<uri>'));
  process.exit(1);
});
