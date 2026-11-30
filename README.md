# AI Debate Arena

An AI-powered placement-preparation platform: aptitude practice, timed and proctored mock exams, a coding round in five languages, AI mock interviews and a personal study plan — plus live debates against an AI or real people to sharpen communication. Scores, timers and answers are decided on the server, and every AI feature has a labelled fallback.

> Status: feature-complete and tested — 173 backend tests, 54 Playwright browser tests (including accessibility and phone-width checks) and a code-sandbox self-test, all run in Jenkins. Placement prep (aptitude, proctored mock exams, coding round, AI interviews, study plans, career readiness), debates against AI and people, accounts with password reset, email confirmation, data export and deletion, and a production setup with HTTPS. See [docs/PROJECT_REPORT.md](docs/PROJECT_REPORT.md) for the full write-up.

## Features

- **Accounts**: sign-up with Terms/Privacy acceptance, httpOnly-cookie sessions, forgot/reset password, email confirmation, change password, sign out everywhere, download my data and delete my account.
- **Topics**: categories (including custom ones) with optional descriptions; 15 starter motions are added automatically on first start.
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
- **Coding round**: 13 starter problems from easy to hard (admins can add more) solved in JavaScript, Python, C, C++ or Java, in a syntax-highlighted editor (CodeMirror) with auto-indent, bracket matching and per-language drafts. Programs read stdin and print stdout. Run the visible samples or your own input as often as you like; a submission is judged against hidden tests too (accepted / wrong answer / runtime error / time limit / compilation error). Hidden tests are never sent to the browser. XP is awarded once per problem.
- **Study plan**: pick 1–4 weeks and minutes per day; the server builds a day-by-day schedule from your own results (weakest topics first, untried sections next) with a daily challenge every day, topic drills, coding problems, interviews and a weekly mock exam. Tick tasks off on the plan page or the dashboard.
- **AI mock interviews**: choose a job role and type (technical, behavioural, HR, mixed) from admin-managed templates. Optional résumé text adds up to two questions about your projects and skills. Short or vague answers get up to two contextual follow-ups. The final evaluation scores relevance, structure, clarity and depth, with per-question comments and a history of past interviews. Every AI step has a labelled heuristic fallback when Gemini is unavailable.
- **Career readiness**: a 0–100 score combining debate communication (30%), aptitude & exams (30%, exams weighted double), interviews (30%) and consistency (10%), with exam pass rate, per-section aptitude and suggested next steps.
- **Progress**: XP and levels, daily streaks, 12 badges (including exam pass and a 3-day daily-challenge badge), and an **Elo rating with leagues** for live debates. Every award is idempotent.
- **Debate DNA**: your average scores on each criterion and your argument style (evidence-driven, causal reasoner, challenger, concedes & counters).
- **Live coach, fact-check and voice**: instant tips while you type, a claim checker, and speech-to-text plus read-aloud through the browser's speech APIs.
- **Dashboard, leaderboards, results pages**: overall, weekly and monthly XP, and live-rating boards.
- **Admin panel**: create / edit / delete topics; search and page through users; promote and demote admins; platform statistics, a live **AI health** banner, the **email outbox** and **browser error** reports. **Assessments admin** (`/admin/assessments`): question bank CRUD with search and filters, **CSV import** with a preview, categories, mock exam configuration (including proctoring rules), interview templates, coding problems, and exam / interview / practice / coding results. Questions or exams that already have attempts are deactivated rather than deleted.
- **Docker Compose** stack (MongoDB + backend + frontend + sandboxed code runner), a production overlay with HTTPS (Caddy), and a **Jenkins** pipeline with backend tests, a smoke test, the sandbox self-test and Playwright browser tests.

### How the AI parts actually work

