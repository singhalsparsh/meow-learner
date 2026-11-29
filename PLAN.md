# PLAN — Phase 1: Shell, auth, contracts, local cache

Brief: `docs/01-phase-1-prompt.md`. Locked stack: `docs/00-master-plan.md` §1–2. Content contract: `content/question.schema.json`; reference fixture: `content/questions/two-sum.json` (must not be modified). This revision incorporates the five approved amendments.

## 0. Findings before work starts

- `.env.local` is **absent** at the repo root (verified). Per user approval: tasks 1–6 may proceed with **placeholder values** in `.env.local`. **BLOCKING GATE before task 7:** if `DATABASE_URL` or the Clerk keys are absent or obviously fake, stop and report. Never invent credentials; never create a scratch database anywhere.
- Workspace is not yet a git repo and has no `.gitignore`. Baseline: `docs/` + `content/` + `PLAN.md`.
- Node/pnpm versions verified in task 1 (`node -v` ≥ 20.x per runbook).

## 1. Tasks (numbered; each ends with one conventional commit unless marked "commit: none")

1. **Toolchain check** — `node -v`, `pnpm -v`, `git --version`; confirm `docs/`/`content/` intact and `content/questions/two-sum.json` byte-identical. Commit: none.
2. **git init + .gitignore + baseline commit** — `.gitignore` (node_modules, .next, out, .env*.local, .env, .vercel, spike, *.log, .DS_Store, coverage, *.tsbuildinfo); commit `chore: baseline plan, phase 1 brief, question contract` (docs, content, PLAN.md).
3. **`.env.local` (placeholders)** — per approval, seed placeholder values (Clerk keys + `DATABASE_URL`) — gitignored, never committed, values never echoed. Commit: none. Key names recorded here: `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `CLERK_WEBHOOK_SECRET`, `DATABASE_URL`, `NEXT_PUBLIC_CLERK_SIGN_IN_URL`, `NEXT_PUBLIC_CLERK_SIGN_UP_URL`, `NEXT_PUBLIC_CLERK_SIGN_IN_FORCE_REDIRECT_URL`, `NEXT_PUBLIC_CLERK_SIGN_UP_FORCE_REDIRECT_URL`.
4. **Scaffold Next.js app** — `create-next-app` (current stable), pnpm, App Router, `src/`, TypeScript strict, Tailwind. Root is non-empty → scaffold to a temp dir, then move generated files in, **preserving** `docs/`, `content/`, `.env.local`, `.git`, `PLAN.md`; verify via `git status` + SHA256 of `two-sum.json`. Per **amendment 5**, if the scaffolded Next version renames files (e.g. `proxy.ts` instead of `middleware.ts`) or changes the lint script, take the documented modern equivalent and log every substitution for the final report — this licence covers tool *names* only, never a locked library. Commit `build(scaffold): scaffold next.js app via create-next-app`.
5. **Install dependencies** — runtime: `@clerk/nextjs`, `drizzle-orm`, `postgres`, `dexie`, `dexie-react-hooks`, `zod`, `zustand`, `react-markdown`, `svix`, `nanoid`, `server-only`; dev: `drizzle-kit`, `vitest`, `@testing-library/react`, `jsdom`, `tsx`; shadcn/ui init + `button`, `card`, `badge`, `skeleton`, `separator`, `tooltip`, `sonner`. Resolved versions pinned by lockfile. Commit `chore(deps): pin runtime and dev dependencies`.
6. **`src/lib/env.ts` + `.env.example`** — zod schema for the 8 env keys above; friendly startup error naming only missing/invalid vars (never values); `server-only` guard; `.env.example` documented with placeholders only. Commit `feat(env): zod env validation with friendly startup errors`.
7. **DB layer — GATED on real credentials** — `src/lib/db/schema.ts` (users / progress / attempts + indexes `progress(userId)`, `attempts(userId, createdAt desc)`), `src/lib/db/client.ts` (postgres.js singleton: `max: 3`, `idle_timeout: 20`, `prepare: false`, `ssl: 'require'`, dev-safe `globalThis` cache), `drizzle.config.ts`, migration generate+apply, connect check vs Aiven. Stop before this task and report env status if creds are absent/fake. Commit `feat(db): drizzle schema, singleton client, migration`.
8. **Content contract — split per amendment 4**
   - **8a** `src/lib/content/schema.ts` (zod mirror of `content/question.schema.json`, `export type Question`), `src/lib/content/load.ts` (build-time read+validate all JSON, throw on invalid/duplicate slug, `version` in cache key), `scripts/validate-content.ts` + `pnpm content:validate`; validated against `content/questions/two-sum.json` only. Commit `feat(content): zod question schema + build-time validator`.
   - **8b** write `content/questions/reverse-string.json` (easy/strings) and `content/questions/max-subarray.json` (medium/arrays-dp) per brief §8 (6+ tests each, ≥2 visible, 3-level ladder with `sketch` prose, canonical solutions in Python/C/C++, warm `tutorScript`, every `explain` as a question, max-subarray includes an all-negative test). Commit `feat(content): add reverse-string and max-subarray questions`. 8b is isolated so UI tasks never queue behind it.
9. **Local store (Dexie)** — `src/lib/local/dexie.ts` (version 1 stores exactly per brief §5.4), `src/lib/local/progress.repo.ts` (`getProgress`, `listProgress`, `upsertProgress` → dirty:true/updatedAt:now, `markClean`, `pendingDeltas`; all work with `userId === 'anon'`; `// TODO(phase-6): migrate anon rows` marker), `src/lib/local/content.cache.ts` (`cacheQuestions(version)`, `getCachedQuestion(slug)`), `src/lib/local/meta.ts` (deviceId nanoid, lastSyncAt, localOnly). Commit `feat(local): dexie store, progress repo, content cache`.
10. **Session + sync client** — `src/stores/session.ts` (zustand: current problem, localOnly, derived xp); `src/lib/sync/client.ts` (push/pull stubs used by UI; offline-safe; on 503 set `localOnly` + one quiet toast). Commit `feat(sync): session store and offline-safe sync client`.
11. **Middleware-ish gate + 3 API routes** — gate file (`middleware.ts`, or modern equivalent such as `proxy.ts` per amendment 5) protecting `/learn*`; `src/app/api/webhooks/clerk/route.ts` (svix verify with `CLERK_WEBHOOK_SECRET`; `user.created|user.updated` → upsert; `user.deleted` → delete attempts/progress then user; ignore unknown); `src/app/api/sync/push/route.ts` and `src/app/api/sync/pull/route.ts` (both `runtime='nodejs'`, `dynamic='force-dynamic'`, `Cache-Control: no-store`, try/catch → 503 `{ ok:false, reason:'db_unavailable' }`). Push: `auth()` else 401; zod body `{ progress: ProgressDelta[], attempts?: AttemptRow[] }` ≤50 progress + ≤20 attempts else 400; **`ensureUser()` lazy upsert at top** (`auth()` → upsert into users, on conflict do nothing); `onConflictDoUpdate` last-write-wins on `updatedAt`, `attemptsCount` takes `max()`; insert attempts; respond `{ ok:true, serverTime }`. Pull: progress + last 50 attempts + `serverTime`. Commit `feat(api): clerk webhook + sync push/pull with ensureUser`.
12. **Design system + shell + auth layouts (amendment 1)** — `src/app/globals.css` (tokens `--bg`…`--danger`, radius 14/10px, 1px borders, max-width 1120px, 15–17px/1.6, serif display + humanist sans via `next/font`, 150–200ms ease-out, motion wrapped in `prefers-reduced-motion: no-preference`); root `src/app/layout.tsx` = fonts + Toaster **only** (no Clerk); **`src/app/(app)/layout.tsx` holds `ClerkProvider`** + Header; **`src/app/(auth)/layout.tsx` wraps sign-in/sign-up in `ClerkProvider`**, with `src/app/(auth)/sign-in/[[...sign-in]]/page.tsx` and `src/app/(auth)/sign-up/[[...sign-up]]/page.tsx` rendering Clerk's `<SignIn/>`/`<SignUp/>`; the `(marketing)` group ships **zero Clerk JS**; `src/components/layout/{Header,Logo,OfflineBanner,LocalBadge}.tsx`; `src/components/mascot/Mochi.tsx` (inline SVG < 3 KB, `curl`/`peek`/`happy`, `currentColor`); shadcn ui components. Commit `feat(shell): design tokens, layouts, mascot, offline banner`.
13. **Landing page** — `src/app/(marketing)/page.tsx` + `src/components/landing/{Hero,HowItWorks,WhyDifferent,Personas,PrivacySection,FAQ,Footer}.tsx` per brief §6 `/` (eyebrow, italic serif accent, CTAs `Start learning free`→`/sign-in` and `See how it works`→`#how`, trust line, `aria-hidden` static workspace mock, `#how` 3 cards, 4 feature rows, 3 persona cards with 2 "unlocks later" badges, privacy paragraph, 5 FAQs with `TODO(phase-2): verify` numbers, footer `Privacy · Terms · Status`). Not editor libs, no images, no client JS beyond nav/CTA. Commit `feat(landing): static marketing page`.
14. **Learn pages** — `src/app/(app)/learn/page.tsx` (client-rendered: populate from cached/bundled content + merge local progress; cards with title/difficulty/topics/status chip/estimated minutes; XP chip `0`; `UserButton`; footnote `3 problems available offline`; empty state Mochi `peek`); `src/app/(app)/learn/[slug]/page.tsx` (server-render statement via `react-markdown`, examples in monospace cards, constraints, Previous/Next; read-only starter code with Python/C/C++ tab strip that only switches snippets; disabled "Mochi is waking up" panel + `The tutor arrives in the next update`; working `Copy code`; `generateStaticParams` from content slugs; unknown slug → `notFound()`; hydrate only tabs); `src/app/(app)/not-found.tsx`. Commit `feat(learn): problem list and question pages`.
15. **Tests + scripts (amendment 3)** — `tests/unit/content-schema.test.ts`, `tests/unit/progress-repo.test.ts` (vitest suite that stays green forever); **`scripts/check-phase-boundary.ts`** (phase-boundary script, tagged `TODO(phase-2)`, wired as **`pnpm check:boundary`**, kept **out of vitest** because it fails by design once Phase 2 lands). Wire `pnpm typecheck` (tsc --noEmit), `pnpm lint` (modern equivalent per amendment 5), `pnpm test`, `pnpm content:validate`, `pnpm check:boundary`, `pnpm db:generate|migrate|studio`. Commit `test: unit tests + phase-boundary script`.
16. **Acceptance battery + report** — execute every criterion in §9 below, capture evidence, fix until pass; report: file-by-file diff summary, AC table, dependency list with sizes, **every amendment-5 substitution**, every deviation, all TODOs with phase tags (incl. **KNOWN GAP: full offline reload — `TODO(phase-8)`**), and the first Phase 2 step. Commit `docs: phase 1 acceptance report`.

