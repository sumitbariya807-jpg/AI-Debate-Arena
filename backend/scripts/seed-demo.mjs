// Seeds demo activity on a running AI Debate Arena site by using its public API
// exactly like real users would. Every score, XP point, badge and leaderboard
// position is computed by the server; nothing is written to the database directly.
//
// Usage (from backend/):
//   node scripts/seed-demo.mjs                      # live Render site
//   node scripts/seed-demo.mjs http://localhost:3001
//
// Accounts and their generated passwords are saved to ../demo-accounts.local.json
// (git-ignored). Running it again logs in to existing demo accounts and adds more
// activity instead of failing. Takes roughly 30-45 minutes because it paces
// requests to stay inside the site's rate limits and the Gemini free tier.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';
import { APTITUDE_QUESTIONS } from '../src/data/aptitudeQuestions.js';
import { SEED_QUESTIONS } from '../src/data/assessmentSeedData.js';
import { MORE_QUESTIONS } from '../src/data/assessmentSeedMore.js';

const BASE = (process.argv[2] || 'https://ai-debate-arena-fawi.onrender.com').replace(/\/$/, '');
const HERE = path.dirname(fileURLToPath(import.meta.url));
const CRED_FILE = path.resolve(HERE, '../../demo-accounts.local.json');
const EMAIL_BASE = { user: 'sumitbariya807', domain: 'gmail.com' }; // plus-addresses land in your own inbox

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rand = (n) => crypto.randomInt(n);
const pick = (arr) => arr[rand(arr.length)];
const chance = (p) => Math.random() < p;
const log = (...a) => console.log(new Date().toLocaleTimeString(), ...a);

// ------------------------------------------------------------------ personas
const PERSONAS = [
  { username: 'aarav_mehta', fullName: 'Aarav Mehta', skill: 0.9, role: 'software', debates: ['for', 'against', 'for'], exams: 2, coding: 6 },
  { username: 'priya_sharma', fullName: 'Priya Sharma', skill: 0.85, role: 'data', debates: ['against', 'for', 'against'], exams: 2, coding: 5 },
  { username: 'rohan_iyer', fullName: 'Rohan Iyer', skill: 0.78, role: 'software', debates: ['for', 'for', 'against'], exams: 2, coding: 5 },
  { username: 'sneha_patil', fullName: 'Sneha Patil', skill: 0.74, role: 'product', debates: ['against', 'against', 'for'], exams: 1, coding: 4 },
  { username: 'karan_verma', fullName: 'Karan Verma', skill: 0.7, role: 'software', debates: ['for', 'against', 'against'], exams: 2, coding: 4 },
  { username: 'ananya_reddy', fullName: 'Ananya Reddy', skill: 0.66, role: 'marketing', debates: ['for', 'for', 'for'], exams: 1, coding: 3 },
  { username: 'vikram_nair', fullName: 'Vikram Nair', skill: 0.62, role: 'data', debates: ['against', 'for', 'for'], exams: 1, coding: 3 },
  { username: 'isha_kulkarni', fullName: 'Isha Kulkarni', skill: 0.58, role: 'general', debates: ['for', 'against', 'for'], exams: 1, coding: 2 },
  { username: 'arjun_desai', fullName: 'Arjun Desai', skill: 0.54, role: 'software', debates: ['against', 'against', 'for'], exams: 1, coding: 3 },
  { username: 'meera_joshi', fullName: 'Meera Joshi', skill: 0.5, role: 'general', debates: ['for', 'against', 'against'], exams: 1, coding: 2 },
];

