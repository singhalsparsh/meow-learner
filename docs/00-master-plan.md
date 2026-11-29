# MEOW LEARNERS — Master Plan (local-first, voice-first coding tutor)

> Build order, tech decisions, phase gates. Read this first, then `01-phase-1-prompt.md`.
> Last updated: 2026-11-29

---

## 1. What we are actually building

Sakshaat = **interview simulation** (agent judges you). MEOW LEARNERS = **tutor** (agent teaches you
while you solve). Same skeleton (voice agent + shared editor + DSA problems), inverted goal.

One user session looks like this:

1. User opens a problem (e.g. `two-sum`, Python). Page loads instantly from cache.
2. A tutor persona fades in, **speaks**: reads the statement, the constraints, one example.
3. It asks a question ("before we code — what's the slowest way to solve this?"), opens the mic.
4. User talks. Agent transcribes, replies, and *never dumps the answer*.
5. User edits code in the in-browser IDE, hits Run → tests execute **on device** (Pyodide / Clang-WASM).
6. Agent reacts to the actual verdict: "2 of 6 passed, and the failing one is the empty array. Why do you
   think your loop never runs?"
7. On solve: wrap-up, complexity, one thing to fix, XP saved locally + synced.

**Hard constraint:** the model, the compiler, the speech, the storage — all on the user's device.
Vercel/Aiven only store identity + progress + question content. No per-token server cost, ever.

### The one insight that makes a 1.7B model usable as a tutor

A 1.5B model cannot reliably invent correct hints for a DSA problem, and it cannot hold 6k tokens of
context in a browser tab. So do **not** ask it to be smart. Split the job:

| Layer | Who does it | Why |
|---|---|---|
| Decide *what kind* of turn this is | **deterministic router** (TS, regex + tiny intent classifier) | cheap, instant, debuggable |
| Decide *what fact* to teach next | **your content** (`hints[]`, `tutorScript[]`, canonical solution in the question JSON) | guaranteed correct |
| Turn that fact into spoken words, react to user's words | **the SLM (~1.7B, fine-tuned)** | that's all it must be good at |
| Execute + judge code | **Pyodide / Clang-WASM** | never trust the model with correctness |

Model context per turn stays ~600–900 tokens: persona, problem digest (title + 3-line gist), the
current hint card, last 2 exchanges, code excerpt (first 40 lines or around cursor), latest verdict.
That is what makes it fast, cheap, and non-hallucinating. Fine-tuning then only teaches *voice and
pedagogy* ("ask, don't tell"), not facts.

---

## 2. Stack decisions (locked unless a phase gate says otherwise)

| Concern | Choice | Why this one |
|---|---|---|
| Framework | **Next.js (App Router) + TypeScript strict**, deployed on Vercel | 95% static; barely any server work |
| UI | Tailwind + shadcn/ui, dark "arcade study" theme, cat mascot **Mochi** | matches the warm-glow look of the reference without copying it |
| Auth | **Clerk** (Google + email) | you asked; handles sessions for free tier |
| DB | **Aiven Postgres** + Drizzle ORM + `postgres.js` | 3 tables. Pooled, single connection, only touched on explicit sync |
| Local store | **IndexedDB via Dexie** = source of truth during a session; Cache API for model/compiler blobs | offline-first, zero read cost |
| Editor | **CodeMirror 6** (`@codemirror/lang-python`, `lang-cpp`) | ~150–250 KB vs Monaco's 4–5 MB. We're shipping 25 MB of compiler already |
| Python runtime | **Pyodide** in a Web Worker (`pyodide` npm, load from CDN + cache) | real CPython, real stdlib, mature |
| C / C++ runtime | **Clang 21 + LLD compiled to WASM** — `@yowasp/clang` / `clang-wasm` inside a worker + a tiny WASI host (stdin/stdout/exit) | genuinely local; clang+lld+sysroot ≈ 25–30 MB, cached forever after first run |
| LLM runtime | **WebLLM (MLC)** + WebGPU, model in a Web Worker, OpenAI-shaped API | best tok/s in browser (~25–40 tok/s for 1.7B q4), weights cached |
| Fallback LLM | `wllama` (llama.cpp WASM, GGUF) for no-WebGPU devices, **lower tier only** | "it still works, slowly" beats a dead page |
| Model tiers | **Lite:** Qwen3-0.6B · **Standard:** Qwen3-1.7B-Instruct (fine-tuned) · **Max:** Llama-3.2-3B (desktop only) | chosen at runtime from `navigator.gpu` + a 20-token benchmark |
| STT | **Silero VAD (WASM, ~2 MB)** → **Web Speech API** for MVP; **Whisper-base q8 (~77 MB, transformers.js)** as "private mode" | Web Speech is 0 download / ~300 ms but ships audio to Google in Chrome — must be disclosed and switchable |
| TTS | **`speechSynthesis`** (0 download, ~50 ms) → **Kokoro-82M q8 (~92 MB, kokoro-js/WebGPU)** for the nice voice | keeps first-run download small; voice quality upgrade later |
| Fine-tuning | **Unsloth QLoRA on Colab T4** → merge → `mlc_llm convert_weight q4f16_1` → `gen_config` → `compile --device webgpu` → HF Hub | proven path; compile runs on plain CPU, free |
| Tests/CI | Vitest for pure logic, Playwright for the 3 critical flows, GitHub Actions | phase gates depend on it |

