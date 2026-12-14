// Creates a ready-to-use admin account directly in the database from .env,
// with a strong random password saved to ../admin-login.local.txt (git-ignored).
// Usage (from backend/):  node scripts/create-admin.mjs <username> <email>
import '../src/config/env.js';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dns from 'node:dns';
import mongoose from 'mongoose';
import { User } from '../src/models/User.js';
import { hashPassword } from '../src/utils/password.js';

const [username, email] = process.argv.slice(2);
if (!username || !email) {
  console.error('Usage: node scripts/create-admin.mjs <username> <email>');
  process.exit(1);
}
const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../admin-login.local.txt');

// Same SRV-lookup workaround as src/index.js (some networks can't resolve Atlas SRV records)
const resolvers = (process.env.DNS_SERVERS || '8.8.8.8,8.8.4.4').trim();
if (String(process.env.MONGODB_URI).startsWith('mongodb+srv://') && resolvers !== 'system') dns.setServers(resolvers.split(',').map((s) => s.trim()).filter(Boolean));
await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 20000 });
console.log(`Connected to database host: ${new URL(process.env.MONGODB_URI).host}`);

const demo = await User.countDocuments({ username: { $in: ['aarav_mehta', 'priya_sharma', 'sumit87'] } });
console.log(demo ? `This is the live site's database (found ${demo} known live accounts).` : 'WARNING: none of the live site accounts were found here. Is .env pointing at the same database as Render?');

const existing = await User.findOne({ $or: [{ username }, { email: email.toLowerCase() }] }).lean();
if (existing) {
  console.error(`An account with that username or email already exists (@${existing.username}, role ${existing.role}). Nothing changed.`);
  await mongoose.disconnect();
  process.exit(1);
}

const password = `${crypto.randomBytes(12).toString('base64url')}#9a`;
await User.create({
  username,
  email: email.toLowerCase(),
  fullName: 'Site Administrator',
  passwordHash: await hashPassword(password),
  role: 'admin',
  emailVerified: true,
  termsAcceptedAt: new Date(),
});
fs.writeFileSync(OUT, `AI Debate Arena admin login (created ${new Date().toLocaleString()})\nSite:     https://ai-debate-arena-fawi.onrender.com/login\nUsername: ${username}\nEmail:    ${email}\nPassword: ${password}\n\nChange it after logging in: Profile -> Account -> Change password.\n`);
console.log(`Created admin @${username}. Login details saved to ${OUT}`);
await mongoose.disconnect();