// ------------------------------------------------------------------ answer key
// question text -> correct option text (option order may be shuffled in exams)
const KEY = new Map();
for (const q of [...APTITUDE_QUESTIONS, ...SEED_QUESTIONS, ...MORE_QUESTIONS]) {
  const text = q.text ?? q.q ?? q.question;
  const ans = q.answer ?? q.correct ?? q.correctIndex;
  if (typeof text === 'string' && Array.isArray(q.options) && Number.isInteger(ans)) KEY.set(text.trim(), q.options[ans]);
}
/** Index this persona picks: correct with probability `skill`, otherwise a wrong option. */
function choose(question, skill) {
  const opts = question.options || [];
  const right = opts.indexOf(KEY.get(String(question.text || '').trim()));
  if (right >= 0 && chance(skill)) return right;
  const wrong = opts.map((_, i) => i).filter((i) => i !== right);
  return wrong.length ? pick(wrong) : 0;
}

// ------------------------------------------------------------------ coding (Python, checked against the seeded tests)
const PY = {
  'sum-of-numbers': `import sys\nd=sys.stdin.read().split()\nn=int(d[0])\nprint(sum(int(x) for x in d[1:1+n]))\n`,
  'reverse-words': `import sys\nline=sys.stdin.readline().rstrip('\\n')\nprint(' '.join(line.split(' ')[::-1]))\n`,
  'fizzbuzz': `n=int(input())\nfor i in range(1,n+1):\n    print('FizzBuzz' if i%15==0 else 'Fizz' if i%3==0 else 'Buzz' if i%5==0 else i)\n`,
  'palindrome-check': `import sys\ns=sys.stdin.readline()\nt=[c.lower() for c in s if c.isalnum()]\nprint('YES' if t==t[::-1] else 'NO')\n`,
  'balanced-brackets': `import sys\ns=sys.stdin.readline().strip()\npairs={')':'(',']':'[','}':'{'}\nst=[]\nok=True\nfor c in s:\n    if c in '([{': st.append(c)\n    elif c in pairs:\n        if not st or st.pop()!=pairs[c]: ok=False; break\nprint('YES' if ok and not st else 'NO')\n`,
  'max-subarray': `import sys\nd=sys.stdin.read().split()\nn=int(d[0])\na=list(map(int,d[1:1+n]))\nbest=cur=a[0]\nfor x in a[1:]:\n    cur=max(x,cur+x)\n    best=max(best,cur)\nprint(best)\n`,
};
// A plausible first attempt that fails hidden tests (forgets to ignore punctuation)
const PY_WRONG = { 'palindrome-check': `s=input().lower()\nprint('YES' if s==s[::-1] else 'NO')\n` };

