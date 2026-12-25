# KRIKBUZZ LIVE — AI-Powered Real-Time Cricket Match Centre

**Tagline:** *Every Ball. Every Moment. Every Prediction.*

A full-stack, real-time cricket broadcasting platform built with React, Vite, TypeScript, Tailwind CSS, Node.js, Express, Socket.IO, PostgreSQL, Prisma ORM, JWT + bcrypt, and Gemini AI.

---

## 1. Architecture Overview

- **Frontend (`frontend/`)**: React 19 + Vite + TypeScript + Tailwind CSS v4 + Recharts + Framer Motion + Socket.IO Client.
- **Backend (`backend/`)**: Node.js + Express + TypeScript + Socket.IO (`/ws`) + Prisma ORM + JWT + bcrypt.
- **Live Cricket Simulator**: Runs continuously on the backend for match `demo`, generating a ball every 3 seconds, rotating strike, counting only legal deliveries in overs, auto-advancing innings indefinitely, persisting every ball with an increasing `seq`, and broadcasting over Socket.IO.
- **Realtime Sync & Replay**: Clients connect to `/ws?matchId=demo&since=<lastSeq>`. Missed balls are replayed in ascending `seq` order before live events are delivered, with client-side deduplication.
- **AI Features**: Gemini API integration for ball-by-ball commentary, grounded **Ask the Match** Q&A, and **Fan Chat** moderation—with deterministic fallbacks when `GEMINI_API_KEY` is not set.

---

## 2. Prerequisites

- **Node.js** 20+ and **npm**
- **PostgreSQL** 15+ (or Docker via `docker-compose.yml`)
- Optional: **Redis** (for horizontal WebSocket scaling)
- Optional: **Gemini API Key** (`GEMINI_API_KEY`)

---

## 3. Setup & Running Locally

### Step 1: Start PostgreSQL (and optional Redis)
```bash
docker compose up -d
```

### Step 2: Configure Environment Variables
Copy `.env.example` to `.env` in the root directory (and optionally `backend/.env`):
```bash
cp .env.example .env
```

### Step 3: Install Dependencies & Run Migrations
```bash
cd backend
npm install
npx prisma generate
npx prisma migrate dev --name init
npm run dev
```

In a second terminal, start the frontend:
```bash
cd frontend
npm install
npm run dev
```

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:4000`
- Health Check: `GET http://localhost:4000/api/health`

---

## 4. Running Tests

```bash
cd backend
npm test
```

---

## 5. Scaling to 100,000 Concurrent Fans

1. **Horizontal WebSocket Scaling**: Set `REDIS_URL` to enable Redis Pub/Sub (`ioredis`) in `backend/src/services/socket.ts` so multiple stateless backend instances share match room broadcasts.
2. **Single-Writer Simulator**: Run the simulator on a dedicated worker instance while API/WebSocket nodes scale horizontally behind a load balancer with sticky sessions (or WebSocket-only transport).
3. **Database Efficiency**: `Ball` is indexed on `(matchId, seq)` and `(matchId, inningsNumber, overNumber)`. `Prediction` enforces `@@unique([matchId, userId, innings, over])` at the database level to prevent duplicates under high concurrency.
4. **Edge Caching**: Static frontend assets and `GET /api/matches` can be cached at a CDN/reverse proxy, while `/ws` handles real-time deltas.
