# 02 — Runbook: from downloaded files to Phase 1 running

Windows-flavoured (PowerShell). Mac/Linux equivalents in the comments.

---

## Step 1 — Folder hygiene (2 min)

Open PowerShell in the folder that holds the 4 downloaded files.

```powershell
# Mac/Linux: use mkdir -p and mv instead
New-Item -ItemType Directory -Force docs, content, content\questions | Out-Null
Move-Item 00-master-plan.md, 01-phase-1-prompt.md, README.md docs\
Move-Item question.schema.json content\
Move-Item two-sum.json content\questions\
Get-ChildItem -Recurse -File | Select-Object FullName
```

You want exactly:

```
meow-learners/
├─ docs/00-master-plan.md
├─ docs/01-phase-1-prompt.md
├─ docs/README.md
├─ content/question.schema.json
└─ content/questions/two-sum.json
```

Why: `create-next-app` refuses/asks when the root already has files, and the brief references
`content/questions/*.json`. Keep docs out of `public/` so they never ship.

## Step 2 — git, before any code exists (2 min)

```powershell
git init
@"
node_modules/
.next/
.env*.local
.vercel/
spike/
.DS_Store
*.log
"@ | Out-File -Encoding ascii .gitignore

git add . ; git commit -m "docs: plan, phase 1 brief, question content contract"
```

Why: one commit per phase lets you `git diff` what the agent did and revert a phase that went sideways.

## Step 3 — Toolchain check (2 min)

```powershell
node -v      # need 20.x or newer
pnpm -v      # if missing: corepack enable  (or: npm i -g pnpm)
git --version
```

Don't run `create-next-app` yourself — the agent does it in Phase 1 (Task 1).

## Step 4 — Accounts + secrets (20 min, do this now)

The agent will stall on Task 2 without these. Create all of it before you start the chat.

**Clerk** — dashboard.clerk.com
1. Create application, name it Meow Learners.
2. User & authentication → enable **Google** (Clerk ships dev OAuth, no Google Cloud project needed)
   and **Email verification code**.
3. Configure → Paths: Sign-in `/sign-in`, Sign-up `/sign-up`, after sign-in `/learn`.
4. API keys → copy the publishable key and the secret key from Clerk's dashboard.
5. Webhooks → create endpoint (you'll fill the URL later, see Step 6) subscribing to
   `user.created`, `user.updated`, `user.deleted` → copy the webhook signing secret.

**Aiven** — console.aiven.io
1. Create service → **PostgreSQL** → free plan → pick the region closest to your users (or Vercel's
   region, keep them together).
2. Wait for *Running* (~5 min).
3. Overview → **Service URI** → copy it. It looks like
   `postgres://avnadmin:PASSWORD@pg-xxxx-xxxx.a.aivencloud.com:2xxxx/defaultdb?sslmode=require`
4. That whole string is your `DATABASE_URL`. Don't strip `sslmode=require`.

**Vercel** — don't deploy yet. Phase 1 gate runs locally; deploy at the end of the phase (Step 8).

## Step 5 — `.env.local` (2 min)

```powershell
@"
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=<from Clerk dashboard>
# Secret key → paste the value from Clerk's dashboard here.
# Webhook signing secret → paste the value from Clerk's webhook page here.
DATABASE_URL=postgres://avnadmin:...@...:2xxxx/defaultdb?sslmode=require
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up
NEXT_PUBLIC_CLERK_SIGN_IN_FORCE_REDIRECT_URL=/learn
NEXT_PUBLIC_CLERK_SIGN_UP_FORCE_REDIRECT_URL=/learn
"@ | Out-File -Encoding ascii .env.local
```

Never commit this file (already gitignored). Note: the agent may reorganise env var names — if it does,
make it update `.env.example` and tell you the diff.

## Step 6 — Start the Phase 1 chat

Open a fresh agent chat **at the project root** (Claude Code / Cursor / Codex — one phase = one chat).

First message:

> Read `docs/00-master-plan.md` (sections 1–2) and `docs/01-phase-1-prompt.md`. That second file is
> your full brief for this phase — follow it exactly.
>
> Path amendments, because the files were reorganised: docs live in `docs/`, the content contract is
> `content/question.schema.json`, and the reference question is `content/questions/two-sum.json`.
>
> Two engineering amendments to the brief:
> 1. **Do not block Phase 1 on Clerk webhooks.** Webhooks can't reach `localhost` without a tunnel.
>    Implement the webhook route as specified, but also add a lazy `ensureUser()` upsert called at the
>    top of `/api/sync/push`, so the app works locally with zero tunnelling. Document the trade-off in
>    `PLAN.md`.
> 2. `.env.local` already exists with real Clerk + Aiven values. Read it, validate it through
>    `src/lib/env.ts`, and never echo secret values into the repo, logs, or your report.
>
> Write `PLAN.md` first and stop. Don't write app code until I've read it.

Then iterate. Two rules while it works:
- Review each `PLAN.md` task as it commits. Small commits = you can revert rope-y decisions.
- If it says "I added a small dependency for X", ask what X costs in the landing bundle. It will
  quietly pull in 300 KB.

## Step 7 — Verify yourself (15 min) — don't take its word

```powershell
pnpm install; pnpm typecheck; pnpm lint; pnpm test; pnpm content:validate; pnpm build ; pnpm start
```

Then, by hand, in a **fresh browser profile** (important — Clerk caches):
1. `/` loads, sign in with Google, lands on `/learn`, 3 problems listed.
2. Open `two-sum`: statement, example, language tabs switch starter code, Copy code works.
3. DevTools → Network → **Offline** → refresh `/learn/two-sum` → still renders + offline banner.
4. DevTools → Application → IndexedDB → `progress` table exists, `content` has 3 rows.
5. `pnpm db:studio` (or `psql "$DATABASE_URL" -c "select id,email from users"`) → your row exists.
6. `rg -n "codemirror|monaco|pyodide|web-llm|clang|speechSynthesis" src/` → **no matches**.
7. Lighthouse mobile on `/` → perf ≥ 90.

If 6 fails, the agent built ahead and Phase 2 will be built on sand — make it remove that code.

## Step 8 — Only then: deploy + wire the webhook

1. `git push` to GitHub → import to Vercel → paste the same env vars into Vercel project settings.
2. Take the production URL, put it in Clerk → Webhooks → endpoint `https://<your-app>/api/webhooks/clerk`.
3. For local webhook testing later: `cloudflared tunnel --url http://localhost:3000` (free, no account).

---

## Notes / gotchas

- **Aiven free plan idles and has connection caps.** Keep `max: 3` on the postgres.js client, and never
  open a connection in a page render — only in the 3 route handlers.
- **Windows + file watching**: if `pnpm dev` gets sluggish, it's usually Defender scanning `.next/`.
  Add an exclusion rather than fixing it in code.
- **Don't let the agent "fix" the typecheck by widening types.** `strict: true` with zero `any` is an
  acceptance criterion; skipping it now means untangling type soup in Phase 4 when workers land.
- **Phase 0 spike still pending.** It's 45 minutes and it measures your real compile time and tok/s on
  your own laptop. Run it in a *separate* chat (`spike/` folder, gitignored) either before Phase 1 or in
  parallel. It's the only thing that can change the architecture before you've paid for it.