// ------------------------------------------------------------------ interview answers
const ANSWERS = [
  [/yourself|introduce/i, 'I am a final-year MCA student at Mumbai University with a strong interest in building practical software. During my degree I built a placement-preparation web app with React, Node.js and MongoDB, which taught me how to design APIs, handle authentication and deploy with Docker. I enjoy turning vague requirements into working features, and I am looking for a role where I can keep learning from experienced engineers while delivering real value from the first month.'],
  [/disagree|conflict|teammate/i, 'In our final-year project my teammate wanted to store everything in one collection, while I preferred separate collections for users and attempts. Instead of arguing, we wrote down the queries we actually needed and tested both designs with sample data. The separate design was about three times faster for the leaderboard query, so we chose it, and my teammate later improved the indexes. I learned that data settles disagreements better than opinions.'],
  [/weakness/i, 'My weakness has been taking on too much work myself instead of asking for help early. In one project this delayed a feature by two days. Since then I break tasks into smaller pieces, share progress in short daily updates and ask questions as soon as I am blocked for more than an hour. It has made my estimates much more accurate.'],
  [/strength/i, 'My main strength is persistence when debugging. When our deployment kept crashing, I traced it step by step through the logs, found a missing environment variable and added a start-up check so the problem could never happen silently again. I combine that persistence with clear communication so the team always knows where things stand.'],
  [/why (do you want|this role|our company|should we hire)|interested/i, 'This role matches what I enjoy most: solving real problems for users with clean, reliable code. I have already practised the core skills through projects, internships and coding practice, and I am excited by the chance to work on a product used at scale. I also value that your team invests in mentoring freshers, because I want to grow quickly.'],
  [/deadline|pressure|stress/i, 'Before our project review we had three days to fix several critical bugs. I listed every issue, ranked them by impact, and fixed the two blocking ones first while a teammate handled the user interface. We delivered on time with all critical issues closed. Under pressure I focus on priorities and keep everyone informed.'],
  [/fail|mistake/i, 'In my first internship task I pushed a change without testing an edge case and it broke the login page for some users. I owned the mistake, rolled it back within twenty minutes and then added an automated test for that case. Since then I always run the test suite and check edge cases before submitting code.'],
  [/project|built|proud/i, 'I am most proud of AI Debate Arena, a placement-preparation platform. I built the REST API in Express, a WebSocket debate engine and server-side scoring so users cannot fake results. The result was a working product with automated tests and a cloud deployment, and it taught me how to balance features, security and reliability.'],
  [/team|lead/i, 'I led a four-person team for our college fest website. I split the work by pages, set up a shared repository with code reviews and held fifteen-minute check-ins twice a week. We launched two days before the deadline and the site handled over two thousand visitors without issues.'],
  [/data|sql|analy/i, 'I start by understanding the business question, then clean the data, checking missing values and outliers, before exploring it with SQL and Python. For example, when analysing practice results I grouped scores by topic and found that most users struggled with time-and-work problems, which directly guided what content to add next.'],
  [/api|rest|http|database|index|complexity|algorithm|oop|object/i, 'A REST API exposes resources through standard HTTP methods: GET reads, POST creates, PUT or PATCH updates and DELETE removes, and it should return meaningful status codes such as 400 for bad input and 404 when something is missing. For performance I index the fields used in frequent queries and check time complexity, for example replacing a nested loop with a hash map to go from O(n squared) to O(n).'],
  [/customer|user|market|product/i, 'I would first talk to five or six target users to understand their real problem, then define one clear success metric. In a college project, interviewing classmates showed that they wanted shorter practice sessions, so we added a five-question daily challenge and daily usage roughly doubled within two weeks.'],
];
const GENERIC = 'In that situation my task was to deliver a reliable result on time. I broke the work into clear steps, communicated progress to the team, and checked the outcome against the goal. As a result we finished successfully, and I learned to plan early and measure results with concrete numbers.';
function answerFor(question, skill) {
  const full = (ANSWERS.find(([re]) => re.test(question)) || [null, GENERIC])[1];
  if (skill >= 0.75) return full;
  const sentences = full.split(/(?<=\.)\s+/);
  return sentences.slice(0, skill >= 0.6 ? 3 : 1).join(' '); // weaker candidates give shorter answers
}

// ------------------------------------------------------------------ debate arguments
function argumentFor(topic, side, round, skill) {
  const forPts = [
    `I support the motion "${topic}". The main reason is that it creates measurable benefits: studies across several countries show productivity gains of 10 to 20 percent when this approach is adopted, because people can focus on outcomes rather than routine. That benefit compounds over time.`,
    `My opponent focuses on the costs, but those are short-term transition costs. Once the system is in place the benefits continue every year, which is why early adopters rarely go back. The risks can be managed with clear guidelines and regular review.`,
    `To conclude, the motion offers concrete gains, the evidence points in its favour, and the concerns raised can be handled through good implementation. That is a stronger position than defending the status quo.`,
  ];
  const againstPts = [
    `I oppose the motion "${topic}". It sounds attractive, but it ignores trade-offs: every resource spent here is taken from somewhere else, and the people who bear the cost are often not the ones who benefit. Without strong evidence in our context, it is a risky change.`,
    `The examples my opponent gives come from very different conditions. What worked for a small group of companies or countries does not automatically scale, and several later studies found the effect shrinks to almost zero after the first year.`,
    `In summary, the benefits are uncertain while the costs are certain. A targeted, voluntary approach achieves most of the gains with far less risk, so the motion should be rejected.`,
  ];
  const text = (side === 'for' ? forPts : againstPts)[Math.min(round, 2)];
  return skill >= 0.65 ? text : text.split(/(?<=\.)\s+/).slice(0, 2).join(' ');
}

