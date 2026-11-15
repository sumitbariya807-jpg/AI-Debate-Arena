// Connectivity check for MongoDB. Prints only the host, never credentials.
// Usage (from backend/):  node scripts/check-db.mjs
import '../src/config/env.js';
import mongoose from 'mongoose';

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error('Missing MONGODB_URI in project-root .env');
  process.exit(1);
}

let host = 'unknown';
try { host = new URL(uri).host; } catch { /* non-URL format */ }
console.log(`Connecting to MongoDB host: ${host}`);

try {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  console.log('MongoDB connected successfully');
  await mongoose.connection.close();
  process.exit(0);
} catch (e) {
  console.error('MongoDB connect failed:', e?.code || e?.name || 'error', '-', e?.message?.replace(uri, '<uri>'));
  process.exit(1);
}
