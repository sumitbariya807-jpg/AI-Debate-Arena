// Checks that MONGODB_URI from the root .env can connect.
// Prints only the host — never the username or password.
// Usage (from backend/): node test-mongo-connect.mjs
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';

dotenv.config({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../.env') });

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error('Missing MONGODB_URI in root .env');
  process.exit(1);
}

let host = '<unparseable URI>';
try {
  host = new URL(uri).host;
} catch {
  // keep placeholder; never echo the raw URI
}
console.log('Connecting to MongoDB host:', host);

try {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  console.log('MongoDB connected successfully');
  await mongoose.connection.close();
  process.exit(0);
} catch (e) {
  // Driver messages can include the connection string; print only code/name.
  console.error('MongoDB connect failed:', e?.code || e?.codeName || e?.name || 'unknown error');
  process.exit(1);
}
