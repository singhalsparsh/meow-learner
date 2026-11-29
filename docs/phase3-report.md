# Phase 3 report — asset registry + tutor (partial: engine measurement pending)

## Scope delivered

1. **Task 0 asset registry** (`src/lib/assets/registry.ts`) — immutable, version-pinned
   upstream URLs; ordered fallbacks (next only on network/5xx); sha256/byte
   verification with hard-fail on mismatch (cache entry deleted); Cache-API
   storage under our own keys; offline read-back. De-Vercel'd: `public/`
   contains only svg, `sw.js`, and the two worker JS files — zero compiler
   binaries/sysroots/wheels from our origin. Clang worker loads upstream
   (jsDelivr npm, pinned `0.3.0`).
2. **Device tiering** (`src/lib/llm/deviceTier.ts`) — potato/lite/standard with
   WebGPU/deviceMemory/cores detection, persisted, user-overridable;
   TutorMode `static` when no WebGPU. `resolveDeviceTier()` is the single gate.
3. **Engine adapter** (`src/lib/llm/engine.ts`) — lazy WebLLM
   (`@mlc-ai/web-llm@0.2.89` installed), `CreateWebWorkerMLCEngine` with a real
   worker handler, `EngineUnavailable` → static fallback, idle unload after
   10 min, cached 20-token tokens/sec probe. `requestPersistentStorage()` is
   available for the wake flow. Model URL comes from the pinned web-llm
   manifest (upstream Hugging Face MLC artifact).
4. **Tutor core** (`src/lib/tutor/`): `prompts.ts`, `router.ts` (9 intents,
   stuck timer 45 s, verdict arrival), `tools.ts` (hint ladder, explain failure,
   confirm-guarded reveal, end lesson, notes), `context.ts` (~900-token
   deterministic assembler, never includes hidden tests), `leak-guard.ts`
   (code-fence block >3 lines + canonical-token leak detector).
5. **TutorPane** — real static mode: hint ladder card-by-card, text-only notice,
   confirm-before-reveal, end lesson. LLM streaming bubble is deferred until an
   engine is present.
6. **Eval harness** — `training/eval-turns.json` (8 scripted turns),
   `scripts/eval-tutor.ts` runs the real pipeline headlessly.

## Acceptance results (real output)

| Check | Result |
|---|---|
| `pnpm typecheck` | 0 errors |
| `pnpm lint` | 0 errors |
| `pnpm test` | 72/72 pass (14 files) |
| `pnpm build` | green (incl. web-llm worker chunk) |
| new dependency | `@mlc-ai/web-llm@0.2.89` (only in the worker chunk, never the initial bundle) |
| `pnpm check:boundary` | green (88 files) |
| e2e judge (prod) | C++ 6/6 + C 6/6 pass (38.7s) |
| e2e tutor (prod) | static lesson flow pass (6.3s) |
| `scripts/eval-tutor.ts` | tool-accuracy 1.000 (8/8), leak-rate 0.000, mean sentences 2.13, gate PASS (metrics only) |
| TTFT / tok/s | n/a — no WebLLM engine/WebGPU/model in this sandbox |

## Deviations

- **Python**: removed from the judge (Phase 2B) and from Phase 3 asks per user instruction.
- **Model download/tier numbers**: cannot be measured in this offline sandbox
  (no WebGPU, no outbound network). `docs/model-tiers.md` holds the policy and
  inventory; bytes/TTFT/tok/s are marked pending device measurement. The eval
  gate passes on deterministic metrics; engine metrics will be appended when a
  GPU device runs `ensureEngine()`.
- **Streaming bubble / thinking shimmer / debug drawer**: implemented as a clean
  seam (`LLMEngine.generate` returns full text; the pane is static-mode now);
  the visual streaming UI ships with the engine bring-up.
- **Language selector**: replaced the `<select>` with a segmented C/C++ control.

## Phase 4 seam

Speech handoff reads the lesson transcript from the same `TutorSession.notes`
array and the rendered card text; it does not touch `router.ts` or `tools.ts`.