## 2. Dependency order

Amend PLAN.md → 1 toolchain → 2 git baseline → 3 `.env.local` placeholders → 4 scaffold → 5 deps → 6 env.ts → **GATE (report env status)** → 7 DB → 8a content contract → 8b authored questions → 9 Dexie → 10 session/sync client → 11 gate + API routes → 12 shell/auth layouts → 13 landing → 14 learn pages → 15 tests/scripts → 16 acceptance battery/report.

Rationale: DB and content contracts land before UI so pages consume validated loaders; 8b is isolated so UI tasks never queue behind it; verification is last because it needs the whole app.

## 3. The three risks in this brief

1. **Non-empty root vs the scaffolder.** `create-next-app` refuses/asks when the target directory has files (`docs/`, `content/`, `.env.local`, `.git`, `PLAN.md`). Mitigation: temp-dir scaffold + explicit move, then prove docs/content untouched via `git status` + SHA256 of `two-sum.json` (task 4).
2. **"Refresh works in Offline mode" vs Clerk middleware gating, with no service worker this phase.** Amended per approval: Phase 1 verifies offline *behaviour* (no crash + banner; client-side nav works from IndexedDB while loaded) and keeps the gate intact; **full offline reload is a documented KNOWN GAP tagged `TODO(phase-8)`** (requires a service worker), recorded in the report — never counted as passing, never "fixed" by weakening the gate.
3. **Stack-pin drift on "latest" versions.** Next.js latest + Tailwind v4 + shadcn/ui + Clerk + Drizzle/`postgres.js` at "latest". Mitigation: pin resolved versions in the lockfile, stand up a trivial page + DB connect early (tasks 5–7), consult official docs on error, and per brief §10.5 stop-and-ask rather than silently substituting a *locked library*. **Amendment 5 narrows this**: modern equivalents are allowed for tool *names* (e.g. `proxy.ts` over `middleware.ts`, changed lint script, Tailwind v3 shadcn template) but every substitution is logged in the final report.

