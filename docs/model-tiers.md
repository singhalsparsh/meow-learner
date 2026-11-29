# Model tiers (Phase 3 §1) — measured on device

Status: scaffolding — tiers are declared below; download bytes, TTFT and tok/s
are measured on this machine during Phase 3 engine bring-up and pasted here.
The asset registry entries use the same shape (see `src/lib/assets/registry.ts`).

| Tier | Model | Why | Measured download | TTFT | tok/s |
|---|---|---|---|---|---|
| potato | SmolLM2-360M-Instruct q4f16_1 (or Qwen2.5-0.5B q4f16_1) | lowest-end WebGPU / weak iGPU | _pending_ | _pending_ | _pending_ |
| lite (default) | Qwen2.5-0.5B-Instruct q4f16_1 | ~0.3–0.45 GB, fits, fast TTFT | _pending_ | _pending_ | _pending_ |
| standard (opt-in) | Qwen2.5-1.5B-Instruct q4f16_1 | better phrasing on strong devices; user must opt in and see size | _pending_ | _pending_ | _pending_ |

## Policy

- Download only on explicit user action ("Wake Mochi · N MB · once"), never on page load.
- Host: Hugging Face only, MLC prebuilt artifacts (`<org>/<repo>/resolve/<commit-sha>/`), e.g. `mlc-ai/Qwen2.5-0.5B-Instruct-q4f16_1-MLC`.
- The exact commit SHA is pinned in the registry during measurement — never `main`, never `latest`.
- Output budget beyond quantization: max_tokens ≤ 120, temperature 0.3, top_p 0.9, stop on `\n\n` and `Assistant:`. Hard-capped in code.

## Asset inventory (Phase 3 Task 0)

| id | version | host (upstream) | bytes | sha256 | cache key |
|---|---|---|---|---|---|
| clang | 0.3.0 | cdn.jsdelivr.net/npm/@live-codes/clang-wasm@0.3.0 | 15,721,977 | _pin during measurement_ | ml.asset.clang.v0.3.0.wasm |
| clang-lld | 0.3.0 | same | 7,837,837 | _pin_ | ml.asset.clang.v0.3.0.lld |
| clang-memfs | 0.3.0 | same | 38,702 | _pin_ | ml.asset.clang.v0.3.0.memfs |
| wasm-sysroot | 0.3.0 | same | 5,401,380 | _pin_ | ml.asset.clang.v0.3.0.sysroot |
| clang-manifest | 0.3.0 | same | 676 | _pin_ | ml.asset.clang.v0.3.0.manifest |
| model.mochi-lite | qwen2.5-0.5b-instruct-q4f16_1-mlc | huggingface.co (commit SHA pinned) | _pending_ | _pending_ | ml.asset.model.mochi-lite |

Our origin serves none of the above (Task 0 de-Vercel: `public/` contains only svg, `sw.js`, and the two worker JS files).