- **Replies are not token-streamed.** The server asks Gemini for a complete reply, saves it, then sends it to the browser in small chunks for a typing effect.
- **Gemini calls** use `GEMINI_MODEL` (default `gemini-3.1-flash-lite`), a per-attempt timeout, and retries with backoff for rate limits, server errors and timeouts. Errors are classified (`auth`, `config`, `rate_limited`, `timeout`, …) and shown in the Admin panel's AI Health card.
- **The judge** must return JSON in a fixed shape, which the server validates. The server, not the model, computes each side's overall score (mean of the five criteria) and the winner (a gap under 0.3 is a draw).
- **User text is fenced** in the prompts and the model is told never to follow instructions inside it.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite 5, Tailwind CSS 3, Framer Motion, Chart.js, React Router 6, CodeMirror 6 |
| Backend | Node.js, Express 4, Mongoose 8 (MongoDB), `ws` WebSockets, zod validation |
| AI | Google Gemini via `@google/generative-ai` |
| Code runner | Separate Node service running JavaScript, Python 3, C/C++ (gcc) and Java 17 in a locked-down container |
| DevOps | Docker, Docker Compose, Caddy (HTTPS), nginx, Jenkins, Node's built-in test runner, Playwright + axe-core |

## Quick start (Docker Compose)

Requires Docker Desktop (or Docker Engine with Compose v2.24+).

```bash
cp .env.example .env        # Windows: copy .env.example .env
```

Edit `.env` and set at least `JWT_SECRET` and `RUNNER_TOKEN` to two different long random strings (generate each with the command in the file). Add `GEMINI_API_KEY` to use the real AI; without it every AI feature uses a labelled built-in fallback. Then:

```bash
docker compose up --build
```

- App: http://localhost:5173
- Backend health: http://localhost:3001/health (200 when the database is connected)

The stack uses its own MongoDB container. Starter debate topics, aptitude questions, mock exams, interview templates and coding problems are added automatically on first start. Create your first admin (register in the app first):

```bash
docker compose exec backend npm run make-admin -- <your-username-or-email>
```

The first build takes a few minutes (the code runner image includes Python, gcc/g++ and Java). Without an SMTP server, password-reset and confirmation emails appear under **Admin → Email outbox**.

## Local development (without Docker)

Requires Node.js 20+ and a MongoDB you can reach (local or Atlas).

```bash
cp .env.example .env                 # set MONGODB_URI and JWT_SECRET
npm --prefix backend install
npm --prefix frontend install
npm --prefix backend run dev         # http://localhost:3001 (adds the starter content on first start)
npm --prefix frontend run dev        # http://localhost:5173
```

After registering in the app, make yourself an admin:

```bash
npm --prefix backend run make-admin -- <username-or-email>
```

`make-admin` also supports `--demote` and `--list`, and refuses to demote the last admin. Role changes take effect on the user's next request.

The coding round needs the code runner; without Docker, see *Code runner* below (otherwise those pages say the runner is unavailable and everything else works).

## Environment variables

All configuration lives in the root `.env` (see `.env.example`). Never commit `.env`.

