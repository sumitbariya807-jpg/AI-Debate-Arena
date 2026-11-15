# AI Debate Arena

AI Debate Arena is a production-style platform where users debate an AI opponent on predefined topics. After multiple debate rounds, an AI Judge scores logic, facts, persuasiveness, and communication (0–10 each), declares a winner, and updates a leaderboard.

## Features

- JWT authentication (register/login/profile)
- Futuristic dark + glassmorphism landing UI
- Topic selection by category
- AI Debate Room with real-time streaming responses (Gemini API, mock fallback)
- Multi-round debate history
- AI Judge scoring + winner calculation
- Leaderboard + Dashboard analytics
- Admin panel (topic management + platform stats)
- Dockerized frontend/backend + MongoDB
- Jenkins pipeline for CI/CD (build + dockerize + basic checks)

> This repo is designed to be runnable with Docker Compose and to look like a real startup product (not a CRUD demo).

## Tech Stack

- Frontend: React (Vite) + Tailwind CSS
- Backend: Node.js + Express + MongoDB (Mongoose)
- Realtime: WebSocket
- AI: Gemini API (with mock fallback when key is missing)
- DevOps: Docker, docker-compose, Jenkinsfile

## Quick Start (Docker Compose)

### 1) Configure environment
Copy `.env.example` to `.env` (root):

```bat
copy .env.example .env
```

### 2) Start services
From repository root:

```bat
docker compose up --build
```

### 3) Open app
- Frontend: http://localhost:5173
- Backend health: http://localhost:3001/health
- WebSocket endpoint: ws://localhost:3001/ws/debate

## Environment Variables

See `.env.example`.

Key variables:
- `JWT_SECRET`
- `MONGODB_URI`
- `GEMINI_API_KEY` (optional; app falls back to mock responses when absent)
- `PORT`
- `NODE_ENV`

## Architecture (high level)

- Frontend communicates with backend via REST for auth/topics/debates/leaderboard, and via WebSocket for realtime debate.
- Backend stores debates and scoring results in MongoDB.
- AI Judge scoring uses Gemini (or deterministic mock fallback) to produce structured scores and winner.

### Architecture diagram description

Text description:
1. Client Browser (React)
2. REST API (Express) for auth, topics, debates, scoring, leaderboard, admin.
3. WebSocket channel for streaming AI debate responses.
4. Gemini Adapter (server-side) calling Gemini API or Mock Provider.
5. MongoDB persistence layer (users/topics/debates/scores/leaderboard).
6. Admin panel uses admin-protected REST endpoints.

## Jenkins CI/CD (usage)

- Jenkinsfile at repo root.
- Typical pipeline:
  - checkout
  - install dependencies
  - build frontend
  - docker build backend/frontend
  - optional smoke steps

## Setup (local dev without Docker)

Not required for this task; Docker is the recommended path.

## Viva Questions & Answers

**Q1: Why use WebSockets instead of polling?**
A: The debate requires streaming updates. WebSockets provide low-latency bidirectional communication, reducing overhead and improving UX.

**Q2: How do you secure admin endpoints?**
A: JWT auth middleware sets `req.user`; admin endpoints validate `role === 'admin'`.

**Q3: How does mock fallback work?**
A: When `GEMINI_API_KEY` is missing, the Gemini adapter returns deterministic mock responses and scores so the system remains testable.

**Q4: Where are scores persisted?**
A: After debate completion, the backend computes scores and winner and stores them as part of the debate document (and optionally derives leaderboard stats).

**Q5: How do you ensure production readiness?**
A: Input validation, consistent error responses, environment-based configuration, Dockerized runtime, and CI pipeline.