### Decisions you should sanity-check before Phase 2
1. **CodeMirror over Monaco.** Monaco gives better autocomplete; CodeMirror keeps the bundle sane. Locking this in Phase 2.
2. **Repo-JSON questions, not DB questions.** Aiven serves *only user data*. Questions live in
   `content/questions/*.json` with a `version` hash → Vercel serves them as static assets → **zero DB reads**
   for browsing. If you later want admin editing, add a `question_overrides` table; don't move the corpus.
3. **Desktop Chromium first.** Voice + WebGPU + 1 GB model is a laptop experience. Mobile/Safari get
   a "read-only problem + editor + run tests" degraded mode. Do not fight this in v1.
4. **First-run download is the product's biggest risk.** Mitigation: staged, resumable, visible —
   shell (<300 KB) → editor (~250 KB) → compiler (on first Run, 25 MB) → model (background, after the
   user has read one problem, with an honest progress bar + "keep playing while Mochi wakes up").

---

## 3. Repo shape (target)

```
meow-learners/
├─ src/
│  ├─ app/
│  │  ├─ (marketing)/page.tsx          # landing
│  │  ├─ (app)/learn/page.tsx          # problem list
│  │  ├─ (app)/learn/[slug]/page.tsx   # the tutor + IDE workspace
│  │  └─ api/{sync/pull,sync/push,webhooks/clerk}/route.ts
│  ├─ components/{ui,editor,console,tutor,landing}/
│  ├─ lib/
│  │  ├─ db/            # dexie.ts, progress.ts, cache.ts
│  │  ├─ content/       # question loader + zod validation
│  │  ├─ runtime/       # pyodide.worker.ts, clang.worker.ts, judge.ts, comparator.ts
│  │  ├─ llm/           # engine.ts, deviceTier.ts, prompts.ts, router.ts, tools.ts
│  │  ├─ voice/         # tts.ts, stt.ts, vad.ts, turnController.ts
│  │  └─ sync/          # outbox, debounce, merge
│  └─ stores/           # zustand slices
├─ content/questions/*.json + schema.ts
├─ training/            # colab notebook, dataset builder, mlc build script
└─ tests/{unit,e2e}
```

---

## 4. Phases

Rules for every phase: **one chat/PR per phase**, agent writes `PLAN.md` task list first, commits per
task, `pnpm typecheck && pnpm test` must pass, then a human review against the "Done when" list.
**A phase is not done until its gate passes on a real device** — not just in the sandbox.

### Phase 0 — Risk spike (½ day, throwaway)
**Goal:** kill the three unknowns before writing app code.
Four standalone HTML files in `/spike`, no framework, no styling:

1. `pyodide.html` — run a two-sum solution against 6 stdin/stdout tests, print verdict + ms.
2. `clang.html` — compile a C++ file with `@yowasp/clang`/`clang-wasm`, execute, capture stdout/stderr.
3. `llm.html` — WebLLM loads `Qwen2.5-1.5B-Instruct-q4f16_1-MLC`, streams a reply, prints TTFT + tok/s.
4. `voice.html` — VAD → Web Speech transcript → `speechSynthesis` reply, all hands-free.

