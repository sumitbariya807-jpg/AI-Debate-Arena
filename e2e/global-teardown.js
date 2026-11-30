// Cleans up after a run: deletes everything e2e_ accounts created, resets
// the two reusable accounts (XP, stats, badges, streak) so they never show
// up on leaderboards, and deletes one-off accounts (e.g. the sign-up test's).
import { execFileSync } from 'node:child_process';

// E2E_COMPOSE lets CI point at its own compose project, e.g. "docker compose -p ada-ci-42"
const COMPOSE = (process.env.E2E_COMPOSE || 'docker compose').split(/\s+/);
import { existsSync, readFileSync } from 'node:fs';

export default async function globalTeardown() {
  const keep = existsSync('.auth/accounts.json') ? Object.values(JSON.parse(readFileSync('.auth/accounts.json', 'utf8'))).map((a) => a.username) : [];
  const script = `
const keep = ${JSON.stringify(keep)};
const users = db.users.find({ username: /^e2e_/ }, { _id: 1, username: 1 }).toArray();
const ids = users.map((u) => u._id);
for (const c of ['quizattempts', 'examattempts', 'interviews', 'codesubmissions', 'studyplans', 'xpevents', 'debates', 'aiusages']) db[c].deleteMany({ userId: { $in: ids } });
db.questions.deleteMany({ $or: [{ createdBy: { $in: ids } }, { text: /^E2E / }] });
const gone = db.users.deleteMany({ _id: { $in: users.filter((u) => !keep.includes(u.username)).map((u) => u._id) } }).deletedCount;
db.users.updateMany({ username: { $in: keep } }, { $set: { xp: 0, elo: 1200, badges: [], streak: { current: 0, best: 0, lastDay: null }, stats: {} } });
print('e2e cleanup: removed data for ' + ids.length + ' accounts, deleted ' + gone + ' one-off accounts');
`;
  try {
    console.log(String(execFileSync(COMPOSE[0], [...COMPOSE.slice(1), 'exec', '-T', 'mongo', 'mongosh', '--quiet', 'ai_debate_arena', '--eval', script], { cwd: '..', stdio: 'pipe' })).trim());
  } catch (err) {
    console.warn('e2e cleanup failed:', err.message);
  }
}