// ------------------------------------------------------------------ HTTP helpers
async function api(token, method, p, body, { retries = 3 } = {}) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(BASE + p, {
      method,
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(120_000),
    }).catch((e) => ({ ok: false, status: 0, json: async () => ({ error: e.message }) }));
    const data = await res.json().catch(() => ({}));
    if (res.ok) return data;
    if ((res.status === 429 || res.status === 0 || res.status >= 502) && attempt < retries) {
      const wait = Math.min(Number(data.retryAfterMs) || 30_000 * (attempt + 1), 15 * 60_000);
      log(`  ${method} ${p} -> ${res.status}; waiting ${Math.round(wait / 1000)}s`);
      await sleep(wait);
      continue;
    }
    const err = new Error(`${method} ${p} -> ${res.status} ${data.error || ''}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
}

function loadCreds() {
  try { return JSON.parse(fs.readFileSync(CRED_FILE, 'utf8')); } catch { return {}; }
}
function saveCreds(c) {
  fs.writeFileSync(CRED_FILE, JSON.stringify(c, null, 2));
}

async function getToken(p, creds) {
  const saved = creds[p.username];
  if (saved) {
    const r = await api(null, 'POST', '/api/auth/login', { emailOrUsername: p.username, password: saved.password });
    return r.token;
  }
  const password = `${crypto.randomBytes(9).toString('base64url')}#A1`;
  const email = `${EMAIL_BASE.user}+${p.username.replace(/_/g, '')}@${EMAIL_BASE.domain}`;
  for (;;) {
    try {
      const r = await api(null, 'POST', '/api/auth/register', { fullName: p.fullName, username: p.username, email, password, acceptTerms: true }, { retries: 0 });
      creds[p.username] = { fullName: p.fullName, email, password };
      saveCreds(creds);
      return r.token;
    } catch (e) {
      if (e.status === 429) {
        const wait = Number(e.data?.retryAfterMs) || 10 * 60_000;
        log(`  sign-up limit reached (10 per hour per IP); waiting ${Math.ceil(wait / 60000)} min`);
        await sleep(wait + 5000);
        continue;
      }
      if (e.status === 409) throw new Error(`${p.username} already exists but its password is not in ${CRED_FILE}; skipping`);
      throw e;
    }
  }
}

// ------------------------------------------------------------------ activities
async function doAptitude(t, p) {
  for (const mode of ['daily', 'random', 'random']) {
    try {
      const { quiz } = await api(t, 'POST', '/api/practice/aptitude', { mode, count: 10 });
      const answers = quiz.questions.map((q) => choose(q, p.skill));
      await sleep(1500);
      const { result } = await api(t, 'POST', `/api/practice/aptitude/${quiz.id}/submit`, { answers });
      log(`  aptitude (${mode}): ${result?.score ?? result?.correct ?? '?'} / ${quiz.questions.length}`);
    } catch (e) {
      log(`  aptitude (${mode}) skipped: ${e.message}`);
    }
  }
}

async function doExams(t, p, exams) {
  for (const ex of exams.slice(0, p.exams)) {
    try {
      const { attempt } = await api(t, 'POST', `/api/practice/exams/${ex._id || ex.id}/start`);
      for (let i = 0; i < attempt.questions.length; i++) {
        if (chance(0.04)) continue; // occasionally leaves a question blank
        await api(t, 'PATCH', `/api/practice/exam-attempts/${attempt.id}/answer`, { index: i, selected: choose(attempt.questions[i], p.skill) });
      }
      const done = await api(t, 'POST', `/api/practice/exam-attempts/${attempt.id}/submit`);
      const r = done.attempt?.result || {};
      log(`  exam "${ex.title}": ${r.score ?? '?'} / ${r.maxScore ?? r.total ?? '?'}${r.passed === undefined ? '' : r.passed ? ' (pass)' : ' (fail)'}`);
    } catch (e) {
      log(`  exam "${ex.title}" skipped: ${e.message}`);
    }
  }
}