| Variable | Required | Purpose |
|---|---|---|
| `JWT_SECRET` | yes | Signs session tokens. At least 16 characters; the backend refuses to start without it. |
| `RUNNER_TOKEN` | yes (Compose) | Shared secret between the backend and the code runner. |
| `MONGODB_URI` | yes (local dev) | MongoDB connection string. |
| `CORS_ORIGIN` | no | Browser origin(s) allowed to call the API, comma-separated. Default `http://localhost:5173`. `*` is ignored. |
| `PORT` | no | Backend port (default 3001). |
| `GEMINI_API_KEY` | no | Enables the AI opponent, judge, interviews and fact-check. Without it, the labelled fallbacks are used. |
| `GEMINI_MODEL` | no | Gemini model ID. Google retires models: if it's wrong, the start-up check and the Admin AI banner say so. |
| `GEMINI_TIMEOUT_MS`, `GEMINI_MAX_RETRIES` | no | Per-attempt timeout (default 20000) and retries (default 2). |
| `AI_DAILY_LIMIT` | no | AI requests per user per day (default 150; admins exempt). |
| `ALERT_WEBHOOK_URL` | no | Slack/Discord/JSON webhook that's told when Gemini is degraded or down (at most every 30 min). |
| `PUBLIC_APP_URL` | no | Base URL used in emailed links (reset, confirmation). |
| `SMTP_URL`, `EMAIL_FROM` | no | Real email delivery, e.g. `smtps://user:pass@smtp.example.com:465`. Without it, emails are stored and shown under **Admin → Email outbox**. |
| `TRUST_PROXY`, `COOKIE_SECURE` | prod | Set to `1` behind an HTTPS reverse proxy (the production compose file does this). |
| `REGISTER_LIMIT_PER_HOUR` | no | Sign-ups per IP per hour (default 10). Raise only for test stacks. |
| `DOMAIN`, `MONGO_ROOT_USER`, `MONGO_ROOT_PASSWORD` | prod | Production compose: public domain (HTTPS via Caddy) and the MongoDB login. |
| `BACKUP_UPLOAD_CMD` | no | `scripts/backup.sh` runs it after each backup to copy it off the machine (`{}` = file). |
| `DNS_SERVERS` | no | For `mongodb+srv://` URIs only: resolvers for the SRV lookup, or `system`. Default Google DNS. |
| `DOCKER_MONGODB_URI` | no | Compose only: database for the backend container (default: bundled `mongo`). |
| `PUBLIC_API_URL`, `PUBLIC_WS_URL` | no | Compose only: addresses the browser uses. Baked into the frontend at build time and used for the CSP header. |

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

## CI/CD (GitHub Actions and Jenkins)

GitHub Actions (`.github/workflows/ci.yml`) runs on every push and pull request: backend tests against MongoDB, the frontend build, then the full Docker stack with the sandbox self-test and all Playwright browser tests. When it passes on `main`, `.github/workflows/deploy.yml` deploys to your server (see [docs/DEPLOY.md](docs/DEPLOY.md)).

The same steps also exist for Jenkins. `Jenkinsfile` stages: install (backend and frontend in parallel) → backend tests against a throwaway MongoDB container → frontend build → Docker image builds → smoke test (`docker compose up --wait`, check `/health` and the frontend) → code-runner sandbox self-test → **Playwright end-to-end tests** (JUnit results and the HTML report are archived). The agent needs Node 20+, Docker with Compose, `curl` and `openssl`; `npx playwright install --with-deps chromium` installs the browser.

## Architecture

```
Browser (React SPA, served by nginx with a strict CSP)
  ├─ REST  /api/*      session in an httpOnly cookie (+ X-ADA-Request header on writes)
  ├─ WS    /ws/debate  debate rounds vs the AI          ─┐ authenticated by the same
  └─ WS    /ws/room    live Human vs Human rooms        ─┘ cookie during the upgrade
        │
Express app (backend/src)
  ├─ middleware/  auth (session + tokenVersion + live role), admin guard, daily AI quota,
  │               error handling, ObjectId validation
  ├─ routes/      auth, profile, me (progress, export, delete), topics, debates, rooms,
  │               practice (aptitude, exams, interviews, coding, study plan, fact-check),
  │               leaderboard, admin, admin/assessments, telemetry, public stats  (zod-validated)
  ├─ ws/          debate.js, room.js
  ├─ services/
  │    ├─ debateEngine.js, roomEngine.js   rounds, timers, turn order, locking, judging
  │    ├─ assessments.js                    aptitude practice, mock exams, scoring, proctoring
  │    ├─ interviews.js, coding.js, studyPlan.js, practice.js (career readiness)
  │    ├─ progress.js                       XP, streaks, badges, Elo (idempotent awards)
  │    ├─ account.js, email.js              data export/deletion, reset & confirmation emails
  │    └─ ai/  gemini.js (client), health.js (monitor + alerts), opponent.js, judge.js,
  │            roomJudge.js, practiceAi.js — every AI step has a labelled fallback
  └─ models/      User, Topic, Debate, Room, Practice (quizzes, interviews, invites),
                  Assessment (questions, exams, attempts, templates), Coding, StudyPlan, XpEvent
        │                                   │
     MongoDB                    Code runner (runner/) on an internal-only network:
                                compiles/runs submissions, never sees secrets
```

