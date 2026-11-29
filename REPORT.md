# Phase 1 Acceptance Report

Status: **in progress** — remaining `PENDING` rows need a signed-in browser pass (Clerk + real session) which the agent cannot perform; the unauthenticated halves are verified below.

Environment: Next.js 16.4.6 (Turbopack), React 19.3, TypeScript 5.9 (strict), Tailwind v4.3.3, pnpm 12.23.0, Node v26.13.0, git 2.56. Aiven Postgres 18.7 (verified via `pnpm db:check`).

## Acceptance criteria (§9)

| # | Criterion | Status | Evidence |
|---|---|---|--|
| 1 | `pnpm install && pnpm typecheck && pnpm lint && pnpm test` clean; zero `any`, zero `@ts-ignore` | **PASS** | All exit 0; vitest 12/12 passed (3 files); `rg` for `\bany\b|@ts-ignore` over `src/ tests/ scripts/` → no matches |
| 2 | `pnpm content:validate` validates 3 questions, summary table, non-zero on broken file | **PASS** | Summary table prints all 3 questions; corrupted `reverse-string.json` → exit 1; restored → exit 0 |
| 3 | `pnpm build` succeeds; `/` and `/learn/[slug]` static/SSG; exactly 3 dynamic `ƒ` routes | **PASS** | Build green; `/` and `/learn` static (`○`), `/learn/[slug]` SSG for all three slugs (`○`); exactly three `ƒ`: `/api/sync/pull`, `/api/sync/push`, `/api/webhooks/clerk` (full route table below) |
| 4 | Fresh browser: `/` with JS disabled renders; Google sign-in; `/learn` lists 3 problems; `two-sum` tabs switch code | **PENDING** | Needs signed-in browser pass (smoke: `/`, `/learn/two-sum`, `/sign-in` → 200) |
| 5 | Amended offline behaviour (a–c) | **PENDING** | Needs browser pass |
| 6 | `users` row via push; delta insert; pull returns it; double-push no dup | **PENDING** | Schema migrated & verified; SQL/`psql` steps in `docs/ac7-browser-checks.md` §3; needs signed-in push |
| 7 | `/api/sync/push` no cookie → 401; 999 rows → 400 | **PARTIAL** | Unauthenticated half verified via curl: push → 401 `{"ok":false,"reason":"unauthorized"}`, pull → 401, unsigned webhook → 400 `{"ok":false,"reason":"missing_svix_headers"}`, `/learn` unauth → 307 → `/sign-in`. **Not marked PASS** — signed-in half must be run in the browser (`docs/ac7-browser-checks.md`) |
| 8 | Lighthouse mobile perf ≥ 90; report four scores | **PARTIAL** | `lighthouse --preset=perf --form-factor=mobile --only-categories=performance` → **performance 0.96**. Full four-score run deferred (user: speed testing later) |
| 9 | Keyboard-only pass on `/` and `/learn/two-sum` | **PENDING** | Needs browser pass |
| 10 | `rg -n "codemirror|monaco|pyodide|web-llm|clang|speechSynthesis|SpeechRecognition" src/` → no matches | **PASS** | Exact `rg` and `pnpm check:boundary` (52 files) → no matches |

## Task 7 / Task 11 evidence

### `pnpm db:check` output (run at workspace root)

```
[db:check] connected — PostgreSQL PostgreSQL 18.7 on
```

### Migration

- Filename: `drizzle/0000_daily_prodigy.sql` (journal `drizzle/meta/_journal.json`).
- Applied to Aiven via `pnpm db:migrate` → `migrations applied successfully!` (exit 0). `drizzle.__drizzle_migrations` has exactly 1 row. **Generate + migrate only — `push` never used.**

### DDL (verbatim from the migration)

```sql
CREATE TABLE "attempts" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"question_id" text NOT NULL,
	"lang" text NOT NULL,
	"verdict" text NOT NULL,
	"code_hash" text NOT NULL,
	"duration_ms" integer NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "progress" (
	"user_id" text NOT NULL,
	"question_id" text NOT NULL,
	"state" text DEFAULT 'not_started' NOT NULL,
	"best_verdict" text,
	"attempts_count" integer DEFAULT 0 NOT NULL,
	"hints_used" integer DEFAULT 0 NOT NULL,
	"last_attempt_at" timestamp with time zone,
	"updated_at" timestamp with time zone NOT NULL,
	"xp" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "progress_user_id_question_id_pk" PRIMARY KEY("user_id","question_id")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clerk_id" text NOT NULL,
	"email" text,
	"name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_clerk_id_unique" UNIQUE("clerk_id")
);
--> statement-breakpoint
ALTER TABLE "attempts" ADD CONSTRAINT "attempts_user_id_users_clerk_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("clerk_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "progress" ADD CONSTRAINT "progress_user_id_users_clerk_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("clerk_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "attempts_user_created_idx" ON "attempts" USING btree ("user_id","created_at" desc);--> statement-breakpoint
CREATE INDEX "progress_user_idx" ON "progress" USING btree ("user_id");
```

### Build route table (three-route ƒ)

