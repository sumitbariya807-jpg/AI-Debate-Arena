import crypto from 'crypto';
import { promisify } from 'util';

// PBKDF2-SHA256, stored as "<salt hex>$<hash hex>".
// The async pbkdf2 runs on libuv's thread pool, so hashing (~100 ms at this
// iteration count) doesn't block other requests the way pbkdf2Sync did.
const pbkdf2 = promisify(crypto.pbkdf2);
const ITERATIONS = 120000;
const KEY_LENGTH = 32;
const DIGEST = 'sha256';

// Upper bound on accepted password length: PBKDF2 cost grows with input size,
// so unbounded passwords would be a cheap way to burn server CPU.
export const MAX_PASSWORD_LENGTH = 200;

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = (await pbkdf2(password, salt, ITERATIONS, KEY_LENGTH, DIGEST)).toString('hex');
  return `${salt}$${hash}`;
}

/**
 * Constant-time check. Returns false (never throws) for malformed stored
 * hashes, so a corrupted record can't crash login.
 */
export async function verifyPassword(password, stored) {
  if (typeof password !== 'string' || typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 2) return false;
  const [salt, hash] = parts;
  if (!salt || !/^[0-9a-f]+$/i.test(hash) || hash.length !== KEY_LENGTH * 2) return false;

  const expected = Buffer.from(hash, 'hex');
  const computed = await pbkdf2(password, salt, ITERATIONS, KEY_LENGTH, DIGEST);
  return crypto.timingSafeEqual(computed, expected);
}

// A valid hash of a random value, verified when a login names an unknown
// user, so "no such user" and "wrong password" take the same time.
let dummyHashPromise;
export function dummyHash() {
  dummyHashPromise ??= hashPassword(crypto.randomBytes(16).toString('hex'));
  return dummyHashPromise;
}