Project layout: `backend/` (API, scripts in `backend/scripts/`, tests in `backend/test/`), `frontend/` (React app), `runner/` (code execution service + self-test), `e2e/` (Playwright tests), `scripts/` (backups, Docker Desktop helper), `docker-compose.yml`, `docker-compose.prod.yml`, `Caddyfile`, `Jenkinsfile`.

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

- **Sessions** are JWTs in an **httpOnly, SameSite=Lax cookie** (Secure in production), so page scripts can't read them. Cookie-authenticated writes also need an `X-ADA-Request: 1` header, which other sites can't add (CSRF protection). API clients and tests may still send `Authorization: Bearer`.
- Every request re-reads the user from the database: role changes and deletions apply immediately. Each token carries a `tokenVersion`; a password change or reset, or **Sign out everywhere**, bumps it and invalidates every older session (WebSockets included).
- **Passwords**: at least 8 characters, PBKDF2-SHA256 (120k iterations) off the main thread, constant-time checks, and unknown accounts take as long as wrong passwords.
- **Password reset**: single-use, 30-minute links stored only as SHA-256 hashes; the response is identical whether or not the email exists. **Email confirmation** links last 48 hours.
- **Content-Security-Policy** (nginx): scripts only from the site itself, no inline scripts or `eval`, no framing, connections only to the API/WebSocket origins. Plus `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options`, and HSTS behind Caddy.
- Rate limits: login (10 per 15 min per account, 30 per IP), sign-up (10 per hour per IP), reset/confirmation emails (3 per hour per address, 10 per IP), debates (8 arguments/min, 20 new per 10 min), code runs (12/min), and a **daily AI quota** per user stored in MongoDB.
- Exam scores, debate scores and coding verdicts are computed only on the server; hidden tests and answers never reach the browser before submission.
- Submitted code runs in an isolated container (see *Code runner*).
- CORS is limited to `CORS_ORIGIN`; WebSocket upgrades from other origins are refused. Secrets stay out of git and Docker images.

## Privacy

- **Terms** and a plain-language **Privacy Policy** (`/terms`, `/privacy`). Sign-up requires accepting them, including that AI features send text to Google Gemini; accounts created earlier are asked once.
- **Download my data** (Profile → Account & privacy) returns everything stored about the account as JSON, without secrets.
- **Delete my account** (password + typing DELETE) removes the account and its debates, practice, exams, interviews, code, study plan, XP and AI-usage records. In shared live debates the name becomes "Deleted user". The last admin can't delete themselves.
- Résumé text pasted into a mock interview is deleted when the interview finishes.

## Deploying to production

**Step-by-step guide with automatic deploys from GitHub: [docs/DEPLOY.md](docs/DEPLOY.md)** (server, free domain options, one setup script, GitHub secrets).

**Free, no credit card: [docs/DEPLOY_RENDER.md](docs/DEPLOY_RENDER.md)** — the whole app as one free Render web service (`render.yaml`, `render/Dockerfile`) with a free MongoDB Atlas database. It sleeps when idle and its code sandbox is weaker (no network isolation), so it suits demos and small groups.

```bash
# on a Linux server with Docker, after pointing your domain's DNS at it
cp .env.example .env   # set DOMAIN, JWT_SECRET, RUNNER_TOKEN, MONGO_ROOT_PASSWORD,
                       # GEMINI_API_KEY, GEMINI_MODEL, SMTP_URL, EMAIL_FROM, ALERT_WEBHOOK_URL
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build --wait
```

`docker-compose.prod.yml` adds **Caddy** (automatic HTTPS certificates, HTTP/3, HSTS) in front of everything and serves the app, API and WebSockets from one origin. Only ports 80/443 are published; MongoDB requires a password; cookies are `Secure`; `trust proxy` is set so rate limits see real client IPs. For extra code-runner isolation install gVisor and set `RUNNER_RUNTIME=runsc`. Schedule `scripts/backup.sh` with `COMPOSE="docker compose -f docker-compose.yml -f docker-compose.prod.yml"` and a `BACKUP_UPLOAD_CMD` so copies leave the server.

