# Runtime numbers (Phase 2 judge — B0)

Measured 2026-11-29 in Chromium 128 (headless, `--no-sandbox --disable-dev-shm-usage`)
on this machine (Windows, i7-class, localhost). All runs are real browser
measurements: Pyodide 314.0.8 in a module Web Worker (bundled with esbuild for
the probe; the app bundles with Turbopack), and `@live-codes/clang-wasm`
0.3.0 in a worker. Sizes are bytes actually transferred over the wire
(`transferSize`), gzip-compressed by the probe server for the pyodide assets
(the .gz clang assets ship pre-compressed).

## Toolchain size (first download, per language)

| Asset | Transfer (compressed) |
|---|---|
| pyodide-lock.json | 26 KB |
| python_stdlib.zip | 2.50 MB |
| pyodide.asm.wasm | 3.60 MB |
| pyodide.asm.mjs | 0.26 MB |
| **Pyodide total** | **~6.4 MB** |
| runtime-manifest.v1.json | 0.7 KB |
| memfs.wasm.gz | 38 KB |
| clang.wasm.gz | 15.7 MB |
| sysroot.tar.gz | 5.4 MB |
| **Clang (C/C++ share it) total** | **~21.1 MB** |

Notes:
- Pyodide's stdlib `.zip` is already compressed — gzip does not shrink it further; the wasm drops 9.6 MB → 3.6 MB.
- `clang.wasm.gz` is 15.7 MB (not the ~1.5 MB an earlier estimate assumed); the C/C++ setup is ~21 MB all-in.
- First `Init` includes these downloads. A second worker on the same origin (hot HTTP cache) re-inits without re-downloading: Pyodide 3.5–3.8 s vs 12.2 s cold; Clang 0.5 s (assets hit cache).

## Timings (browser, real)

### Python (Pyodide worker)

| Metric | Value |
|---|---|
| Worker init (cold, incl. download) | 12.2 s |
| Worker init (warm cache) | 3.5–3.8 s |
| Cold run — 6 two-sum tests, fresh globals | 15–17 ms total |
| Warm run — same 6 tests | 10–11 ms total |
| stdin feeding (`input()` / readline) | works — output preserved with newlines and write order |
| Fresh globals per test | verified: `leak=42` in test 1 is undefined in test 2 |
| stdout capture | batched chunks joined — newlines/interleaving preserved |

### C / C++ (Clang WASI worker)

All runs use the same worker; compile+run is one `createCompiler(lang).run(code, input)` call. The runtime caches the compiled artifact for byte-identical source, so within one judge run only the first test pays compile cost.

| Metric | C | C++ |
|---|---|---|
| Runtime init (assets, first) | 0.5 s (shared) | 0.5 s |
| Second compiler init (C after C++) | ~0 ms (shared runtime) | — |
| Cold compile, `-O2` (stdio / iostream hello) | 67–84 ms | 5.2–6.0 s |
| Cold compile, `-O0` | 86 ms | 1.9–2.1 s |
| Cold compile, canonical two-sum (`-O0`) | 86 ms | 1.7 s |
| Warm compile (artifact cached, same source) | ~0 ms | 1–5 ms |
| Run (execute wasm artifact) | 2–7 ms | 2–17 ms |
| stdin | yes, handed once then closed | yes |
| stderr | survives WASI boundary (`boom-2\n`) | survives |
| non-zero exit code | survives (exit 3 returned) | survives |
| stdout/stderr interleave | preserved (`boom-2\nsum=11\n`) | preserved |
| CE diagnostics | file:line:col + caret line (e.g. `main.cpp:2:21: error: use of undeclared identifier 'nope'`) | same |

### Chosen defaults

- **Python**: `pyodide` 314.0.8 (only maintained option; 6.4 MB first download; runs are ~10–17 ms).
- **C/C++**: `@live-codes/clang-wasm` 0.3.0. `@yowasp/clang` was rejected: >99 MB unpacked (vs 21 MB compressed),
  and requires building our own compile→instantiate bridge. clang-wasm already returns stdout/stderr/exitCode/compileMs/runMs and keeps a per-source artifact cache.
- **C and C++ share one worker** and one runtime asset load (`createCompiler('c')` after `'cpp'` costs ~0 ms).
- **Compile flags**: `["-O0"]` for both. `-O2` costs 5–6 s for even trivial C++ (`<iostream>`); `-O0` keeps cold C++ compile at ~1.7–2 s while still catching real algorithmic TLEs (the judge's per-test limit is 5 s and applies to the run; compile is charged to the first test). C is fast either way.

## Kill strategy (decided)

- **Runaway programs are killed by the main thread with `Worker.terminate()`** after `timeMs` (5 s default) via a main-thread timer. The hot loop runs in the worker, so the tab never freezes; the main thread stays responsive (< ~100 ms of bookkeeping).
- **No SharedArrayBuffer / no COOP-COEP.** Enabling cross-origin isolation would require `Cross-Origin-Embedder-Policy: credentialless` and re-proving Clerk on `/learn` and `/sign-in`; we deliberately avoid that risk. Consequence: Pyodide's `setInterruptBuffer` is unavailable, so a TLE costs a worker respawn.
- **Cost of a TLE** (measured): next Run spawns a fresh worker and re-inits.
  - Python: ~3.5 s with hot cache (12 s on a cold cache), then the run proceeds normally — no page reload needed.
  - C/C++: ~0.5 s re-init + cold recompile (~1.7 s C++ at -O0).
  - The worker runtime keeps one warm instance per language (one Python worker, one Clang worker) disposed after 10 min idle.
- This is accepted: TLEs are rare and honest; the alternative (SAB interrupts) trades a hard-to-verify Clerk break for shaving a few seconds off an exceptional path.

## Offline / first-Run UX

- Worker assets are served same-origin from `public/pyodide/` and `public/clang/` (copied by `scripts/copy-runtime-assets.ts`).
- The judge caches the toolchain downloads in the Cache API (service worker registered in production builds) so a later offline Run works with cached toolchains.
- `navigator.connection?.saveData` is honoured: the setup card skips eager download hints and shows the one-time cost plainly.

## Probe artifacts (gitignored)

- `spike/judge-probe/server.mjs` — throwaway static host (gzip) used only for measurement.
- `spike/judge-probe/{py,clang}-probe.worker.mjs` → esbuild bundles → `.bundle.mjs`.
- `spike/judge-probe/main.mjs`, `run-probe.mjs`, `probe-out.json` — driver + raw output.
