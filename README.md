# MailEngine — Enterprise Email Scheduling System

**MailEngine** is a production-oriented enterprise email campaign scheduling and rate-limiting platform built with **Next.js 14+ (App Router, TypeScript, Tailwind CSS), Node.js, Express.js, BullMQ, Redis, MySQL, Prisma, NextAuth.js (Google OAuth), and Nodemailer (Ethereal SMTP)**.

---

## Core Architecture

```
Next.js Frontend (Port 3000)
  ├── NextAuth.js (Google OAuth 2.0 + Protected Dashboard Middleware)
  └── Operations Console (Campaigns, Scheduled Queue, Delivery Logs, Senders & Quotas)
          │
          ▼ HTTP/JSON (NEXT_PUBLIC_API_URL=http://localhost:3001/api)
Express Backend API (Port 3001)
  ├── Campaign & Recipient Validator (CSV/TXT deduplication & invalid email tracking)
  ├── Atomic Redis Rate Limiter (Lua script: 10 emails/hr per sender)
  ├── BullMQ Producer & Worker (5 concurrency, 1000ms send delay, retries + backoff)
  ├── Startup Recovery & Reconciliation Audit (MySQL <-> BullMQ consistency)
  └── Nodemailer SMTP Transport (Ethereal test inbox preview links)
          │                                 │
          ▼                                 ▼
MySQL 8.0 (Port 13306)               Redis 7 (Port 16379)
```

---

## Key Capabilities

1. **BullMQ Delayed Queue & Worker Processing**
   - Schedules delayed email jobs using `bullmq` with configurable concurrency (`WORKER_CONCURRENCY=5`), staggered send delay (`MIN_DELAY_MS_BETWEEN_SENDS=1000`), and exponential backoff retries (`EMAIL_JOB_ATTEMPTS=3`).
   - Deterministic SHA-256 idempotency keys (`sha256(senderId:recipientEmail:subject:scheduledAt)`) are used as BullMQ `jobId`s and unique MySQL constraints to prevent duplicate deliveries.

2. **Atomic Per-Sender Hourly Rate Limiting (Redis Lua)**
   - Enforces `MAX_EMAILS_PER_HOUR_PER_SENDER=10` independently per sender identity using an atomic Redis Lua script (`CHECK_AND_INCREMENT_LUA`).
   - Concurrent workers cannot race past the limit, and throttled senders do not consume quota from other senders.
   - When a sender reaches its hourly limit, the job is moved back to the delayed queue (`job.moveToDelayed`) until the next UTC hour window, when the Redis key expires and resets automatically.

3. **Restart Recovery & Reconciliation**
   - On startup, `runServerRecoveryAudit()` inspects `PROCESSING` and `PENDING` records in MySQL against BullMQ job states and `SendLog` records.
   - Resets orphaned `PROCESSING` jobs from unclean shutdowns, skips records already confirmed `SENT`, re-queues missing eligible jobs without duplicating `jobId`s, and reconciles active campaign statuses.

4. **Campaign & Multi-Sender Management**
   - Upload `.csv` (parsed via PapaParse) or `.txt` recipient lists with real-time validation, deduplication, and invalid recipient reporting.
   - Distributes emails across multiple sender accounts in `round-robin` or `single-sender` mode.
   - Dashboard tracks total campaigns, total emails, scheduled, pending, sent, failed, campaign progress bars, and per-sender hourly quota consumption.

5. **Authentication & Route Protection**
   - NextAuth.js with Google OAuth 2.0 and `middleware.ts` protecting dashboard routes.
   - Explicit auth error handling on `/auth/signin` and optional `DEV_MODE=true` credentials fallback for local development.

---

## Target Configuration Reference

| Setting | Default Value | Environment Variable |
|---|---|---|
| Frontend Port | `3000` | `NEXTAUTH_URL` |
| Backend API Port | `3001` | `PORT` |
| MySQL Port | `13306` | `MYSQL_PORT` / `DATABASE_URL` |
| Redis Port | `16379` | `REDIS_PORT` |
| Per-Sender Hourly Limit | `10` | `MAX_EMAILS_PER_HOUR_PER_SENDER` |
| Email Send Delay | `1000` ms | `MIN_DELAY_MS_BETWEEN_SENDS` |
| Worker Concurrency | `5` | `WORKER_CONCURRENCY` |

---

## Quick Start

### 1. Configure Environment Variables

Copy the example files and populate your credentials (never commit `.env` files):

```bash
cp .env.example .env
cp apps/backend/.env.example apps/backend/.env
cp apps/frontend/.env.example apps/frontend/.env.local
```

Required for Google OAuth in `apps/frontend/.env.local`:
- `NEXTAUTH_SECRET` (random 32+ char secret)
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`

For local development without Google OAuth credentials, you may set `DEV_MODE=true` in `apps/frontend/.env.local` to enable the development admin login (`admin@mailengine.io` / `admin123`).

### 2. Start MySQL & Redis with Docker Compose

```bash
docker-compose up -d
```

This starts:
- **MySQL 8.0** on `localhost:13306` (`mailengine_db`)
- **Redis 7** on `localhost:16379`

### 3. Install Dependencies & Initialize Prisma

```bash
npm install
npm run prisma:generate
npm run prisma:push
```

### 4. Run Development or Production Servers

```bash
# Run both backend (3001) and frontend (3000)
npm run dev

# Or run individually:
npm run dev:backend
npm run dev:frontend

# Production build:
npm run build
```

---

## Verification & Checks

```bash
# TypeScript typechecking across workspaces
npm run typecheck

# Linting across workspaces
npm run lint

# Prisma schema validation
npm run prisma:validate

# End-to-end restart safety & idempotency check (requires running backend + MySQL + Redis)
npm run verify:restart-safety

# Batch load check (1000+ recipients)
npm run verify:1000-load
```

---

## Repository Structure

```text
.
├── apps/
│   ├── backend/
│   │   ├── prisma/schema.prisma              # Campaign, Sender, Lead, ScheduledEmail, SendLog
│   │   └── src/
│   │       ├── config/env.ts                 # Typed environment configuration
│   │       ├── controllers/email.controller.ts
│   │       ├── lib/                          # Prisma & Redis client helpers
│   │       ├── queue/                        # BullMQ queue & worker
│   │       ├── services/                     # Ethereal SMTP, Rate Limiter, Recovery, Campaign
│   │       ├── app.ts                        # Express app & /health checks
│   │       └── index.ts                      # Bootstrap & graceful shutdown
│   └── frontend/
│       └── src/
│           ├── app/                          # App Router dashboard, NextAuth API, SignIn page
│           ├── components/                   # Header, StatsCards, Campaigns, Tables, Senders, ComposeModal
│           ├── lib/                          # Auth options & typed API client
│           └── middleware.ts                 # Route protection
├── scripts/
│   ├── verify-restart-safety.ts
│   └── verify-1000-load.ts
├── docker-compose.yml
├── .env.example
└── package.json
```