## Operations

- **Backups**: `sh scripts/backup.sh` (or `powershell -File scripts\backup.ps1` on Windows) writes a gzipped `mongodump` archive to `backups/`, copies it off the machine with `BACKUP_UPLOAD_CMD` (e.g. `rclone copy {} remote:ada-backups`, `aws s3 cp {} s3://bucket/`), and keeps the newest 14 locally. It logs in to MongoDB when `MONGO_ROOT_PASSWORD` is set. `sh scripts/restore.sh backups/<file>` restores one after confirmation.
- **AI health**: on start-up the backend makes one tiny Gemini call to check the key and model, then tracks the last 30 calls. The Admin panel shows *healthy / degraded / down* with the failure rate and reasons, and `ALERT_WEBHOOK_URL` gets a message when it turns bad — so a retired model or expired key no longer fails silently.
- **Email outbox**: without `SMTP_URL`, reset and confirmation emails are stored and shown to admins (Admin → Email outbox), so local and classroom setups work without a mail server.
- **Browser error reporting**: uncaught errors and React render errors in users' browsers are sent to `/api/telemetry/errors` (rate-limited, size-capped, stored in a 5 MB capped collection) and listed under **Browser errors** in the Admin panel. Each page has an error boundary, so one broken page shows a friendly message instead of a blank app; after a redeploy it offers a reload if an old page chunk is missing.
- **Code-split frontend**: every page except the landing and auth pages is its own chunk, and React, charts, animation and the code editor are separate long-lived vendor chunks. The first page load is about half the JavaScript it was.
- **Docker Desktop on Windows** sometimes fails to start after a reboot because of stale socket files. `powershell -File scripts\start-docker-desktop.ps1` sets those aside (renames, doesn't delete), starts Docker Desktop and waits until it's ready.

## Known limitations

- Rate limits, in-flight locks, room presence and live room broadcasts are per backend process; running several backend instances would need a shared store/pub-sub (e.g. Redis). The daily AI quota, sessions and all data are already in MongoDB.
- Exam proctoring is browser-level (tab switches, full screen, shuffled options, copy blocking). It deters casual cheating; it can't stop a second device or someone sitting next to the student.
- The question bank (102 questions, 13 coding problems) is enough to practise with but small for daily use over months; grow it with CSV import.
- Interview scoring without Gemini uses simple heuristics and is labelled as such.
- AI replies are shown chunk by chunk after generation, not streamed token by token.

## Roadmap

1. Shared store (Redis) for rate limits and room broadcasts, to run several backend instances
2. Batch/cohort management for placement officers (assign exams to a class, class analytics)
3. Larger question banks and company-specific paper patterns
4. Email or push reminders for streaks, the daily challenge and invitations
5. Real token-by-token streaming of AI replies

## Viva questions

**Why WebSockets instead of plain REST for rounds?** A round is a short conversation: the client sends an argument and the server pushes the AI's reply back in pieces, plus errors such as "round timer expired". A persistent socket gives the server a channel to push those events without polling. Debate state still lives in MongoDB, so REST is used to load and reload it.

**How are admin endpoints protected?** The session cookie's JWT proves who the user is; the middleware then loads the user from MongoDB, checks the token's `tokenVersion` (so signed-out sessions stop working), and uses the stored role. `requireAdmin` checks that role. The token's own role claim is ignored, so a demoted admin loses access on their next request.

**Can a user fake their score?** No. Ending a debate calls `POST /api/debates/:id/complete` with no scores. The server judges the saved transcript and stores the result atomically, and a repeat call returns the stored result.

**What happens if Gemini is down?** The opponent falls back to a built-in practice reply and the judge to a deterministic heuristic. Both are labelled in the UI, and the reason is recorded and shown in the Admin panel's AI Health card.

**How is the round timer enforced?** The server stores when each round started and computes the deadline. Late arguments (beyond a 5-second grace period) are recorded as timed-out rounds; the browser's countdown is only a display synced to the server clock.