**Done when:** you have a table of real numbers on your own laptop — compile ms, run ms,
model download MB, TTFT, tok/s, warm vs cold — and a decision: **is the 0.6B or the 1.7B the default?**
If clang-wasm is unusable on mid-range hardware, we switch C/C++ to "trace/step simulator mode" here,
not in Phase 4. This phase produces no repo code.

### Phase 1 — Shell, auth, contracts, local cache  ← **prompt ready**
**Goal:** a real deployed app with an empty-but-correct skeleton. No editor, no LLM, no voice.
Ships: landing page, Clerk auth + gated `/learn`, Postgres schema + 2 sync routes, Dexie layer,
question JSON schema + 3 seeded questions rendered as read-only statements, offline-proof shell.
**Done when:** you sign in on a fresh browser, `/learn` lists 3 problems from cache, refresh works with
DevTools set to Offline, DB has your user row via webhook, `pnpm build` has zero `dynamic` surprises,
and Lighthouse perf ≥ 90 on the landing page.

### Phase 2 — In-browser IDE + judge
CodeMirror workspace, per-language starter code, language switcher (Py / C / C++), Run button,
stdin panel, output/stderr pane, verdict chips (AC / WA / TLE / RTE / CE) with first-diff highlighting,
worker pool, hard 5 s timeout + `terminate()` for infinite loops, per-question harness generation,
`localStorage`/IndexedDB code autosave, cache-warm UX for the 25 MB compiler.
**Done when:** two-sum passes in all 3 languages, an infinite loop is killed in <6 s without freezing
the tab, a CE shows real clang diagnostics, and a hidden test failure never leaks its input in the UI.

### Phase 3 — Text tutor (LLM nucleus, no voice)
WebLLM worker + engine wrapper, device tiering + model download manager (pause/resume/evict),
`prompts.ts` (persona + strict spoken-style rules), `router.ts` (intent → tool), `tools.ts`
(`get_hint(level)`, `run_tests`, `explain_error`, `reveal_solution` w/ confirmation, `end_lesson`),
context assembler (the 600–900 token budget), streaming chat panel, "Mochi is thinking" states,
local debug console showing every prompt the model sees.
**Done when:** a full lesson can be completed with keyboard only; the model calls exactly the tool the
router intends ≥90% of the time on 30 scripted turns; every reply is ≤2 sentences; zero answers leak
before level-3 hint or explicit request; TTFT < 1.5 s on the target laptop.

