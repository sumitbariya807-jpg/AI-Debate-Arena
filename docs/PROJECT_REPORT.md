# AI Debate Arena — Project Report

A web platform for practising argumentation and career skills: debate an AI or another person, get judged on five criteria, and train with aptitude drills and mock interviews.

---

## 1. Objectives

1. Let students practise structured debate at any time, against an AI opponent or another student.
2. Give consistent, explainable feedback: scores on logic, factual accuracy, persuasiveness, communication and rebuttal, with written strengths and improvements.
3. Connect debate practice to employability: aptitude tests, mock interviews and a career-readiness score.
4. Keep learners engaged with progress mechanics: XP, levels, streaks, badges, leagues and leaderboards.

## 2. Technology

| Layer | Choice | Why |
|---|---|---|
| UI | React 18 + Vite 5 | Fast builds, component model |
| Styling | Tailwind CSS 3, "Ember & Stone" design system | Consistent tokens, quick iteration |
| Motion | Framer Motion | Rolling-digit timers, page and scroll transitions |
| Charts | Chart.js (radar, line) | Debate DNA radar, score trends |
| Server | Node.js 20, Express 4 | Simple, widely known |
| Real-time | `ws` WebSockets | Live rounds, presence, spectating |
| Data | MongoDB 7 + Mongoose 8 | Flexible documents (rounds and turns embedded) |
| Validation | zod | Every request body and every AI response is schema-checked |
| AI | Google Gemini (`gemini-2.5-flash` by default) | Opponent, judges, interview scoring, fact-checking |
| Ops | Docker Compose, Jenkins, Node test runner | Reproducible runs and CI |

## 3. Architecture

```
Browser (React SPA)
 ├─ REST /api/*          auth, topics, debates, rooms, practice, me, leaderboard, admin
 ├─ WS   /ws/debate      Human vs AI rounds          (JWT as subprotocol, checked before the socket opens)
 └─ WS   /ws/room        Human vs Human + spectators (same handshake)
          │
Express app
 ├─ middleware   auth (role re-read from DB on each request), admin guard, rate limits, errors
 ├─ routes       thin HTTP layer, zod-validated
 ├─ services
 │   ├─ debateEngine   vs-AI rounds, server timer, locking, completion
 │   ├─ roomEngine     rooms, quick match, turns, timeout sweep, judging
 │   ├─ practice       aptitude, interviews, exhibitions, Debate DNA, career readiness
 │   ├─ progress       XP, levels, streaks, badges, Elo
 │   └─ ai/            gemini client, opponent, judge, roomJudge, practiceAi
 └─ models       User, Topic, Debate, Room, QuizAttempt, Interview, Exhibition, Invite, XpEvent
          │
MongoDB
```

**Design principles**

- *The server is the source of truth.* Round numbers, timers, scores and winners are computed server-side; the browser can't submit scores.
- *Every state change is a conditional update.* Updates are keyed on the expected status, round count or turn index, so double submits and races (two joiners, a submit against a timeout) can never both apply.
- *AI is optional and honest.* Every AI feature validates the model's JSON and has a deterministic fallback that is labelled as such in the UI ("offline practice reply", "estimated by automatic text checks").
- *Prompt-injection hygiene.* User text is fenced in tagged blocks, tag-like sequences are stripped, and models are told never to follow instructions inside them.

## 4. Modules

### 4.1 Human vs AI debates
Choose a side, 1–5 rounds and 1–5 minutes per round. Each argument travels over `/ws/debate`. The server checks ownership, the round limit and its own deadline (late arguments become timed-out rounds), asks Gemini for a rebuttal with the full debate as context, saves the round, and replays the reply in chunks.

### 4.2 Judging
On completion, Gemini scores both sides on five criteria (JSON validated by zod, one retry on malformed output). The server computes each overall score (mean of the criteria) and the winner (a gap under 0.3 is a draw). The fallback heuristic scores text features: length, structure, reasoning markers, figures, and overlap with the opponent's previous turn.

### 4.3 Human vs Human
- **Rooms:** 6-character codes, FOR speaks first each round, per-turn deadlines enforced by a background sweep, and reconnection that restores the full state.
- **Quick match:** the oldest open room is joined. Simultaneous searchers resolve by `_id` order: exactly one of each pair moves into the other's room. A stress test of 20 rounds × 6 players paired every player.
- **Invitations:** by username; they appear on the invitee's dashboard.
- **Spectators:** anyone can watch read-only; the server rejects their turns.