## 4. Acceptance criteria — verification plan (§9, amended)

| # | Criterion | How I verify | Evidence |
|---|---|---|---|
| 1 | `pnpm install && pnpm typecheck && pnpm lint && pnpm test` clean, zero any, zero @ts-ignore | run the chain; `rg -n "\bany\b|@ts-ignore" src/ tests/ scripts/` | pasted output |
| 2 | `pnpm content:validate` validates 3 questions, summary table, non-zero on broken file | run → summary table; temporarily corrupt `content/questions/reverse-string.json` → non-zero; restore from git | both outputs |
| 3 | `pnpm build` ok; `/` + `/learn/[slug]` static/SSG; exactly 3 `ƒ` dynamic (sync push, sync pull, webhook) | `pnpm build`; parse route table (`○`/`●` vs `ƒ`) | pasted build tail |
| 4 | fresh browser profile: `/` with JS disabled renders text/layout; Google sign-in works; `/learn` lists 3 problems, 3 "Not started"; two-sum shows statement/examples/tabs switch code | `pnpm start`; fresh Chrome profile; DevTools JS-off first, then sign-in, then walk-through | screenshots + console |
| 5 | **amended** offline behaviour: (a) DevTools offline → app does not crash, `OfflineBanner` appears; (b) client-side navigation to `/learn/two-sum` works from the IndexedDB content cache while the page is loaded; (c) clerkMiddleware still gates `/learn*` — gate not weakened | DevTools Offline; navigate; check banner + cached content; verify gate/ on non-authed requests | screenshot + console + gate check |
| 6 | after sign-in `users` has exactly one row; push a fake delta inserts it; pull returns it; double-push doesn't duplicate | `pnpm db:studio` or `psql` on Aiven; push → check; pull → check; re-push same delta → count still 1 | SQL/Studio output |
| 7 | `curl -X POST /api/sync/push` no cookie → 401; 999 progress rows → 400 | `curl -i` on both | status lines |
| 8 | Lighthouse mobile perf ≥ 90 on built app, report 4 scores | `npx lighthouse http://127.0.0.1:3000 --preset=mobile --only-categories=performance --headless` against `pnpm start` | JSON summary |
| 9 | keyboard-only pass on `/` and `/learn/two-sum`: reachable, visible focus ring, no traps | manual Tab-only walkthrough | checklist, fixes if any |
| 10 | `rg -n "codemirror|monaco|pyodide|web-llm|clang|speechSynthesis|SpeechRecognition" src/` → no matches | run the command; mirrored by `pnpm check:boundary` | command output |

