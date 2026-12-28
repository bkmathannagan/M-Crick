# M-Crick — Grassroots Cricket Scoring & Live Scorecards

Open-architecture, India-first grassroots cricket scoring platform designed to keep core scoring, stats, and tournament tables 100% free.

## Monorepo Architecture

- `packages/cricket-engine` — Pure, deterministic event-sourced scoring reducer + Zod schemas (supports ICC limited-overs, India grassroots tennis/box rules, configurable wide/no-ball re-ball, last-man-stands, Super Over, optional Wagon Wheel coordinates, and instant Undo).
- `apps/api` — Fastify + Drizzle ORM + PostgreSQL + Redis Pub/Sub API with pluggable Phone OTP auth (mock dev / MSG91 prod), auto-claiming shadow player profiles, single-scorer lease locks with explicit handoff, idempotent batch sync, and live SSE score streaming.
- `apps/web` — Next.js + Tailwind CSS public live scorecards (`/match/[id]` via SSE), sunlight-first light mode + dark mode toggle, and interactive `/demo` scorer.
- `apps/mobile` — React Native (Expo) offline-first scorer app with local `expo-sqlite` event queue and sunlight-readable Scorer Pad.

## Quick Start

```bash
# 1. Install dependencies
pnpm install

# 2. Start PostgreSQL 16 + Redis 7 locally
pnpm db:up

# 3. Copy environment template & push Drizzle schema
cp .env.example .env
pnpm db:push

# 4. Run unit tests & typechecks
pnpm test
pnpm typecheck

# 5. Start API (port 4000) & Web (port 3000)
pnpm dev
```

Visit `http://localhost:3000/demo` to test the interactive scorer powered directly by `@m-crick/cricket-engine`, or `http://localhost:3000` for live API matches.