### 4.4 AI vs AI exhibitions
The server alternates FOR and AGAINST generations, saving each turn, then runs the two-player judge. Clients poll to watch it unfold.

### 4.5 Practice zone
- **Aptitude:** 36 questions across 3 sections; 10 per quiz with a 10-minute limit. Answers are never sent to the client before submission. Submissions are marked once (conditional update); late submissions score zero.
- **Mock interviews:** 5 questions per role (5 roles), answered by typing or voice. Answers are scored on relevance, structure, clarity and depth, with per-question comments.
- **Fact-check:** extracts checkable claims and returns verdicts (likely true / likely false / misleading / unverifiable). Without AI, it flags claim-like sentences that need a source.

### 4.6 Progress and gamification
- **XP** for debates, quizzes, interviews and badges. Each award is logged in `XpEvent` with a unique (reason, item, user) index, so nothing pays twice.
- **Levels:** level *n* needs 100·n(n−1)/2 XP. Titles run from Novice to Grandmaster.
- **Streaks:** consecutive UTC days with any activity.
- **Badges:** 10, evaluated after each award.
- **Elo** for live debates: K = 32, zero-sum, forfeits count. Leagues run Bronze → Diamond.
- **Leaderboards:** overall (average score, minimum 3 debates), weekly and monthly XP, and live rating.

### 4.7 Insight features
- **Debate DNA:** average criterion scores across all judged debates (vs AI and vs people), strongest and weakest criterion, and style traits counted per turn: evidence markers, causal connectives, questions, concessions.
- **Career readiness (0–100):** a weighted blend of communication (35%), interview (30%), aptitude (25%) and consistency (10%) over the areas with data, with next-step suggestions.
- **Live coach:** instant, local feedback while typing (evidence, reasoning, counter-arguments, length, hedging, filler words).
- **Voice:** Web Speech API for dictation and read-aloud. It runs in the browser and nothing is sent to our server.

## 5. Data model (main collections)

| Collection | Key fields |
|---|---|
| users | username, email, passwordHash (PBKDF2-SHA256 120k), role, bio, avatarColor, targetRole, xp, elo, streak, badges, stats |
| topics | category, title (unique, case-insensitive check), description |
| debates | userId, topicId, positions, status, maxRounds, timer, rounds[], score, aiScore, winner, judge |
| rooms | code, quickMatch, topic copy, host/guest, positions, status, turnIndex, turnDeadline, turns[], scores, winner, judge, feedback, expiresAt (TTL) |
| quizattempts | userId, questionIds, answers, correct, status, timing |
| interviews | userId, role, questions, answers, scores, feedback, judgeSource |
| exhibitions | topic copy, turns[], status, scores, winner, judge |
| invites | from, to, roomCode, status, expiresAt |
| xpevents | userId, amount, reason, refId (unique per reason+refId+user) |

## 6. Security

- JWT auth. The role is re-read from the database on every request, so demotions and deletions apply immediately.
- WebSocket tokens travel as a subprotocol, never in URLs, and are verified before the upgrade. Foreign origins are refused.
- Rate limits on login, registration, debate and room creation, joins, quick match, invitations, arguments and AI-backed endpoints.
- Constant-time password comparison. Unknown-user logins take the same time as wrong passwords.
- CORS restricted to configured origins; `*` is ignored.
- Secrets live only in `.env`, which is git-ignored and Docker-ignored. Logs and scripts never print the database URI.

## 7. Testing

- 115+ automated backend tests on Node's built-in runner, using real HTTP and WebSocket clients:
  - Without a database: error handling, auth hardening, the debate engine, both judges, the Gemini client (retries, timeouts, error classes), prompt construction, and progress maths.
  - With MongoDB (`MONGODB_TEST_URI`): topics and the seed script, admin and roles, the leaderboard, rooms (turns, timeouts, reconnection, judging, forfeits, quick match, races), and the Phase 5/6 features.
- Every feature was also exercised end to end in a real browser, including two-user live debates.
- CI (Jenkins): install → tests against a throwaway MongoDB → frontend build → Docker images → compose smoke test.

## 8. Limitations and future work

- Rate limits, locks and live broadcasts are per process; scaling out needs Redis (or similar) for shared state and pub/sub.
- AI replies are generated in full and then shown progressively, rather than streamed token by token.
- Heuristic fallbacks are deliberately simple and clearly labelled; AI judging needs a Gemini API key.
- Question banks live in code. An admin editor would make them easier to grow.

## 9. How to run

See the README: `docker compose up --build`, then `docker compose exec backend npm run seed:topics` and `npm run make-admin -- <username>`.