### Phase 4 — Voice layer
`tts.ts` (sentence-chunked `speechSynthesis`, queue, cancel-on-barge-in), `stt.ts` (VAD-gated Web
Speech, interim results), `vad.ts` (Silero), `turnController.ts` (a real state machine:
`idle → speaking → listening → thinking → speaking`, mic never open while TTS plays, "Mochi is
listening" visualiser, push-to-talk fallback for noisy rooms), mute/stop, permission-denied handling,
"private mode" toggle that swaps in Whisper-base.
**Done when:** you can finish a problem hands-free with the keyboard untouched; barge-in cuts the tutor
within 300 ms; the mic indicator is never on when the tutor isn't listening; a denied mic permission
degrades to text with a clear explanation.

### Phase 5 — Content: the curriculum
20 questions (8 easy / 8 medium / 4 hard) across the 3 languages, each with 6–12 tests
(2–3 visible), a 3-level hint ladder, canonical solution in all 3 languages, teaching notes, common
mistakes, and a `tutorScript`. Plus a `scripts/validate-content.ts` that fails CI on a question whose
canonical solution doesn't pass its own tests (this is the content QA gate).
**Done when:** CI validates all 20 in all 3 languages, and 3 humans each finish one question per
language without the tutor saying anything wrong.

### Phase 6 — Sync, DB load discipline, quotas
Drizzle schema final (`users`, `progress`, `attempts`), Clerk webhook → user upsert, `sync/push`
(batched deltas, max once per 30 s + on `visibilitychange` + on lesson end), `sync/pull` on login,
last-write-wins on `progress` with `attempts_count` as a max(), outbox queue in Dexie so offline actions
replay, anonymous→signed-in migration of local XP, and a kill switch that disables sync entirely
(local-only mode) if the DB is down.
**Done when:** a 40-minute lesson produces ≤3 DB writes; killing the network mid-lesson loses nothing;
Aiven's connection count stays ≤5 idle; two tabs don't clobber each other.

### Phase 7 — Fine-tuning pipeline (the "improve it myself" phase)
`training/build_dataset.py` (from `content/questions` + authored transcripts + synthetic turns),
`training/colab_finetune.ipynb` (Unsloth LoRA r=16/α=32, 2–3 epochs, merge, push to HF),
`training/build_mlc.sh` (normalize config → convert_weight q4f16_1 → gen_config → compile webgpu),
`training/eval.py` (offline: tool-choice accuracy, answer-leak rate, sentence length, latency;
must beat the base model on all four), and a webllm `appConfig` pointing at your HF model id.
**Done when:** fine-tuned 1.7B beats stock 1.7B on your eval set, the artifacts load in the app by URL,
and rollback to the stock model is a one-line change.

Dataset shape (one row per tutor turn — this is the whole fine-tune):
```json
{"messages":[
 {"role":"system","content":"You are Mochi, a warm cat tutor. Spoken style: max 2 sentences, no markdown, no code dumps, ask before telling."},
 {"role":"user","content":"SITUATION: q=two-sum, lang=py, verdict=WA(2/6), failing=empty array, hint_level=0, last_user=[] , code=<head 12 lines>"},
 {"role":"assistant","content":"Two of six passed, and the one that broke is an empty array. What does your loop do when there's nothing to loop over?"}]}
```

### Phase 8 — Polish, offline, performance
Service worker (Workbox) precaching shell + content, `navigator.storage.persist()`, eviction recovery,
skeletons, reduced-motion, keyboard shortcuts, mobile degraded mode + explicit "best on desktop
Chrome" notice, error boundaries around every worker, bundle budget CI check (<300 KB initial JS),
and a local-only telemetry ring buffer you can export as JSON for debugging.

### Phase 9 — Beta hardening
Device matrix run (M1 / mid Windows laptop / 8 GB RAM / no-WebGPU / Safari), graceful
"your device can't run Mochi locally — text-only mode" path, Vercel + Aiven cost alarms, rate limits,
a `/status` page showing model + compiler + db health, and a feedback capture that stores the exact
prompt/verdict bundle for your next fine-tune round.

---

## 5. Latency budget for the voice loop (design against this)

| Step | Budget | Plan |
|---|---|---|
| user stops talking → transcript | 400–800 ms | VAD end-of-speech 300 ms + Web Speech final result |
| transcript → first token | 200–600 ms | tiny context, keep engine warm, no re-prompt of history |
| first token → first audio | 100–250 ms | split reply on sentence 1, fire TTS immediately, stream the rest |
| **total to Mochi speaking** | **< 1.5 s** | if a turn exceeds it, the router answers from a canned card instead |

Always stream. Never wait for a complete reply. Always allow "stop" (barge-in) — a tutor you can't
interrupt is worse than no tutor.

## 6. Risk register

| Risk | Impact | Mitigation |
|---|---|---|
| 1 GB model download on first visit | users bounce | staged download, lite tier, "text-only until ready", honest progress, persist storage |
| WebGPU missing (Safari/Firefox/old GPUs) | dead feature | wllama tier + hosted-API opt-in (explicit, off by default) |
| Clang-WASM slow on mid hardware | unusable C/C++ | measured in Phase 0; fall back to Python-only launch |
| Small model hallucinating hints | teaches wrong things | hint ladder comes from content, router enforces order (Phase 3 gate) |
| Web Speech sends audio to Google | privacy promise broken | disclosed toggle, Whisper-local "private mode" (Phase 4) |
| Tab OOM on 8 GB machines | crash | one worker pool, model unload on idle 10 min, no second model tier loaded |
| Aiven free-tier connection limits | sync fails | 3 endpoints, batching, kill switch, local-only mode |
| Fine-tune regresses tool calls | worse than stock | eval gate in Phase 7, one-line rollback |

## 7. What each phase's prompt must contain (your reusable template)

1. **Context block** — paste `00-master-plan.md` §1–2 + the current repo tree.
2. **Scope** — exactly which files to create/modify; "do not touch" list.
3. **Contracts** — types/schemas the phase must conform to (copy them in, don't describe them).
4. **Acceptance criteria** — runnable checks, not vibes.
5. **Out of scope** — the next two phases, named, so the agent doesn't build ahead.
6. **Process** — `PLAN.md` first, commit per task, `typecheck`+`test` before done, report a diff summary + known gaps.
