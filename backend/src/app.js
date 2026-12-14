import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import mongoose from 'mongoose';
import { allowedOrigins } from './config/origins.js';

import { authRouter } from './routes/auth.js';
import { profileRouter } from './routes/profile.js';
import { topicsRouter } from './routes/topics.js';
import { debatesRouter } from './routes/debates.js';
import { leaderboardRouter } from './routes/leaderboard.js';
import { adminRouter } from './routes/admin.js';
import { roomsRouter } from './routes/rooms.js';
import { practiceRouter } from './routes/practice.js';
import { meRouter } from './routes/me.js';
import { adminAssessmentsRouter } from './routes/adminAssessments.js';
import { telemetryRouter } from './routes/telemetry.js';
import { publicStatsRouter } from './routes/publicStats.js';
import { proctorRouter } from './routes/proctor.js';
import { oauthRouter } from './routes/oauth.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';

export function createApp() {
  const app = express();
  // Behind a reverse proxy (Caddy, nginx, a PaaS) set TRUST_PROXY to the
  // number of proxy hops (usually 1) so req.ip, rate limits and secure
  // cookies use the real client address and protocol.
  const trust = process.env.TRUST_PROXY;
  if (trust) app.set('trust proxy', /^\d+$/.test(trust) ? Number(trust) : trust === 'true' ? true : trust);
  app.use(helmet());
  app.use(cors({ origin: allowedOrigins(), credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));

  // 200 only when the database is connected (used by Docker health checks)
  app.get('/health', (_req, res) => {
    const db = mongoose.connection.readyState === 1;
    res.status(db ? 200 : 503).json({ ok: db, db: db ? 'connected' : 'disconnected' });
  });

  app.use('/api/auth', oauthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/profile', profileRouter);
  app.use('/api/topics', topicsRouter);
  app.use('/api/debates', debatesRouter);
  app.use('/api/leaderboard', leaderboardRouter);
  app.use('/api/admin/assessments', adminAssessmentsRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/rooms', roomsRouter);
  app.use('/api/practice', practiceRouter);
  app.use('/api/me', meRouter);
  app.use('/api/telemetry', telemetryRouter);
  app.use('/api/proctor', proctorRouter);
  app.use('/api/public', publicStatsRouter);

  app.use('/api', notFoundHandler);
  app.use(errorHandler);

  return app;
}
