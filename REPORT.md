# Phase 1 Acceptance Report (draft)

Status: **draft** — tasks that need real Clerk/Aiven credentials or a browser pass are marked `PENDING` and will be completed once credentials land.

Environment: Next.js 16.4.6 (Turbopack), React 19.3, TypeScript 5.9 (strict), Tailwind v4.3.3, pnpm 12.23.0, Node v26.13.0, git 2.56.

## Acceptance criteria (§9)

| # | Criterion | Status | Evidence |
|---|---|---|---|
| 1 | `pnpm install && pnpm typecheck && pnpm lint && pnpm test` clean; zero `any`, zero `@ts-ignore` | **PASS** | All exit 0; vitest 9/9 passed; `rg` for `\bany\b|@ts-ignore` over `src/ tests/ scripts/` → no matches |
| 2 | `pnpm content:validate` validates 3 questions, summary table, non-zero on broken file | **PASS** | Summary table prints all 3 questions; corrupted `reverse-string.json` (removed `solution`) → exit 1; restored → exit 0 |
| 3 | `pnpm build` succeeds; `/` and `/learn/[slug]` static/SSG; exactly 3 dynamic `ƒ` routes | **PARTIAL** | Build green; `/` and `/learn` static (`○`), `/learn/[slug]` SSG for all three slugs (`○`). The 3 dynamic routes are the sync/webhook API routes — **PENDING** on Task 7/11 (DB credentials) |
| 4 | Fresh browser: `/` with JS disabled renders; Google sign-in; `/learn` lists 3 problems; `two-sum` tabs switch code | **PENDING** | Needs Clerk credentials + fresh profile (production server serves `/`, `/learn/two-sum`, `/sign-in` → 200) |
| 5 | Amended offline behaviour (a–c) | **PENDING** | Needs browser pass |
| 6 | `users` row via push; delta insert; pull returns it; double-push no dup | **PENDING** | Needs real Aiven `DATABASE_URL` |
| 7 | `/api/sync/push` no cookie → 401; 999 rows → 400 | **PENDING** | Route not built (blocked on Task 7) |
| 8 | Lighthouse mobile perf ≥ 90; report four scores | **PARTIAL** | `lighthouse --preset=perf --form-factor=mobile --only-categories=performance` → **performance 0.96**. Full four-score run deferred (user: speed testing later) |
| 9 | Keyboard-only pass on `/` and `/learn/two-sum` | **PENDING** | Needs browser pass |
| 10 | `rg -n "codemirror|monaco|pyodide|web-llm|clang|speechSynthesis|SpeechRecognition" src/` → no matches | **PASS** | Exact `rg` and `pnpm check:boundary` (44 files) → no matches |

## Known gaps (tagged)

- Full offline reload (refresh while offline) requires a service worker — `TODO(phase-8)` (documented, not a passing criterion).
- First-run download sizes & hardware numbers are placeholders — `TODO(phase-2): verify` (FAQ).
- `'anon'` progress rows are not yet migrated on login — `TODO(phase-6)` marker in `src/lib/local/progress.repo.ts`.

## Dependency list (resolved)

Runtime: `@clerk/nextjs@7.10.10` (auth), `drizzle-orm@0.45.4` (ORM), `postgres@4.1.1` (driver), `dexie@4.4.7` + `dexie-react-hooks@4.4.0` (local store), `zod@4.6.7` (validation), `zustand@5.1.0` (session store), `react-markdown@10.1.0` (statement rendering), `svix@2.11.1` (webhook verification), `nanoid@6.0.2` (deviceId), `server-only` (server guards).

Dev: `drizzle-kit@0.31.11`, `vitest@5.1.2`, `@testing-library/react@16.3.3`, `jsdom@31`, `tsx@4.23.15`, `fake-indexeddb@6.2.8` (Dexie tests), `eslint@9` + `eslint-config-next@16.4.6`, `tailwindcss@4.3.3` + `@tailwindcss/turbopack`, shadcn/ui (radix-nova preset) + `button, card, badge, skeleton, separator, tooltip, sonner`.

## Amendment-5 substitutions (tool names only)

1. **Next 16 middleware → `proxy.ts`** (middleware renamed in Next 16). Clerk gate will be implemented as `src/proxy.ts` (Task 11, pending).
2. **Lint script** is plain `eslint` (flat config `eslint.config.mjs`) — `next lint` is removed in Next 16.
3. **shadcn CLI v4**: `init` requires `-b radix` + a preset (`-p nova`) instead of the old base-color flag; components use the `radix-nova` style.
4. **Lighthouse CLI**: `--preset=mobile` no longer exists; used `--preset=perf --form-factor=mobile`.
5. **Clerk v7**: `UserButton` no longer accepts `afterSignOutUrl` (prop removed); dropped the prop.

## Deviations from the brief

- `ClerkProvider` lives in `src/app/(app)/layout.tsx` and `src/app/(auth)/layout.tsx` **only** (amendment 1); marketing group ships zero Clerk JS.
- Added `src/app/(auth)/sign-in/[[...sign-in]]/page.tsx` and `.../sign-up/[[...sign-up]]/page.tsx` (needed for self-hosted Clerk routes); wrapped in `<Suspense>` per Next 16 Cache Components prerender rule.
- Root layout uses `next/font/google` serif display `Fraunces` + humanist sans `Source_Sans_3` (exposed as `--font-display` / `--font-body`).
- Landing FAQ uses native `<details>` (shadcn accordion was not in the pinned component list — no new dependency).
- Header shows a "Learn" link (problem switcher lives on the `[slug]` page as Previous/Next).

## Phase 2 first step

Wire the CodeMirror 6 workspace + a Pyodide worker as the judge for `two-sum` in all three languages, keeping the read-only statement panel. Then add per-language harness generation and a hard 5 s worker timeout before touching the LLM.

## Blocked on credentials

Tasks 7 (Drizzle schema/client/migration + connect) and 11 (proxy gate, Clerk webhook, sync push/pull with `ensureUser()`) require real Clerk keys and the Aiven `DATABASE_URL` in `.env.local`. Current `.env.local` contains placeholders (verified, values never echoed).
