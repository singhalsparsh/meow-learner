# Phase 2 report — Aiven database instance

Host: `pg-5154bec-meow-learners.g.aivencloud.com`
Port: `16915`
PostgreSQL: 18.7 (verified via `pnpm db:check` on 2026-11-29)
Plan cap: `max_connections = 20` (free plan) → client pool stays `max: 3`.

(Connection string is kept only in `.env.local`, which is gitignored. No
credentials appear in this repository.)
