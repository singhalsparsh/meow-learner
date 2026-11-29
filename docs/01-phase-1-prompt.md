# PHASE 1 PROMPT — paste everything below the line into your coding agent

> Before pasting: create the repo folder, run nothing else. Attach/point the agent at
> `00-master-plan.md`, `content/question.schema.json` and `content/questions/two-sum.json`
> (they are referenced below as files in the repo — copy them to `content/` first).

---

You are implementing **Phase 1** of MEOW LEARNERS, a local-first, voice-first coding tutor web app.
Read `00-master-plan.md` sections 1–2 for context. Then follow this brief exactly.

## 0. The product in one line
A student opens a DSA problem, an AI cat tutor talks them through it while they solve it in an
**in-browser IDE**. The model, the compiler and the speech all run on the user's device. The server
stores identity, progress and question content — nothing else. That constraint drives every decision
you make; if you ever have to choose between "server does it" and "browser does it", the browser wins.

## 1. Scope of THIS phase
Build the skeleton the rest of the app hangs off. **Ship a real, deployed, offline-tolerant app with
zero AI and zero code execution in it.**

In scope:
1. Next.js (App Router) + TypeScript strict project, Tailwind + shadcn/ui, dark warm theme.
2. Static marketing landing page at `/`.
3. Clerk auth: `/sign-in`, `/sign-up`, `middleware.ts` protecting `/learn*`, `UserButton` in the app header.
4. Postgres (Aiven) + Drizzle: schema, migration, singleton client, 3 API routes (webhook + sync push + sync pull).
5. Dexie (IndexedDB) local store + typed repository layer; content cache with version invalidation.
6. Question content contract: zod schema validated at build time, 3 seeded question JSON files, a
   `/learn` list page and a `/learn/[slug]` page that renders statement, examples, constraints and
   starter code **read-only** (a `<pre>` block is fine — no editor this phase).
7. App shell: header (logo, problem switcher, XP chip, UserButton), offline banner, "local-only mode"
   badge, empty states, 404s.