**Known gaps (recorded in report, not passing criteria):** full offline reload requires a service worker → `TODO(phase-8)`. No other known gaps at planning time.

## 5. Hard rules carried into every task

- Never echo `.env.local` values into repo, logs, console, or report; validation names vars only (task 6). `.env.example` documented, no secrets.
- Do not touch: `.github/`, anything outside the §4 path list, `content/questions/two-sum.json`.
- No `any`, no `@ts-ignore`, no dead files, comments explain *why* only; one conventional commit per task.
- `ensureUser()` trade-off (amendment): webhook route stays production-correct; the lazy `ensureUser()` upsert in push makes local dev work with zero tunnelling. Trade-off: a user who signs in and never pushes has no `users` row locally until first sync; production has two writers (webhook + ensureUser) — accepted, both idempotent upserts keyed on Clerk user id.
- Amendment 5 licence: tool-name substitutions allowed but each logged in the final report; locked library choices never substituted silently (stop-and-ask).

---

# PLAN — Phase 2 (Part B): in-browser IDE + judge

Brief: `04-phase-2-prompt.md` Part B. Runtime probe (B0) done — decisions in `docs/runtime-numbers.md`. This PLAN is written after the probe per B7.1. Part A (auth fix) is committed separately and gates this work.

## 0. Probe decisions (measured)

