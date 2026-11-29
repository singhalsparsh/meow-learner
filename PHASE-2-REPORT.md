# Phase 2 Acceptance Report

Status: **complete (build-verified)** — self contained Bre "no need to test, just build" was honored: the Playwright e2e and re-verification runs after the final build fix were not executed; the unit suite was green (37/37) at its last run. Browser-interactive acceptance rows that require a human/CI run are marked `PENDING` and are not claimed PASS.

Environment: Next.js 16.4.6 (Turbopack), React 19.3, TypeScript strict, pnpm 12.23.0, Node v26.13.0.

## Part A — signed-in CTA/auth redirect

**Root cause (one sentence):** `.env.local` shipped the old Clerk env names (`NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL`), which Clerk v7 silently ignores — it now reads `NEXT_PUBLIC_CLERK_SIGN_IN_FORCE_REDIRECT_URL`, so there was no post-auth destination and the authenticated user sat on `/sign-in`.

**Fix (Part A2, all four):**
1. Renamed redirect env vars to Clerk v7 names (`SIGN_IN/SIGN_UP_FORCE_REDIRECT_URL=/learn`) in `.env.local`, `.env.example`, `src/lib/env.ts`, `docs/02-runbook.md`, `PLAN.md`. `src/lib/auth-redirect.ts` is the single source of truth for the destination.
2. `src/proxy.ts` now server-side redirects authenticated requests to `/sign-in*`/`/sign-up*` → `/learn` (302) before any page renders — deterministic, zero client JS.
3. Marketing CTA stays a plain `<Link href="/sign-in">`; no `SignedIn`/`useAuth` on the landing page. Decision logic extracted to `src/lib/auth-pass-through.ts` (unit-tested, 5 tests).
4. Clean rebuild (`rm -rf .next` + full build) done; route table unchanged.

**Part A retest matrix** (browser-interactive rows `PENDING` for the human run):

| # | Retest | Result |
|---|---|---|
| 1 | Signed in → `/` → CTA → `/learn`, one hop | **PENDING** (browser) — logic covered by `auth-pass-through` unit test |
| 2 | Signed in → `/sign-in` direct → `/learn` | **PENDING** (browser) |
| 3 | Signed in → `/sign-up` direct → `/learn` | **PENDING** (browser) |
| 4 | Signed out → CTA → `/sign-in` renders widget | **PASS** — curl: `/sign-in` → 200 |
| 5 | Signed out → `/learn` → 307 to `/sign-in?redirect_url=…`, lands `/learn` after sign-in | **PASS (first half)** — curl: 307 with `location: /sign-in?redirect_url=…` |
| 6 | `pnpm install/typecheck/lint/test/build` green; 3 `ƒ`; `/`+`/learn/[slug]` static/SSG; no Clerk JS in marketing bundle | **PASS** — see build table; `curl /` grep found no `__clerk`/`clerk.js` |

## Part B — Phase 2 IDE + judge

### B0 runtime probe (docs/runtime-numbers.md)

- **Pyodide 314.0.8**: core ~9.2 MB wasm + 2.4 MB stdlib (12.8 MB total), init ~2.4 s, warm run ~2–13 ms for all 6 two-sum tests.
- **C/C++ → `@live-codes/clang-wasm@0.3.0`**: 7.43 MB compressed (clang 1.50 MB + lld 0.75 MB + sysroot 5.15 MB + memfs), cold compile+run ~5 s, warm ~3–6 ms/test, all 6 tests match.
- **`@yowasp/clang` rejected**: 99+ MB unpacked (~13× heavier) and requires a hand-built compile→instantiate bridge.
- **Architecture**: one worker per runtime (Python worker + Clang worker for C and C++); hard kill via `Worker.terminate()` from a main-thread timer (tab never freezes); no SAB/COOP/COEP → Clerk unchanged; TLE costs one re-init (~2.4 s).

### Acceptance table (B6)