8. Tests + scripts: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm content:validate`.

**Out of scope — do not build, do not scaffold, do not install:**
CodeMirror/any editor · Pyodide · clang/wasm anything · WebLLM/any LLM · Web Speech/TTS/STT · service
worker/PWA · attempts recording UI · leaderboards · payments · emails · analytics · i18n · dark/light
toggle · admin panel · question authoring UI. Phase 2 is the editor + judge, Phase 3 is the LLM. If you
find yourself importing any of those, stop.

## 2. Stack and pins
- Next.js latest stable, App Router, `src/` dir, TypeScript `strict: true`, no `any`.
- Tailwind CSS (v4 if the scaffolder gives it) + shadcn/ui components: button, card, badge, skeleton, separator, tooltip, sonner (toast).
- `@clerk/nextjs` (latest), Google + email code strategies.
- `drizzle-orm`, `drizzle-kit`, `postgres` (postgres.js driver). Aiven Postgres requires TLS.
- `dexie`, `dexie-react-hooks`, `zod`, `zustand`.
- `vitest` + `@testing-library/react` + `jsdom`, `tsx`.
- Package manager: **pnpm**. Enable `pnpm.overrides` not needed; keep deps minimal — every dependency must be justified in your report.
- Fonts: `next/font` only (no external `<link>` to Google Fonts at runtime). Use a serif display face for headings and a humanist sans for body; expose them as CSS vars.

## 3. Design system (implement as tokens in `globals.css`, not ad-hoc classes)
Dark, warm, "study at 1am" feel — warm charcoal rather than pure black, one amber accent, generous
whitespace, soft glows only on the hero.
```
--bg:        #100D0C   /* page */
--surface:   #171311   /* cards */
--surface-2: #1F1917   /* raised */
--border:    #2C2421
--text:      #F4EDE6
--muted:     #A79890
--accent:    #F0B45A   /* amber: CTAs, active state */
--accent-2:  #C96F4A   /* warm terracotta: hover/gradient */
--success:   #7BC47F
--danger:    #E06C60
```
Rules: radius 14px on cards / 10px on buttons; 1px borders instead of shadows except hero; max content
width 1120px; body text 15–17px, line-height 1.6; headings use the serif face with tight tracking and a
2px accent underline on one word max. Motion: 150–200ms ease-out, and every animation is wrapped in
`@media (prefers-reduced-motion: no-preference)`.

Mascot: **Mochi**, a minimal line-art cat — inline SVG only (no image files), 2–3 expressions
(`curl`, `peek`, `happy`). Keep the SVG under 3 KB, `currentColor` where possible.

## 4. Files to create

```
middleware.ts                      # clerkMiddleware, protect /learn(.*)
drizzle.config.ts
.env.example                       # documented, no secrets
src/app/layout.tsx                 # fonts, providers (ClerkProvider), toaster
src/app/globals.css                # tokens above
src/app/(marketing)/page.tsx       # landing
src/app/(app)/learn/page.tsx       # problem list
src/app/(app)/learn/[slug]/page.tsx
src/app/(app)/not-found.tsx
src/app/api/webhooks/clerk/route.ts
src/app/api/sync/push/route.ts
src/app/api/sync/pull/route.ts
src/lib/db/client.ts               # postgres.js singleton, dev-safe global
src/lib/db/schema.ts               # drizzle tables + relations
src/lib/content/schema.ts          # zod Question schema mirroring content/question.schema.json
src/lib/content/load.ts            # server: read+validate all JSON at build; client: from Dexie
src/lib/local/dexie.ts             # Dexie instance + versioning
src/lib/local/progress.repo.ts     # typed CRUD: getProgress, upsertProgress, listProgress
src/lib/local/content.cache.ts     # cacheQuestions(version), getCachedQuestion(slug)
src/lib/local/meta.ts              # deviceId (nanoid), lastSyncAt, localOnly flag
src/lib/sync/client.ts             # push/pull stubs used by UI, safe when offline
src/stores/session.ts              # zustand: current problem, localOnly, xp (derived)
src/components/layout/{Header,Logo,OfflineBanner,LocalBadge}.tsx
src/components/landing/{Hero,HowItWorks,WhyDifferent,Personas,PrivacySection,FAQ,Footer}.tsx
src/components/tutor/{TutorStage,StatementPanel,StarterCodeBlock}.tsx   # presentational only
src/components/mascot/Mochi.tsx
src/components/ui/*                # shadcn
scripts/validate-content.ts
tests/unit/{content-schema,progress-repo,comparator-less-skeleton}.test.ts
content/questions/two-sum.json     # provided — copy as-is
content/questions/*.json           # + 2 more you write (see 6)
```

## 5. Data contracts — conform exactly

### 5.1 Question content
`content/question.schema.json` is the source of truth. Mirror it in `src/lib/content/schema.ts` with
zod and export `type Question = z.infer<typeof QuestionSchema>`. Runtime rule: `load.ts` must throw at
build time if any file in `content/questions/` fails validation or if two questions share a slug. Add
`version` to the cache key so bumping it invalidates IndexedDB content.

### 5.2 Postgres (Drizzle) — only 3 tables, keep it this small
```ts
users     // id text pk (= clerk user id), email, name, imageUrl, createdAt, updatedAt
progress  // pk(userId, questionId), state enum('not_started','learning','solved'), bestVerdict text|null,
          // attemptsCount int default 0, hintsUsed int default 0, lastAttemptAt, updatedAt, xp int default 0
attempts  // id uuid pk default gen_random_uuid(), userId, questionId, lang text, verdict text,
          // codeHash text, durationMs int, createdAt
```
- Indexes: `progress(userId)`, `attempts(userId, createdAt desc)`.
- No JSON columns for anything queried. No soft deletes. No audit tables.
- `client.ts`: one `postgres(process.env.DATABASE_URL, { max: 3, idle_timeout: 20, prepare: false, ssl: 'require' })`, cached on `globalThis` in dev.

### 5.3 API routes
All three: `export const runtime = 'nodejs'`, `export const dynamic = 'force-dynamic'` (they are the only dynamic routes in the app — every page must stay static or client-rendered).
- `POST /api/webhooks/clerk` — verify with `svix` using `CLERK_WEBHOOK_SECRET`; on `user.created|user.updated` upsert into `users`; on `user.deleted` delete `progress` + `attempts` rows then the user. Return 200 fast; log-and-ignore unknown event types.
- `POST /api/sync/push` — `auth()` must be present else 401. Body: `{ progress: ProgressDelta[], attempts?: AttemptRow[] }`, zod-validated, **max 50 progress + 20 attempts per call**. Upsert progress with `onConflictDoUpdate` (last-write-wins on `updatedAt`; `attemptsCount` takes `max()`), insert attempts. Respond `{ ok: true, serverTime }`.
- `GET /api/sync/pull` — returns `{ progress: [...], attempts: [...] /* last 50 */, serverTime }`.
- Both sync routes: `Cache-Control: no-store`. Wrap in try/catch → 503 `{ ok:false, reason:'db_unavailable' }` so the client can flip to `localOnly`.
- No other API routes. No server actions. No tRPC.

### 5.4 IndexedDB (Dexie) — local is the source of truth during a session
```
db.version(1).stores({
  progress: '[userId+questionId], userId, questionId, dirty, updatedAt',
  attempts: '++localId, [userId+questionId], userId, dirty, createdAt',
  content:  'slug, version',
  meta:     'key'
});
```
`progress.repo.ts` exposes only: `getProgress(userId, questionId)`, `listProgress(userId)`,
`upsertProgress(patch)` (always sets `dirty: true`, `updatedAt: now`), `markClean(keys[])`,
`pendingDeltas(userId)`. Every write goes through here — no component touches Dexie directly. These
functions must all work with `userId` = the string `'anon'` so the app is usable before sign-in (Phase 6
migrates `'anon'` rows on login; leave a `// TODO(phase-6): migrate anon rows` marker, do not implement).

