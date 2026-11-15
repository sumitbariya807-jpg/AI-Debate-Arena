import crypto from 'crypto';

// Lightweight password hashing (production should use bcrypt/argon2).
// For this task scaffold, keep dependencies small.

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, salt, 120000, 32, 'sha256').toString('hex');
  return `${salt}$${hash}`;
}

export async function verifyPassword(password, stored) {
  const [salt, hash] = stored.split('$');
  const computed = crypto.pbkdf2Sync(password, salt, 120000, 32, 'sha256').toString('hex');
  return computed === hash;
}

