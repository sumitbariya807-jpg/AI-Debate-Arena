// Helpers for tests that need a real MongoDB. They run only when
// MONGODB_TEST_URI is set (e.g. mongodb://127.0.0.1:27017) and each file
// uses its own throwaway database, dropped afterwards.
import mongoose from 'mongoose';

export const TEST_URI = process.env.MONGODB_TEST_URI || '';
export const skipReason = TEST_URI ? false : 'set MONGODB_TEST_URI to run database tests';

/** Same server as MONGODB_TEST_URI, but pointing at database `dbName`. */
export function uriFor(dbName) {
  const u = new URL(TEST_URI);
  u.pathname = `/${dbName}`;
  return u.toString();
}

export async function connectFresh(dbName) {
  const uri = uriFor(dbName);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
  return uri;
}

export async function dropAndDisconnect() {
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
}