- C/C++: `@live-codes/clang-wasm@0.3.0` (7.43 MB compressed; cold compile ~5 s, warm ~3 ms/test; all 6 two-sum tests pass).
- Python: `pyodide@314.0.8` (12.8 MB core; init ~2.4 s, warm ~2 ms/test).
- Workers: one runtime per worker (Python worker + Clang worker for both C and C++).
- Hard kill: `Worker.terminate()` from a main-thread timer (tab never freezes). No SAB/COOP/COEP → Clerk unchanged. TLE costs one re-init (~2.4 s) on next run.

## 1. Tasks (numbered; one conventional commit each)

1. **Runtime types** — `src/lib/runtime/types.ts` (Lang, Verdict, RunRequest, RunResult, TestOutcome), `src/lib/runtime/verdict.ts` (fixed verdict order, pure), `src/lib/runtime/comparator.ts` (exact|tokens|float). Commit `feat(runtime): judge contracts, verdict order, comparator`.
2. **Dexie v2 + code store** — bump to version 2, add `code` store `[userId+questionId+lang]`, migration preserves existing tables; `src/lib/local/code.repo.ts` (get/set; autosave handled in UI). Commit `feat(local): dexie v2 code store with migration`.
3. **Workers** — `src/lib/runtime/py-worker.ts`, `src/lib/runtime/clang-worker.ts` (createCompiler('c'|'cpp') per lang), shared `runInWorker` protocol in `src/lib/runtime/worker-runtime.ts`; stdout 64 KB truncation marker; source cap 64 KB enforced. Commit `feat(runtime): pyodide + clang workers`.
4. **Judge** — `src/lib/runtime/judge.ts`: `judge.runTests(question, lang, source, opts)` sequential, stop after first fail unless `opts.all`, total wall 20 s, per-test progress callback, hidden tests stripped (pass/fail only), TLE via worker terminate + re-init. Commit `feat(runtime): judge orchestration with hard kill`.
5. **Editor package** — install `@codemirror/*` (lang-python, lang-cpp, view, state, search, commands, language), `src/components/editor/editor.tsx` (line numbers, bracket matching, search, theme tokens, tab 4, no autocomplete, soft wrap off, Ctrl/Cmd+Enter). Commit `feat(editor): codemirror 6 editor`.
6. **Learn page UI** — `src/components/tutor/JudgePanel.tsx` + toolbar (lang switcher per-question remembered, Run/Submit/Reset, save dot), console with test tabs (Testcase/Hidden), WA expected-vs-actual + show-whitespace, CE diagnostics, TLE line, per-test ms; toolchain setup card (progress, Cache API, saveData skip, retry); Mochi disabled strip; layout ≥1280 split / <1024 stacked. Commit `feat(learn): judge panel, console, toolchain UX`.
7. **Persistence + attempts** — autosave debounced 600 ms, restore on open, seed from starterCode; on every completed run append an `attempts` row via Dexie (`dirty: true`, short codeHash, lang, verdict, durationMs), never pushed. Commit `feat(learn): autosave + local attempt recording`.
8. **Boundary allowlist** — `scripts/check-phase-boundary.ts`: allow `codemirror|pyodide|clang` only under `src/components/editor/**` and `src/lib/runtime/**`; keep `web-llm|speechSynthesis|SpeechRecognition` forbidden. Commit `chore(boundary): allow editor/runtime toolchains`.
9. **Unit tests** — `tests/unit/comparator.test.ts`, `tests/unit/verdict.test.ts`, `tests/unit/judge-hidden.test.ts`, plus Dexie v2 migration test. Commit `test: comparator, verdict, judge-hidden, dexie v2`.
10. **E2E** — `tests/e2e/run-two-sum.spec.ts` with Playwright; dev-only auth-bypass route enabled only in test mode (documented as the Clerk-testing-token substitute if tokens are unavailable), asserts `6/6 passed` for Python. Commit `test(e2e): run two-sum python via dev auth bypass`.
11. **Acceptance battery + report** — run B6 criteria, bundle-size diff, `docs/runtime-numbers.md` final, `PHASE-2-REPORT.md`. Commit `docs: phase 2 acceptance report`.

