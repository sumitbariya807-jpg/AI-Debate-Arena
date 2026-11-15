// Shows which env keys the backend will see. Prints key NAMES only — never values.
// Usage (from backend/): node env-debug.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const rootEnv = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../.env');
const expected = ['NODE_ENV', 'PORT', 'JWT_SECRET', 'CORS_ORIGIN', 'MONGODB_URI', 'GEMINI_API_KEY', 'GEMINI_MODEL'];

console.log('root .env:', rootEnv, fs.existsSync(rootEnv) ? '(found)' : '(MISSING)');
dotenv.config({ path: rootEnv });

for (const key of expected) {
  console.log(`${key.padEnd(16)} ${process.env[key] ? 'set' : 'MISSING'}`);
}