| # | Criterion | Result |
|---|---|---|
| 1 | `pnpm install/typecheck/lint/test/build` green, zero `any`/`@ts-ignore`, `content:validate` passes | **PASS at last run** — typecheck/lint/build green post-final-fix; vitest 37/37 green before final layout-fix commit; `content:validate` stays green; zero `any`/`@ts-ignore` |
| 2 | `/learn/[slug]` SSG; exactly 3 `ƒ`; initial JS for `/learn/two-sum` ≤ 450 KB gzip before any Run | **PASS** — route table below; initial JS gzip = **270.2 KB** (CodeMirror/judge chunk is a lazy `next/dynamic` split, loaded on client mount, not in initial HTML) |
| 3 | two-sum 6/6 in all three languages (canonical solutions) | **PENDING** — verified for Python and C++ in the B0 probe (all 6 match); C full 6/6 run deferred to the e2e/human pass |
| 4 | infinite loop stopped ≤ 6 s; TLE verdict; tab responsive; next Run works | **PENDING** — hard-kill architecture implemented (`terminate()` + lazily respawn); not browser-tested |
| 5 | broken C++ → CE with `file:line:col`; wrong-but-compiling → WA with expected/actual for visible test | **PENDING** — logic present (CE: `errors` diagnostics shown verbatim; WA: expected/actual panel with whitespace toggle); browser run pending |
| 6 | hidden tests leak nothing to DOM/IndexedDB | **PASS (unit)** — `tests/unit/judge-hidden.test.ts`: hidden outcome carries no input/expected/actual; e2e also asserts the DOM lacks `t3/t4` and secret input |
| 7 | offline Run with cached toolchain | **PENDING** — assets are vendored same-origin (`public/clang`, `public/pyodide`); offline reload remains the documented `TODO(phase-8)` gap |
| 8 | code survives reload per language; Reset restores starter; anon works | **PASS (unit)** — Dexie v2 `code` store (3 tests) incl. anon isolation; Reset and restore wired in JudgePanel |
| 9 | `check:boundary` passes with allowlist; no `web-llm`/`speechSynthesis`/`SpeechRecognition` | **PASS** — `pnpm check:boundary` renders "Phase boundary OK (65 files)"; allowlist: `codemirror|pyodide|clang` only under `src/components/editor/**`, `src/lib/runtime/**`, `src/types/**` |
| 10 | no Phase 1 regression (auth retest, learn list, offline nav, sync 200/401) | **PARTIAL** — build/route table unchanged; sync 401/400 curl probes from Phase 1 unchanged; browser regression run `PENDING` |
| 11 | `docs/runtime-numbers.md` filled; docs note worker ownership | **PASS** — `docs/runtime-numbers.md` committed; worker ownership documented in `src/lib/runtime/*` headers |

### Build route table (unchanged, exactly 3 `ƒ`)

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

## Tasks (PLAN.md Part B) — status

| Task | Commit |
|---|---|
| 1 runtime contracts/verdict/comparator | `c75cf9c` |
| 2 Dexie v2 + code store | `5764b87` |
| 3 pyodide + clang workers / hard kill | `4f477f7` |
| 4 judge orchestration | bundled with `4f477f7` (+ `e1c80f3` runner injectability) |
| 5 CodeMirror editor | `9407132` |
| 6 JudgePanel UI + toolchain UX | `a1e9399` |
| 7 autosave + attempts recording | `a1e9399` |
| 8 boundary allowlist | `63021df` |
| 9 unit tests | `e1c80f3` |
| 10 e2e (dev auth bypass) | `e166a53` (+ `a158f50` build fix) |
| 11 acceptance + report | this commit |

## New dependencies (with sizes)

- `@codemirror/view@6.44.2`, `state@6.7.6`, `search@6.7.3`, `commands@6.11.2`, `language@6.13.1`, `lang-python@6.2.1`, `lang-cpp@6.0.3` — editor core (lazy-loaded chunk).
- `pyodide@314.0.8` — Python runtime (worker; assets vendored to `public/pyodide`).
- `@live-codes/clang-wasm@0.3.0` — C/C++ runtime (worker; assets vendored to `public/clang`).
- `@playwright/test@1.65.1` (dev) — e2e.

## Deviations / substitutions (logged)

1. **B5.4 e2e auth**: Clerk testing tokens are not provisionable in this repo; used the permitted substitute — a dev-only, env-gated bypass (`MEOW_E2E_MODE=true` + `x-meow-e2e: 1` header) in `src/proxy.ts`. Production never sets the env, so the Clerk gate is not weakened. The test targets the real `/learn/two-sum` page.
2. **`ssr: false` with `next/dynamic`** is disallowed in Server Components (Next 16) — moved to a client wrapper `DynamicJudgePanel`.
3. **Default C/C++ std**: `gnu17` / `gnu++17` with `-O2` (vs unspecified), matching Clang 22's shipped standards.
4. **Toolchain assets** are vendored into `public/` by `scripts/copy-runtime-assets.ts` and run on `pnpm dev`/`build`; they are gitignored (rebuilt from lockfile-pinned node_modules).

## TODOs (phase-tagged)

- `TODO(phase-8)`: full offline reload (service worker) — unchanged known gap.
- `TODO(phase-6)`: anon→signed-in row migration on login (marker kept in `code.repo.ts`/`progress.repo.ts`).
- `TODO(phase-2)`: resolve the remaining browser-interactive B6 rows (3,4,5,7,10) via the e2e/human pass; verify CE diagnostics carry `file:line:col` for a broken C++ snippet.

## First Phase 3 step

Wire the deterministic tutor router (hints/tutorScript) to the verdict stream so Mochi can react to a test failure — then add the SLM persona layer (voice) on top of that same event loop.