## 2. Key files

- `src/lib/runtime/{types,verdict,comparator,judge,worker-runtime,py-worker,clang-worker}.ts`
- `src/lib/local/code.repo.ts`, `src/lib/local/dexie.ts` (v2)
- `src/components/editor/editor.tsx`, `src/components/tutor/JudgePanel.tsx`
- `src/app/(app)/learn/[slug]/page.tsx` (integrate editor + judge)
- `scripts/check-phase-boundary.ts`, `tests/unit/*`, `tests/e2e/*`

## 3. Hard rules (carried from brief)

- Do not weaken the Clerk gate; `/learn*` stays protected.
- No LLM, no voice, no hints, no chat, no sync changes, no D1/edge.
- Never touch `content/questions/two-sum.json`.
- Hidden test inputs/expected/stdout must never reach UI/DOM/storage/logs — enforced in the judge.
- Source ≤ 64 KB (reject with UI message), stdout ≤ 64 KB (truncate with marker).

## 4. Acceptance gate (B6) — verification notes

- B6.1 `pnpm install/typecheck/lint/test/build` green, zero `any`/`@ts-ignore`, `content:validate` still passes.
- B6.2 route table unchanged (3 `ƒ`); editor lazy-loaded; report initial JS gzip for `/learn/two-sum` ≤ 450 KB before any Run.
- B6.3 two-sum 6/6 in all three languages with canonical solutions; per-language numbers.
- B6.4 infinite loop `≤ 6 s` kill, TLE verdict, tab responsive, next Run works.
- B6.5 broken C++ → CE with `file:line:col` diagnostic; wrong-but-compiling → WA with expected/actual for visible test only.
- B6.6 hidden tests leak nothing in DOM/IndexedDB after a hidden failure.
- B6.7 offline Run succeeds with cached toolchain.
- B6.8 code survives reload per language; Reset restores starter; anon works.
- B6.9 `check:boundary` passes with allowlist.
- B6.10 no Phase 1 regression (auth retest, learn list, offline nav, sync 200/401).
- B6.11 `docs/runtime-numbers.md` filled; README/docs note worker ownership.
