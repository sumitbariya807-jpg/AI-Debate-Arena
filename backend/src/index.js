import './config/env.js'; // must stay first: loads .env before other modules

import mongoose from 'mongoose';
import http from 'http';
import dns from 'dns';
import { WebSocketServer } from 'ws';

import { createApp } from './app.js';
import { registerWsHandlers, verifyDebateClient, handleProtocols, WS_MAX_PAYLOAD_BYTES } from './ws/debate.js';

// Last line of defence: log instead of silently dying. Route errors are
// handled by asyncHandler + errorHandler; this only catches stray promises.
process.on('unhandledRejection', (reason) => {
  console.error('[unhandledRejection]', reason);
});

const app = createApp();
const server = http.createServer(app);

const wss = new WebSocketServer({
  server,
  path: '/ws/debate',
  maxPayload: WS_MAX_PAYLOAD_BYTES,
  verifyClient: verifyDebateClient,
  handleProtocols,
});
registerWsHandlers(wss);

const PORT = process.env.PORT || 3001;

async function start() {
  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri) throw new Error('Missing MONGODB_URI');

  // Workaround for Atlas SRV lookups on some networks (kept from original code).
  dns.setServers(['8.8.8.8', '8.8.4.4']);

  await mongoose.connect(mongoUri);
  console.log('Connected to MongoDB');

  server.listen(PORT, () => {
    console.log(`Backend listening on port ${PORT}`);
  });
}

start().catch((err) => {
  console.error('Fatal startup error:', err?.message || err);
  process.exit(1);
});