```
Route (app)
┌ ○ /
├ ○ /_not-found
├ ƒ /api/sync/pull
├ ƒ /api/sync/push
├ ƒ /api/webhooks/clerk
├ ○ /learn
├   /learn/[slug]
│ ├ ◐ /learn/[slug]
│ ├ ○ /learn/max-subarray
│ ├ ○ /learn/reverse-string
│ └ ○ /learn/two-sum
├   /sign-in/[[...sign-in]]
│ └ ◐ /sign-in/[[...sign-in]]
└   /sign-up/[[...sign-up]]
  └ ◐ /sign-up/[[...sign-up]]

ƒ Proxy (Middleware)
```

## Known gaps (tagged)

- Full offline reload (refresh while offline) requires a service worker — `TODO(phase-8)` (documented, not a passing criterion).
- First-run download sizes & hardware numbers are placeholders — `TODO(phase-2): verify` (FAQ).
- `'anon'` progress rows are not yet migrated on login — `TODO(phase-6)` marker in `src/lib/local/progress.repo.ts`.
- `CLERK_WEBHOOK_SECRET` remains a documented placeholder (`whsec_placeholder`). The webhook route is **fail-closed**: missing/tampered signatures are rejected at request time (400/401) with a log line; the app boots fine with it unset, and there is no `if (!secret) skip` path. Unit-tested: `tests/unit/webhook-failclosed.test.ts` (3 tests). Production should set the real signing secret from Clerk's dashboard.

## Dependency list (resolved)

Runtime: `@clerk/nextjs@7.10.10` (auth), `drizzle-orm@0.45.4` (ORM), `postgres@4.1.1` (driver), `dexie@4.4.7` + `dexie-react-hooks@4.4.0` (local store), `zod@4.6.7` (validation), `zustand@5.1.0` (session store), `react-markdown@10.1.0` (statement rendering), `svix@2.11.1` (webhook verification), `nanoid@6.0.2` (deviceId), `server-only` (server guards).

Dev: `drizzle-kit@0.31.11`, `vitest@5.1.2`, `@testing-library/react@16.3.3`, `jsdom@31`, `tsx@4.23.15`, `fake-indexeddb@6.2.8` (Dexie tests), `eslint@9` + `eslint-config-next@16.4.6`, `tailwindcss@4.3.3` + `@tailwindcss/turbopack`, shadcn/ui (radix-nova preset) + `button, card, badge, skeleton, separator, tooltip, sonner`.

## Amendment-5 substitutions (tool names / conventions only)

1. **Next 16 middleware → `proxy.ts`** (middleware renamed in Next 16). Clerk gate lives in `src/proxy.ts`.
2. **Lint script** is plain `eslint` (flat config) — `next lint` is removed in Next 16.
3. **shadcn CLI v4**: `init` requires `-b radix` + a preset (`-p nova`) instead of the old base-color flag.
4. **Lighthouse CLI**: `--preset=mobile` no longer exists; used `--preset=perf --form-factor=mobile`.
5. **Clerk v7**: `UserButton` no longer accepts `afterSignOutUrl` (prop removed); dropped the prop.
6. **Clerk v7 deprecation**: `createRouteMatcher` is marked for removal in 7.10; the proxy gates `/learn*` with a plain pathname check instead (same protection, no deprecated API).
7. **Next 16 Cache Components**: the `runtime`/`dynamic` route-segment configs are rejected when `cacheComponents: true` is on. They were removed — `auth()`/`headers()` already force request-time rendering and POST handlers are never cached; `Cache-Control: no-store` is set on both sync responses.
8. **Drizzle migration ordering**: the first generated migration failed because the FK `ALTER`s ran before the `CREATE UNIQUE INDEX` on `users.clerk_id` (Postgres requires the unique constraint to exist at ALTER time). Fix: unique constraint declared inline on the column (`.unique()`), regenerated as one clean migration — noted as a deviation/finding, not a workaround.

## Deviations from the brief

- `ClerkProvider` lives in `src/app/(app)/layout.tsx` and `src/app/(auth)/layout.tsx` **only** (amendment 1); marketing group ships zero Clerk JS.
- Added `src/app/(auth)/sign-in/[[...sign-in]]/page.tsx` and `.../sign-up/[[...sign-up]]/page.tsx`; wrapped in `<Suspense>` per Next 16 Cache Components prerender rule.
- Root layout uses `next/font/google` serif display `Fraunces` + humanist sans `Source_Sans_3`.
- Landing FAQ uses native `<details>` (shadcn accordion not in pinned component list).
- Header shows a "Learn" link (problem switcher lives on the `[slug]` page as Previous/Next).
- `drizzle.config.ts` and `scripts/db-check.ts` read `DATABASE_URL` from `.env.local` directly (they cannot import `src/lib/env` because of the `server-only` guard).

## Phase 2 first step

Wire the CodeMirror 6 workspace + a Pyodide worker as the judge for `two-sum` in all three languages, keeping the read-only statement panel. Then add per-language harness generation and a hard 5 s worker timeout before touching the LLM.
