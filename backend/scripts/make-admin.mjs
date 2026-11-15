// Promote (or demote) a user by username or email. This is how the first
// admin is created, and the recovery path if admins are ever locked out.
// The user must already have registered through the app.
//
// Usage (from backend/):
//   npm run make-admin -- <username-or-email>            # promote
//   npm run make-admin -- <username-or-email> --demote   # back to user
//   npm run make-admin -- --list                         # list admins
import '../src/config/env.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { User } from '../src/models/User.js';

function usage(code = 1) {
  console.log('Usage: npm run make-admin -- <username-or-email> [--demote]\n       npm run make-admin -- --list');
  process.exit(code);
}

export async function setRole(identifier, role) {
  const id = String(identifier).trim();
  const user = await User.findOne({ $or: [{ username: id }, { email: id.toLowerCase() }, { email: id }] }).select('_id username email role');
  if (!user) return { ok: false, reason: 'not_found' };
  if (user.role === role) return { ok: true, changed: false, user };
  if (role === 'user' && (await User.countDocuments({ role: 'admin' })) <= 1) return { ok: false, reason: 'last_admin', user };
  user.role = role;
  await user.save();
  return { ok: true, changed: true, user };
}

async function main() {
  const args = process.argv.slice(2);
  const list = args.includes('--list');
  const demote = args.includes('--demote');
  const identifier = args.find((a) => !a.startsWith('--'));
  if (!list && !identifier) usage();

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('Missing MONGODB_URI (set it in the project-root .env)');
    process.exit(1);
  }
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  try {
    if (list) {
      const admins = await User.find({ role: 'admin' }).select('username email').sort({ username: 1 }).lean();
      console.log(admins.length ? admins.map((a) => `- ${a.username} <${a.email}>`).join('\n') : 'No admins yet.');
      return;
    }
    const role = demote ? 'user' : 'admin';
    const result = await setRole(identifier, role);
    if (!result.ok && result.reason === 'not_found') {
      console.error(`No user found with username or email "${identifier}". Register in the app first.`);
      process.exitCode = 1;
    } else if (!result.ok && result.reason === 'last_admin') {
      console.error(`${result.user.username} is the last admin; promote someone else first.`);
      process.exitCode = 1;
    } else if (!result.changed) {
      console.log(`${result.user.username} is already ${role}. Nothing changed.`);
    } else {
      console.log(`${result.user.username} is now ${role}. It takes effect on their next request.`);
    }
  } finally {
    await mongoose.disconnect();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((err) => {
    console.error('Failed:', err?.code || err?.name || 'error', '-', String(err?.message || '').replace(process.env.MONGODB_URI || '\u0000', '<uri>'));
    process.exit(1);
  });
}