async function doCoding(t, p) {
  const slugs = Object.keys(PY).slice(0, p.coding);
  for (const slug of slugs) {
    try {
      if (PY_WRONG[slug] && p.skill < 0.7) {
        const w = await api(t, 'POST', `/api/practice/coding/${slug}/submit`, { language: 'python', code: PY_WRONG[slug] });
        log(`  coding ${slug} (first try): ${w.submission?.status} (${w.submission?.passed ?? "?"}/${w.submission?.total ?? "?"} tests)`);
        await sleep(6000);
      }
      const s = await api(t, 'POST', `/api/practice/coding/${slug}/submit`, { language: 'python', code: PY[slug] });
      log(`  coding ${slug}: ${s.submission?.status} (${s.submission?.passed ?? "?"}/${s.submission?.total ?? "?"} tests)`);
    } catch (e) {
      log(`  coding ${slug} skipped: ${e.message}`);
    }
    await sleep(6000); // the code runner allows 12 runs per minute
  }
}

async function doInterview(t, p) {
  try {
    const category = pick(p.role === 'general' ? ['hr', 'behavioural', 'mixed'] : ['technical', 'mixed', 'behavioural']);
    let { interview } = await api(t, 'POST', '/api/practice/interviews', { role: p.role, category });
    while (interview.status === 'in_progress' && interview.currentQuestion) {
      const a = interview.currentKind === 'followup'
        ? 'For example, in my project this reduced page load time from about four seconds to under one second, which users noticed immediately.'
        : answerFor(interview.currentQuestion, p.skill);
      await sleep(3000);
      ({ interview } = await api(t, 'POST', `/api/practice/interviews/${interview.id}/answer`, { answer: a }));
    }
    log(`  interview (${p.role}/${category}): overall ${interview.scores?.overall ?? '?'} /10 [${interview.judgeSource}]`);
  } catch (e) {
    log(`  interview skipped: ${e.message}`);
  }
}

function playDebate(token, debateId, rounds, side, topic, skill) {
  return new Promise((resolve, reject) => {
    const wsUrl = BASE.replace(/^http/, 'ws') + '/ws/debate';
    const ws = new WebSocket(wsUrl, ['debate-v1', `jwt.${token}`]);
    let round = 0;
    let fallback = false;
    const timer = setTimeout(() => { ws.terminate(); reject(new Error('debate timed out')); }, rounds * 150_000);
    const send = () => ws.send(JSON.stringify({ action: 'ARGUMENT', debateId, argument: argumentFor(topic, side, round, skill) }));
    ws.on('open', send);
    ws.on('message', (raw) => {
      let m;
      try { m = JSON.parse(String(raw)); } catch { return; }
      if (m.type === 'AI_END') {
        fallback ||= Boolean(m.aiFallback);
        round++;
        if (round >= rounds) { clearTimeout(timer); ws.close(); resolve({ fallback }); }
        else setTimeout(send, 2500);
      } else if (m.type === 'ERROR') {
        clearTimeout(timer); ws.close(); reject(new Error(m.error || m.code));
      }
    });
    ws.on('error', (e) => { clearTimeout(timer); reject(e); });
  });
}

async function doDebates(t, p, topics) {
  const used = new Set();
  for (const side of p.debates) {
    let topic;
    do topic = pick(topics); while (used.has(topic._id) && used.size < topics.length);
    used.add(topic._id);
    try {
      const rounds = 2;
      const { debate } = await api(t, 'POST', '/api/debates', { topicId: topic._id, position: side, maxRounds: rounds, roundTimeLimitSec: 600 });
      const { fallback } = await playDebate(t, debate._id, rounds, side, topic.title, p.skill);
      const done = await api(t, 'POST', `/api/debates/${debate._id}/complete`);
      const d = done.debate || {};
      log(`  debate "${topic.title.slice(0, 50)}" (${side}): winner=${d.winner} ${fallback ? '[practice-opponent fallback]' : ''}`);
    } catch (e) {
      log(`  debate skipped: ${e.message}`);
    }
    await sleep(8000);
  }
}