## 6. Pages

### `/` landing (static, no client JS beyond nav/CTA)
Sections in order, copy in your own words — do **not** copy the reference site's copy:
1. **Hero**: eyebrow badge `Speaks out loud · Runs in your browser · Nothing leaves your device`;
   H1 with one italic serif accent line, e.g. *"Learn to code / by talking it through."*; 2-sentence
   subcopy explaining Mochi asks questions while you solve, in a real editor, with real tests; primary
   CTA `Start learning free` → `/sign-in`, secondary `See how it works` → `#how`; trust line
   `First three lessons free. No card. No downloads you didn't ask for.`
   Right side: a **static** mock of the workspace (a small code block with syntax-coloured spans, a
   speech bubble from Mochi, three verdict chips) — markup only, no editor lib, no images, must be
   `aria-hidden`.
2. `#how` — **How a lesson works**: 3 numbered cards (Speak first → Solve in the browser → Hear exactly
   what to fix). Each card gets a one-line detail about *why* (e.g. "the tutor won't hand you the answer,
   it asks the next question instead").
3. **Why it feels different**: 4 compact feature rows — Talks and listens · Hints in a ladder, never the
   answer · Your code never leaves the tab · Works offline once it's warm.
4. **Meet your tutors**: 3 persona cards (Mochi / Biscuit / Shadow) with `Mochi` SVG variants, a one-line
   teaching style each. Mark two as "unlocks later" (badge) to set expectations honestly.
5. **Privacy** section: plain-language paragraph — the model, the compiler and the microphone are all
   in the browser; the server stores your email and your progress, nothing else.
6. **FAQ**: 5 items, real answers, including "Do I need a good laptop?", "Does it work on phone?",
   "Is my code sent anywhere?", "What if my browser doesn't support it?", "How big is the download?".
   Answer honestly with placeholder numbers marked `TODO(phase-2): verify` where you don't know.
7. Footer: logo, `Privacy · Terms · Status`, `Built for learners, on your device.`

### `/learn` (auth-gated, client-rendered list)
Read questions from Dexie (populate from `/content/questions.json` static asset or the bundled import on
first load), merge with local `progress`, show cards: title, difficulty badge, topics, a `Not started /
Learning / Solved` chip, estimated minutes. Header shows an XP chip (`0` for now) and the Clerk
`UserButton`. Include a "cache status" footnote: `3 problems available offline`.
Empty state uses `Mochi` `peek` + "No problems yet" + link home.

### `/learn/[slug]` (auth-gated)
Two-column on `≥1024px`, stacked below. Left: title, difficulty, topics, statement markdown
(use `react-markdown` — it's small; do not pull in a full MDX pipeline), examples in monospace cards,
constraints list, a `Previous / Next problem` pair. Right: a **read-only** starter-code block with a
language tab strip (Python / C / C++ — tabs switch the shown snippet only, nothing runs), and a
disabled "Mochi is waking up" panel with the note `The tutor arrives in the next update` and a
`Copy code` button that works. Server-render the statement (SEO + instant paint); hydrate only the tabs.
If the slug is unknown → `notFound()`.

## 7. Offline + failure behaviour (this phase's personality)
- A global `OfflineBanner` when `navigator.onLine === false`: `You're offline — your work is saved on this device.`
- `LocalBadge` in the header: `Local-first` with a tooltip explaining what stays on device.
- If a sync route returns 503, set `localOnly` in the session store and show a quiet toast once, never a modal.
- `navigator.storage.persist()` is **not** called this phase (Phase 8) — leave a marker.

## 8. The 2 extra questions you must write
Write `reverse-string` (easy, strings) and `max-subarray` (medium, arrays/dp) as valid JSON matching the
schema: 6+ tests each with at least 2 visible, a 3-level hint ladder (`sketch` must be prose, never code),
canonical solutions in **all three** languages, and `tutorScript` in a warm spoken voice.
Quality bar: every `explain` on a hidden test is phrased as a question the tutor asks, not a statement of
fact. `max-subarray` must include a test with all-negative numbers.

## 9. Acceptance criteria — verify every one, report the result
Run and paste real output. A criterion you did not personally run is not met.
1. `pnpm install && pnpm typecheck && pnpm lint && pnpm test` — all clean, zero `any`, zero `@ts-ignore`.
2. `pnpm content:validate` — validates 3 questions, prints a summary table, exits non-zero on a broken file (prove it by temporarily corrupting one, then restore).
3. `pnpm build` — succeeds; build output shows `/` and `/learn/[slug]` as **static or SSG**, and exactly 3 routes as dynamic (`ƒ`) — the two sync routes and the webhook.
4. `pnpm start` then, in a **fresh browser profile**: `/` renders with JS disabled (text and layout intact), sign-in works via Google, `/learn` lists 3 problems with 3 "Not started" chips, opening `two-sum` shows statement + examples + tabs that switch starter code.
5. Kill the network, hit refresh on `/learn/two-sum` → page still renders from cache, banner appears, no console errors beyond the expected offline fetch.
6. `psql` / Drizzle Studio check: after signing in, `users` has exactly one row for you; `POST /api/sync/push` with one fake progress delta inserts it; `GET /api/sync/pull` returns it; pushing the same delta twice does not duplicate the row.
7. `curl -X POST /api/sync/push` without a Clerk cookie → 401. With a body of 999 progress rows → 400.
8. Landing page Lighthouse (mobile, `--headless`) performance ≥ 90 on the built app running locally. Report the four scores.
9. Keyboard-only pass on `/` and `/learn/two-sum`: every interactive element reachable, visible focus ring, no focus traps.
10. `rg -n "codemirror|monaco|pyodide|web-llm|clang|speechSynthesis|SpeechRecognition" src/` → **no matches**. Confirm the phase boundary.

## 10. Process rules
1. First write `PLAN.md`: numbered tasks with file paths, your dependency order, and the 3 risks you see. **Stop and show me `PLAN.md` before writing app code.**
2. One commit per task, conventional commits (`feat(landing): ...`). No "wip" or squashed mega-commits.
3. Never invent an env var — everything goes through `src/lib/env.ts` with zod validation and a friendly startup error.
4. Comments explain *why*, never *what*. No commented-out code. No dead files.
5. If a stack decision in the brief is impossible or clearly wrong (e.g. a lib doesn't support App Router), **stop and ask** rather than silently substituting.
6. Do not touch: `.github/`, any file outside the paths listed in §4, and `content/questions/two-sum.json` (it is a reference fixture).

## 11. Report back with
- `PLAN.md` (before coding), then at the end:
- A file-by-file diff summary (one line each, why it exists).
- Acceptance criteria table: criterion → **pass/fail** → the command or screenshot that proves it.
- Exact dependency list with sizes (`pnpm why` / bundle analysis for the landing route).
- Every deviation from this brief, and every TODO you left behind with its phase tag.
- What you would do first in Phase 2, in two sentences.
