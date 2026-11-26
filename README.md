# AI Debate Arena

A web platform for practising debate against an AI opponent. You pick a motion and a side, argue over several timed rounds, and an AI judge scores you and the AI on five criteria, picks a winner, and gives written feedback.

> Status: all planned phases are implemented and tested: debates against AI and people (room codes, quick match, invitations, spectating), AI vs AI exhibitions, aptitude practice, mock interviews, career readiness, XP/levels/streaks/badges, Elo leagues, Debate DNA, a live communication coach, fact-checking and voice input. See [docs/PROJECT_REPORT.md](docs/PROJECT_REPORT.md) for the full write-up.

## Features

- **Accounts**: register / login with JWT; passwords hashed with PBKDF2-SHA256.
- **Topics**: categories (including custom ones) with optional descriptions; starter set via a seed script.
- **Debate setup**: choose your side (For / Against / Random), 1–5 rounds and 1–5 minutes per round.
- **Debate arena**: turn-based rounds over an authenticated WebSocket. The server owns the debate: it numbers rounds, enforces the round limit and per-round timer, and saves every round, so a reload never loses the transcript.
- **AI opponent** (Gemini): argues the opposite side with the full debate so far as context. If Gemini is unavailable or no key is set, a built-in practice opponent replies instead, and the UI labels those replies.
- **Judging**: done on the server when the debate ends; the client cannot submit scores. Both debaters are scored 0–10 on **logic, fact accuracy, persuasiveness, communication and rebuttal**, with a summary, strengths, improvements and per-round notes. If Gemini can't judge, a deterministic text-pattern heuristic is used and the results page says so.
- **Human vs Human rooms**: choose "Friend" when starting a debate to get a 6-character room code (or invite link). When the second player joins, the debate starts:
  - FOR speaks first each round, then AGAINST, with a per-turn timer.
  - Turns are pushed to both players live over an authenticated WebSocket (`/ws/room`), with online/offline presence.
  - Refreshing or losing the connection reconnects automatically and restores the full state.
  - The server times out a silent player's turn even if their browser is gone.
  - At the end the judge scores both players on the same five criteria and gives each of them feedback. Leaving mid-debate forfeits to the opponent; unjoined rooms expire after 30 minutes.
- **Quick match**: "⚡ Quick match" on the topics page (any topic), or "🎲 Random player" in the setup dialog (one topic):
  - You're paired with the player who has been waiting longest. If nobody is waiting, you wait and the debate starts the moment someone arrives.
  - Quick matches use a standard format: 3 rounds, 2 minutes per turn, side assigned at random.
  - A search gives up after 10 minutes, and you can stop it at any time.
  - Players who press at the same moment are paired with each other rather than both waiting.
- **Invitations & spectating**: hosts can invite a registered user by username (it appears on their dashboard). Every live debate is listed on **Live** and can be watched read-only, with a spectator count.
- **AI vs AI exhibitions**: two AI debaters argue a motion turn by turn and the judge scores both.
- **Smart aptitude preparation**: a database-backed question bank (quantitative, logical, verbal, data interpretation, technical) with topic and difficulty tags. Topic-wise, random and timed practice; a **daily challenge** (5 questions, once a day, +15 XP); explanations after submitting; per-section and per-topic accuracy with recommendations for the weakest topics. Answers stay on the server until you submit.
- **Online mock exams**: admin-configured tests (sections, question count, duration, marks per correct, negative marking, pass mark). Countdown timer, question palette, autosave of every answer, mark-for-review, and auto-submit at the deadline (a server sweeper also closes abandoned attempts). Scoring happens only on the server; results show a per-section breakdown, explanations and history.
- **Coding round**: 8 starter problems (admin can add more) solved in JavaScript, Python, C, C++ or Java, in a syntax-highlighted editor (CodeMirror) with auto-indent, bracket matching and per-language drafts. Programs read stdin and print stdout. Run the visible samples or your own input as often as you like; a submission is judged against hidden tests too (accepted / wrong answer / runtime error / time limit / compilation error). Hidden tests are never sent to the browser. XP is awarded once per problem.
- **Study plan**: pick 1–4 weeks and minutes per day; the server builds a day-by-day schedule from your own results (weakest topics first, untried sections next) with a daily challenge every day, topic drills, coding problems, interviews and a weekly mock exam. Tick tasks off on the plan page or the dashboard.
- **AI mock interviews**: choose a job role and type (technical, behavioural, HR, mixed) from admin-managed templates. Optional résumé text adds up to two questions about your projects and skills. Short or vague answers get up to two contextual follow-ups. The final evaluation scores relevance, structure, clarity and depth, with per-question comments and a history of past interviews. Every AI step has a labelled heuristic fallback when Gemini is unavailable.
- **Career readiness**: a 0–100 score combining debate communication (30%), aptitude & exams (30%, exams weighted double), interviews (30%) and consistency (10%), with exam pass rate, per-section aptitude and suggested next steps.
- **Progress**: XP and levels, daily streaks, 12 badges (including exam pass and a 3-day daily-challenge badge), and an **Elo rating with leagues** for live debates. Every award is idempotent.
- **Debate DNA**: your average scores on each criterion and your argument style (evidence-driven, causal reasoner, challenger, concedes & counters).
- **Live coach, fact-check and voice**: instant tips while you type, a claim checker, and speech-to-text plus read-aloud through the browser's speech APIs.
- **Dashboard, leaderboards, results pages**: overall, weekly and monthly XP, and live-rating boards.
- **Admin panel**: create / edit / delete topics; search and page through users; promote and demote admins; platform and AI-health statistics. **Assessments admin** (`/admin/assessments`): question bank CRUD with search and filters, categories, mock exam configuration, interview templates, and exam / interview / practice results. Questions or exams that already have attempts are deactivated rather than deleted.
- **Docker Compose** stack (MongoDB + backend + frontend) and a **Jenkins** pipeline with tests and a smoke test.

