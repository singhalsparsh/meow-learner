# Runtime numbers (Phase 2 probe — B0)

Measured 2026-11-29 on this machine (Windows, Node v26.13.0, same WASM cores a browser worker would load). All sizes are bytes on disk / compressed assets as shipped. `i` = Indian digit grouping (e.g. `95,97,892` = 9,597,892).

## Toolchain sizes

| Asset | Uncompressed | Compressed (as shipped) |
|---|---|---|
| pyodide.asm.wasm | 9.15 MB | (~3.5 MB gz, CDN) |
| pyodide python_stdlib.zip | 2.43 MB | — |
| pyodide.asm.mjs | 1.19 MB | — |
| **Pyodide total (core)** | **12.8 MB** | ~5–6 MB transfer |
| @live-codes/clang-wasm clang.wasm.gz | (1.50 MB gz) | 1.50 MB |
| @live-codes/clang-wasm lld.wasm.gz | (0.75 MB gz) | 0.75 MB |
| @live-codes/clang-wasm sysroot.tar.gz | (5.15 MB gz) | 5.15 MB |
| @live-codes/clang-wasm memfs.wasm.gz | (0.04 MB gz) | 0.04 MB |
| **@live-codes total (compressed)** | ~84 MB unpacked | **7.43 MB** |
| @yowasp/clang llvm.core.wasm | 71.02 MB | — |
| @yowasp/clang llvm-resources.tar | 28.26 MB | — |
| **@yowasp total (unpacked)** | **99.28 MB** | >50 MB transfer |

## Timings (Node WASI host; browser worker adds ~50–200 ms messaging overhead)

| Metric | Pyodide | @live-codes/clang-wasm |
|---|---|---|
| Runtime init (load/instantiate) | 2.4 s | 2.35 s (`createCompiler`) |
| First run (cold) | 4.3 ms | 5.01 s (includes compile) |
| Warm run — 6 two-sum tests | 13 ms | 3–6 ms per test |
| All 6 tests match expected | ✅ | ✅ |

## Decisions

1. **C/C++ toolchain: `@live-codes/clang-wasm`** (0.3.0). Reason: 7.43 MB compressed vs 99+ MB for `@yowasp/clang`; unified `createCompiler('c'|'cpp') → run(code, input)` API that already returns stdout/stderr/exitCode and diagnostics — no manual WASI bridge. `@yowasp/clang` is 13× heavier and requires building our own compile→instantiate bridge.
2. **Python runtime: `pyodide`** (314.0.8). 12.8 MB core, warm runs ~2 ms/test.
3. **Workers: one runtime per worker** — one Python worker, one Clang worker serving both C and C++ (`createCompiler('c')` vs `createCompiler('cpp')`). Keeps each worker single-purpose, allows independent lifecycle, and avoids loading two 10 MB+ runtimes into a shared worker. Reused across runs; only re-created after a terminate.
4. **Hard kill: `Worker.terminate()`** (main-thread timer fires because the hot loop runs in the worker, so the tab never freezes). No SharedArrayBuffer/COOP/COEP — we do **not** enable cross-origin isolation, so Clerk keeps working unchanged on `/learn` and `/sign-in`. Cost of a TLE: one worker re-init (~2.4 s) on the next run. Pyodide's interrupt buffer is documented but unused (requires SAB).
5. **No WebGPU dependency** — judge is pure WASM + Cache API; degrades to the same path everywhere.

## Probe artifacts

- `spike/probe/probe.mjs` — the probe runner (gitignored).
- `spike/probe/stdin-test*.mjs`, `repro*.mjs` — debugging helpers (gitignored).
