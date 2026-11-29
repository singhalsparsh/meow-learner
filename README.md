# Meow Learners

A local-first, AI-tutored coding practice app. Students solve problems (C / C++) in an in-browser editor with a real judge (compiles and runs in the browser via WASM), guided by **Mochi** — a voice-capable AI tutor that explains problems, checks approaches, and coaches live while you code.

## Highlights

- **No backend for execution** — the judge runs in the browser: clang via WASM for C/C++.
- **On-device LLM** — Mochi runs a quantized model (default: `Qwen3.5-2B-q4f16_1-MLC`) loaded from Hugging Face through WebLLM; no API keys.
- **Voice teacher experience (optional)** — full-screen onboarding: voice setup → language/mode selection → spoken lesson → approach check → live voice/voice-dock coaching with commands (hint, run, submit, why, code, fix).
- **Admin question manager** — `/admin` lets you add/edit questions, preview them, and import/export JSON.
- **Clerk auth + Postgres progress** — optional sync; works fully offline otherwise.

## Stack

- Next.js 16 (App Router, Turbopack), React 19, TypeScript
- Clerk (auth), Aiven Postgres via `postgres.js` + Drizzle
- WebLLM (`@mlc-ai/web-llm`) for local model inference
- WASM clang toolchain loaded from jsDelivr (pinned); model weights from Hugging Face
- Vitest + Playwright for tests

## Getting started

```bash
pnpm install
cp .env.example .env.local   # fill in Clerk + DATABASE_URL
pnpm dev
```

Open http://localhost:3000.

### Required environment variables (`.env.local`)

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk publishable key |
| `CLERK_SECRET_KEY` | Clerk secret key |
| `CLERK_WEBHOOK_SECRET` | Clerk webhook secret (sync) |
| `DATABASE_URL` | Postgres connection string (Aiven/etc.) |
| `ADMIN_PASSWORD` | Password for the `/admin` question manager (fallback: `Guessit@12`) |

Never commit real values — `.env*` is gitignored; `.env.example` documents the shape.

## Scripts

```bash
pnpm dev            # dev server
pnpm build          # production build
pnpm start          # production server
pnpm test           # unit tests
pnpm e2e           # end-to-end tests
pnpm content:validate # validates question content
pnpm check:boundary  # enforces no forbidden libs in src/
```

## Deploying to Vercel

1. Push this repository to GitHub.
2. Import it in Vercel (Framework: Next.js). The build command is the default `next build`.
3. Add the environment variables above (Clerk keys, `DATABASE_URL`, `ADMIN_PASSWORD`) in the Vercel project settings.
4. Deploy. The app is fully SSG/ISR-friendly; no separate server needed.

> Note: model weights and the judge toolchain download at runtime from upstream (Hugging Face / MLC binary hosts) — nothing heavy is committed to this repo.

## Repository hygiene

- `/docs/` and working reports are intentionally not tracked; this README is the source of truth.
- Secrets never appear in the repo. If a value is ever committed, rotate it immediately.