### How the AI parts actually work

- **Replies are not token-streamed.** The server asks Gemini for a complete reply, saves it, then sends it to the browser in small chunks for a typing effect.
- **Gemini calls** use `GEMINI_MODEL` (default `gemini-2.5-flash`), a per-attempt timeout, and retries with backoff for rate limits, server errors and timeouts. Errors are classified (`auth`, `config`, `rate_limited`, `timeout`, …) and shown in the Admin panel's AI Health card.
- **The judge** must return JSON in a fixed shape, which the server validates. The server, not the model, computes each side's overall score (mean of the five criteria) and the winner (a gap under 0.3 is a draw).
- **User text is fenced** in the prompts and the model is told never to follow instructions inside it.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite 5, Tailwind CSS 3, Framer Motion, Chart.js, React Router 6 |
| Backend | Node.js, Express 4, Mongoose 8 (MongoDB), `ws` WebSockets, zod validation |
| AI | Google Gemini via `@google/generative-ai` |
| DevOps | Docker, Docker Compose, Jenkins, Node's built-in test runner |

## Quick start (Docker Compose)

Requires Docker Desktop (or Docker Engine with Compose v2.24+).

```bash
cp .env.example .env        # Windows: copy .env.example .env
```

Edit `.env` and set at least `JWT_SECRET` (generate one with the command in the file). Add `GEMINI_API_KEY` to use the real AI. Then:

```bash
docker compose up --build
```

- App: http://localhost:5173
- Backend health: http://localhost:3001/health (200 when the database is connected)

The stack uses its own MongoDB container. Load the starter topics and create your first admin (register in the app first):

```bash
docker compose exec backend npm run seed:topics
docker compose exec backend npm run make-admin -- <your-username-or-email>
```

## Local development (without Docker)

Requires Node.js 20+ and a MongoDB you can reach (local or Atlas).

```bash
cp .env.example .env                 # set MONGODB_URI and JWT_SECRET
npm --prefix backend install
npm --prefix frontend install
npm --prefix backend run seed:topics
npm --prefix backend run dev         # http://localhost:3001
npm --prefix frontend run dev        # http://localhost:5173
```

After registering in the app, make yourself an admin:

```bash
npm --prefix backend run make-admin -- <username-or-email>
```

`make-admin` also supports `--demote` and `--list`, and refuses to demote the last admin. Role changes take effect on the user's next request.

## Environment variables

All configuration lives in the root `.env` (see `.env.example`). Never commit `.env`.

| Variable | Required | Purpose |
|---|---|---|
| `JWT_SECRET` | yes | Signs login tokens. At least 16 characters; the backend refuses to start without it. |
| `MONGODB_URI` | yes (local dev) | MongoDB connection string. |
| `CORS_ORIGIN` | no | Browser origin(s) allowed to call the API, comma-separated. Default `http://localhost:5173`. `*` is ignored. |
| `PORT` | no | Backend port (default 3001). |
| `GEMINI_API_KEY` | no | Enables the real AI opponent and judge. Without it, the labelled fallbacks are used. |
| `GEMINI_MODEL` | no | Gemini model ID (default `gemini-2.5-flash`). |
| `GEMINI_TIMEOUT_MS`, `GEMINI_MAX_RETRIES` | no | Per-attempt timeout (default 20000) and retries (default 2). |
| `DNS_SERVERS` | no | For `mongodb+srv://` URIs only: resolvers for the SRV lookup, or `system`. Default Google DNS. |
| `DOCKER_MONGODB_URI` | no | Compose only: database for the backend container (default: bundled `mongo`). |
| `PUBLIC_APP_URL`, `PUBLIC_API_URL`, `PUBLIC_WS_URL` | no | Compose only: addresses the browser uses. The API/WS URLs are baked into the frontend at build time. |

