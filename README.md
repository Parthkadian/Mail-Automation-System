# ✉️ MailEngine — Enterprise Email Scheduling System

[![License: MIT](https://img.shields.io/badge/License-MIT-violet.svg)](LICENSE)
[![Next.js](https://img.shields.io/badge/Frontend-Next.js%2014-black?logo=next.js)](https://nextjs.org/)
[![Express.js](https://img.shields.io/badge/Backend-Express.js-000000?logo=express)](https://expressjs.com/)
[![BullMQ](https://img.shields.io/badge/Queue-BullMQ%20%2B%20Redis-DC382D?logo=redis)](https://docs.bullmq.io/)
[![Prisma](https://img.shields.io/badge/ORM-Prisma%20%2B%20MySQL-2D3748?logo=prisma)](https://www.prisma.io/)

**MailEngine** is a full-stack enterprise email campaign scheduling, rate-limiting, and delivery telemetry platform built with **Next.js 14 (App Router, TypeScript, Tailwind CSS), Node.js, Express.js, BullMQ, Redis, MySQL, Prisma, NextAuth.js (Google OAuth 2.0), and Nodemailer (Ethereal SMTP)**.

---

## 🏗️ System Architecture

```text
Next.js 14 Operations Console (Port 3000)
  ├── NextAuth.js (Google OAuth 2.0 + Protected Dashboard Middleware)
  └── Luminous Glassmorphism Dashboard (Overview, Campaigns, Queue, Logs, Senders, Settings)
          │
          ▼ HTTP / JSON (NEXT_PUBLIC_API_URL=http://localhost:3001/api)
Express.js Backend & Worker Engine (Port 3001)
  ├── Campaign & Recipient Validator (PapaParse CSV / TXT + Invalid Email Tracking)
  ├── Atomic Redis Rate Limiter (Lua script: 10 emails/hr per sender)
  ├── BullMQ Delayed Queue & Worker (5 concurrency, 1000 ms send delay, exponential backoff)
  ├── Startup Recovery & Reconciliation Audit (MySQL <-> BullMQ consistency)
  └── Nodemailer SMTP Transport (Ethereal test inbox preview links)
          │                                 │
          ▼                                 ▼
MySQL 8.0 (Port 13306)               Redis 7 (Port 16379)
```

---

## ✨ Key Capabilities

- **⏱️ BullMQ Delayed Queue & Reliable Workers**
  - Dispatches delayed email jobs with configurable concurrency (`WORKER_CONCURRENCY=5`), staggered send delay (`MIN_DELAY_MS_BETWEEN_SENDS=1000` ms), and exponential backoff retries (`EMAIL_JOB_ATTEMPTS=3`).
  - Uses deterministic SHA-256 idempotency keys (`sha256(senderId:recipientEmail:subject:scheduledAt)`) as BullMQ `jobId`s and unique MySQL constraints to prevent duplicate deliveries.
- **🚦 Atomic Per-Sender Hourly Rate Limiting (Redis Lua)**
  - Enforces `MAX_EMAILS_PER_HOUR_PER_SENDER=10` independently per sender identity via an atomic Redis Lua script (`CHECK_AND_INCREMENT_LUA`) so concurrent workers cannot race past quotas or consume another sender's allowance.
  - Automatically defers throttled jobs back to the delayed queue (`job.moveToDelayed`) until the next UTC hour window resets.
- **🔄 Crash Resilience & Startup Reconciliation**
  - On startup, `runServerRecoveryAudit()` compares `PROCESSING` and `PENDING` MySQL rows against BullMQ job states and `SendLog` records, resetting stalled jobs, restoring missing jobs without duplicates, and reconciling campaign statuses.
- **📬 Campaign Management & Multi-Sender Routing**
  - Upload `.csv` (PapaParse) or `.txt` recipient lists with automated email validation, deduplication, and invalid recipient tracking.
  - Supports **Round-Robin** multi-sender distribution or **Single Dedicated Sender** targeting, plus live sender addition and hourly quota tracking.
- **🔐 Enterprise Auth & Glassmorphism UI**
  - NextAuth.js with Google OAuth 2.0, route-protecting middleware, explicit auth error handling, and an optional `DEV_MODE=true` local fallback.
  - Real-time dashboard tracking total campaigns, total/scheduled/pending/sent/failed emails, delivery activity charts, Kanban campaign pipelines, dispatch timelines, Ethereal preview links, and live infrastructure health checks.

---

## 🛠️ Technology Stack

| Layer | Technology |
|---|---|
| **Frontend** | Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, PapaParse, Axios |
| **Authentication** | NextAuth.js v4 (Google OAuth 2.0 + JWT Session Middleware) |
| **Backend API** | Node.js, Express.js, Zod, TypeScript |
| **Queue & Rate Limiting** | BullMQ v5, Redis 7 (`ioredis` + atomic Lua script) |
| **Database & ORM** | MySQL 8.0, Prisma ORM |
| **Email Transport** | Nodemailer + Ethereal SMTP |
| **Infrastructure** | Docker & Docker Compose |

---

## ⚙️ Configuration Reference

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

## 🚀 Quick Start

### 1. Clone & Configure Environment

```bash
git clone https://github.com/Parthkadian/Mail-Automation-System.git
cd Mail-Automation-System

cp .env.example .env
cp apps/backend/.env.example apps/backend/.env
cp apps/frontend/.env.example apps/frontend/.env.local
```

Populate `apps/frontend/.env.local` with:
- `NEXTAUTH_SECRET` (a random 32+ character secret)
- `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` (from Google Cloud Console with `http://localhost:3000/api/auth/callback/google` as an authorized redirect URI)
- Optionally `DEV_MODE=true` for local development credentials login (`admin@mailengine.io` / `admin123`)

### 2. Start MySQL & Redis via Docker Compose

```bash
docker-compose up -d
```

Starts **MySQL 8.0** on `localhost:13306` and **Redis 7** on `localhost:16379`.

### 3. Install Dependencies & Push Prisma Schema

```bash
npm install
npm run prisma:generate
npm run prisma:push
```

### 4. Launch Development or Production Servers

```bash
# Development mode (Frontend on :3000 + Backend on :3001)
npm run dev

# Or run individually:
npm run dev:backend
npm run dev:frontend

# Production build & start:
npm run build
npm run start --workspace=apps/backend
npm run start --workspace=apps/frontend
```

---

## 🧪 Verification & Quality Checks

```bash
# TypeScript checks across workspaces
npm run typecheck

# Linting across workspaces
npm run lint

# Prisma schema validation
npm run prisma:validate

# Restart safety & SHA-256 idempotency verification (requires running backend)
npm run verify:restart-safety

# 1,000+ recipient batch load test (requires running backend)
npm run verify:1000-load
```

---

## 📁 Repository Structure

```text
.
├── apps/
│   ├── backend/
│   │   ├── prisma/schema.prisma              # Campaign, Sender, Lead, ScheduledEmail, SendLog
│   │   └── src/
│   │       ├── config/env.ts                 # Typed environment configuration
│   │       ├── controllers/email.controller.ts
│   │       ├── lib/                          # Shared Prisma & Redis clients
│   │       ├── queue/                        # BullMQ queue & worker
│   │       ├── services/                     # Ethereal SMTP, Lua Rate Limiter, Recovery, Campaign
│   │       ├── app.ts                        # Express routes & /health checks
│   │       └── index.ts                      # Bootstrap & graceful shutdown
│   └── frontend/
│       └── src/
│           ├── app/                          # App Router dashboard, NextAuth API, SignIn page
│           ├── components/                   # Sidebar, Header, StatsCards, Charts, Tables, ComposeModal
│           ├── lib/                          # Auth options & typed API client
│           └── middleware.ts                 # Route protection
├── scripts/
│   ├── verify-restart-safety.ts
│   └── verify-1000-load.ts
├── docker-compose.yml
├── .env.example
├── LICENSE
└── package.json
```

---

## 👤 Author

**Parth Kadian**


---

## 📄 License

 **MIT License** 