// ------------------------------------------------------------------ self-test (no network)
if (process.argv.includes('--selftest')) {
  const { execFileSync } = await import('node:child_process');
  const { SEED_PROBLEMS } = await import('../src/data/codingSeedData.js');
  const bank = [...APTITUDE_QUESTIONS, ...SEED_QUESTIONS, ...MORE_QUESTIONS];
  const missing = bank.filter((q) => !KEY.has(String(q.text ?? q.q ?? '').trim()));
  console.log(`answer key: ${KEY.size} entries, ${missing.length} questions without a key`);
  let fails = 0;
  for (const [slug, code] of [...Object.entries(PY), ...Object.entries(PY_WRONG).map(([k, v]) => [k + ' (deliberately wrong)', v])]) {
    const prob = SEED_PROBLEMS.find((x) => x.slug === slug.split(' ')[0]);
    if (!prob) { console.log(`${slug}: problem not in seed data`); fails++; continue; }
    const results = prob.tests.map((t) => {
      try { return execFileSync('python3', ['-c', code], { input: t.input, encoding: 'utf8', timeout: 5000 }).trim() === t.expected.trim(); } catch { return false; }
    });
    const ok = results.every(Boolean);
    const expectOk = !slug.includes('wrong');
    console.log(`${slug}: ${results.filter(Boolean).length}/${results.length} tests pass ${ok === expectOk ? 'OK' : 'UNEXPECTED'}`);
    if (ok !== expectOk) fails++;
  }
  const sample = bank.find((q) => KEY.has(String(q.text ?? q.q).trim()));
  const sq = { text: sample.text ?? sample.q, options: [...sample.options].reverse() };
  const hits = Array.from({ length: 1000 }, () => sq.options[choose(sq, 0.8)] === KEY.get(sq.text.trim())).filter(Boolean).length;
  console.log(`choose() at skill 0.8 on shuffled options: ${hits / 10}% correct`);
  process.exit(fails ? 1 : 0);
}

// ------------------------------------------------------------------ main
const health = await fetch(BASE + '/health', { signal: AbortSignal.timeout(90_000) }).catch(() => null);
if (!health?.ok) {
  console.error(`Cannot reach ${BASE}/health (status ${health?.status ?? 'none'}). Open the site once to wake it, then run again.`);
  process.exit(1);
}
log(`Seeding demo activity on ${BASE} (answer key: ${KEY.size} questions)`);
const topics = (await api(null, 'GET', '/api/topics')).topics || [];
const creds = loadCreds();
const summary = [];

for (const p of PERSONAS) {
  log(`== ${p.fullName} (@${p.username}, skill ${Math.round(p.skill * 100)}%)`);
  let t;
  try {
    t = await getToken(p, creds);
  } catch (e) {
    log(`  ${e.message}`);
    summary.push(`${p.username}: not created (${e.message})`);
    continue;
  }
  const exams = (await api(t, 'GET', '/api/practice/exams')).exams || [];
  try { await api(t, 'POST', '/api/practice/plan', { weeks: pick([1, 2, 3]), minutesPerDay: pick([30, 45, 60]) }); log('  study plan created'); } catch (e) { log(`  study plan skipped: ${e.message}`); }
  await doAptitude(t, p);
  await doExams(t, p, exams);
  await doCoding(t, p);
  await doInterview(t, p);
  await doDebates(t, p, topics);
  summary.push(`${p.username}: done`);
}

log('Finished.');
console.log(summary.join('\n'));
console.log(`\nLogins (username + password) are in ${CRED_FILE}`);