## Tests

Backend tests use Node's built-in test runner (no extra dependencies):

```bash
npm --prefix backend test
```

- Most suites run without a database, using in-memory stand-ins and real HTTP/WebSocket requests: error handling, auth, the debate engine and timer, judging, the Gemini client and prompts.
- Suites that need MongoDB (topics, admin, assessments, coding, study plans, CSV import, error reports, leaderboards, rooms) are skipped unless `MONGODB_TEST_URI` is set. Each uses its own temporary database and drops it afterwards:

```bash
MONGODB_TEST_URI=mongodb://127.0.0.1:27017 npm --prefix backend test
```

- `seed-content.test.js` checks the built-in content: every question has a valid answer and distinct options, and every coding test's expected output matches a reference solution.

### Browser end-to-end tests (Playwright)

`e2e/` drives the real app in Chromium against the running Docker stack: register / login / logout, the daily challenge, a mock exam (answer, mark for review, reload keeps answers, submit), the study plan, the coding round (editor, run, submit, C++ compile error), a full mock interview, and admin question CRUD and CSV import. It also runs an **axe-core accessibility scan** (fails on serious or critical WCAG 2 A/AA issues) and **phone-width checks** (Pixel 7: no sideways scrolling, mobile menu works).

```bash
docker compose up -d --wait
cd e2e && npm install && npx playwright install chromium
npm test            # or: npm run test:headed / npm run report
```

To use an installed browser instead of downloading one, skip `playwright install` and run `PW_CHANNEL=chrome npm test` (or `msedge`).

The tests use two reusable accounts (`e2e_student_…`, `e2e_admin_…`; created on the first run, credentials kept in the git-ignored `e2e/.auth/`; the admin one is promoted directly in MongoDB). After every run their data, XP and badges are wiped and any one-off accounts are deleted, so leaderboards stay clean. Reusing them keeps runs under the sign-up rate limit.

### Code runner self-test

```bash
docker compose exec runner node test/selftest.js
```

## CI (Jenkins)

`Jenkinsfile` stages: install (backend and frontend in parallel) → backend tests against a throwaway MongoDB container → frontend build → Docker image builds → smoke test (`docker compose up --wait`, then check `/health` and the frontend). The agent needs Node 20+, Docker with Compose, `curl` and `openssl`.

## Architecture

```
Browser (React)
  ├─ REST  /api/*     auth, profile, topics, debates, leaderboard, admin
  └─ WS    /ws/debate JWT sent as a WebSocket subprotocol, checked before the connection opens
        │
Express app (backend/src)
  ├─ middleware/   auth (DB-backed role check), admin guard, error handling, ObjectId validation
  ├─ routes/       REST endpoints (zod-validated)
  ├─ ws/debate.js  WebSocket transport: one message = one round
  ├─ services/
  │    ├─ debateEngine.js  rounds, timer, limits, locking, completion
  │    └─ ai/              gemini.js (client), opponent.js, judge.js
  └─ models/       User, Topic, Debate (rounds, scores, judge feedback embedded)
        │
MongoDB
```

Project layout: `backend/` (API, scripts in `backend/scripts/`, tests in `backend/test/`), `frontend/` (React app), `docker-compose.yml`, `Jenkinsfile`.

## Code runner (coding round)

Submitted code never runs inside the backend. It goes to the separate `runner/` service (Node 20, Python 3, gcc/g++, OpenJDK 17).

Container-level isolation (see `docker-compose.yml`):

- internal-only network: no internet access, and the port isn't published to the host;
- read-only filesystem, except a 128 MB `/tmp` tmpfs for each run's files;
- non-root user, all Linux capabilities dropped, `no-new-privileges`, Docker's default seccomp profile;
- 1 GB memory with no swap, 1 CPU, a 256-process cap, and `tini` as PID 1 to reap orphans;
- **optional gVisor**: set `RUNNER_RUNTIME=runsc` in `.env` to run the container on gVisor's user-space kernel, so a kernel exploit in user code doesn't reach the host kernel. gVisor has to be installed on the Docker host first (Linux; not available on Docker Desktop for Windows/macOS).

Per-run limits (`runner/src/execute.js`):

- a fresh temp directory and an empty environment (no secrets reach user code);
- wall-clock timeout, CPU-time, file-size, open-file and (for native code and Python) address-space and process-count ulimits;
- capped output;
- each program runs in its own process group, which is killed when it exits or times out, so background or forked processes can't outlive it.

`docker compose exec runner node test/selftest.js` checks every language and these limits (infinite loop, memory bomb, fork bomb, background child, network, filesystem, environment).

The backend authenticates to the runner with `RUNNER_TOKEN` (set in the root `.env`). If the runner is down or not configured, the coding endpoints return `503` with code `RUNNER_UNAVAILABLE` and the page says so; everything else keeps working. For local development without Docker, run `npm start` in `runner/` with `RUNNER_TOKEN` set, and give the backend `RUNNER_URL=http://localhost:4000` and the same token. Only the languages installed on that machine will work.

## Security notes

- Every authenticated request re-reads the user's role from the database, so demotions and deletions apply immediately even though tokens last 7 days.
- Debate scores are computed only on the server; `/complete` ignores the request body and can be repeated safely.
- Rate limits (in-memory, per backend instance):
  - Login: 10 attempts per 15 minutes per account name, and 30 per 15 minutes per IP.
  - Registration: 10 per hour per IP.
  - Debates: 8 arguments per minute and 20 new debates per 10 minutes per user.
- Passwords: PBKDF2-SHA256 (120k iterations) hashed off the main thread. Checks are constant-time, and logins for unknown accounts take as long as wrong passwords, so timing doesn't reveal which accounts exist.
- CORS is limited to `CORS_ORIGIN`; WebSocket upgrades from other origins are refused.
- Secrets stay out of git (`.gitignore`) and out of Docker images (`.dockerignore`). Scripts and logs never print the database URI.

## Operations

- **Backups**: `sh scripts/backup.sh` (or `powershell -File scripts\backup.ps1` on Windows) writes a gzipped `mongodump` archive to `backups/` and keeps the newest 14. Schedule it with cron or Task Scheduler. `sh scripts/restore.sh backups/<file>` restores one (it asks for confirmation and replaces the database). Copy backups off the machine for real safety.
- **Browser error reporting**: uncaught errors and React render errors in users' browsers are sent to `/api/telemetry/errors` (rate-limited, size-capped, stored in a 5 MB capped collection) and listed under **Browser errors** in the Admin panel. Each page has an error boundary, so one broken page shows a friendly message instead of a blank app; after a redeploy it offers a reload if an old page chunk is missing.
- **Code-split frontend**: every page except the landing and auth pages is its own chunk, and React, charts, animation and the code editor are separate long-lived vendor chunks. The first page load is about half the JavaScript it was.
- **Docker Desktop on Windows** sometimes fails to start after a reboot because of stale socket files. `powershell -File scripts\start-docker-desktop.ps1` sets those aside (renames, doesn't delete), starts Docker Desktop and waits until it's ready.

## Known limitations

- Per-IP limits see the address that connects to the backend. Behind a reverse proxy, or through Docker Desktop's port forwarding, many users can share one address; configure Express `trust proxy` for a real deployment.
- The leaderboard needs 3 completed debates to rank a player and is ordered by average score, then wins. There's no Elo rating yet.
- AI replies are shown chunk by chunk after generation, not streamed token by token.
- Rate limits, in-flight locks, room presence and live room broadcasts are per process; running several backend instances would need a shared store/pub-sub (e.g. Redis). Room state itself is in MongoDB, so a restart loses only who is currently connected.

## Roadmap

All original phases are done. Possible next steps:
1. Shared store (Redis) for rate limits and room broadcasts, to run several backend instances
2. Real token-by-token streaming of AI replies
3. Email or push notifications for invitations
4. Larger question banks managed from the Admin panel

## Viva questions

**Why WebSockets instead of plain REST for rounds?** A round is a short conversation: the client sends an argument and the server pushes the AI's reply back in pieces, plus errors such as "round timer expired". A persistent socket gives the server a channel to push those events without polling. Debate state still lives in MongoDB, so REST is used to load and reload it.

**How are admin endpoints protected?** The JWT proves who the user is; the middleware then loads the user from MongoDB and uses the stored role. `requireAdmin` checks that role. The token's own role claim is ignored, so a demoted admin loses access on their next request.

**Can a user fake their score?** No. Ending a debate calls `POST /api/debates/:id/complete` with no scores. The server judges the saved transcript and stores the result atomically, and a repeat call returns the stored result.

**What happens if Gemini is down?** The opponent falls back to a built-in practice reply and the judge to a deterministic heuristic. Both are labelled in the UI, and the reason is recorded and shown in the Admin panel's AI Health card.

**How is the round timer enforced?** The server stores when each round started and computes the deadline. Late arguments (beyond a 5-second grace period) are recorded as timed-out rounds; the browser's countdown is only a display synced to the server clock.
