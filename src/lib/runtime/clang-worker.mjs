import { createCompiler } from "@live-codes/clang-wasm";
import {
  STDERR_CAP_BYTES,
  STDERR_TRUNCATE_MARKER,
  STDOUT_CAP_BYTES,
  STDOUT_TRUNCATE_MARKER,
} from "./types";

/**
 * Clang worker — one per tab, serving both C ('c') and C++ ('cpp') from a
 * single shared runtime (the second language costs ~0 ms of extra asset load).
 * Assets load same-origin from /clang/ (vendored by
 * scripts/copy-runtime-assets.ts).
 *
 * Compile flags: -O0 (B0 — -O2 costs 5–6 s to compile even a trivial C++
 * program; -O0 keeps cold compile ~2–9 s). The runtime caches the compiled
 * artifact for byte-identical source, so once the judge pre-compiles a source
 * (see ensureCompiled) every test run is a ~millisecond artifact re-run.
 */
const compilers = {};

async function compilerFor(lang, onProgress) {
  if (!compilers[lang]) {
    compilers[lang] = await createCompiler(lang, {
      baseUrl: "/clang/",
      std: lang === "cpp" ? "gnu++17" : "gnu17",
      compileArgs: ["-O0"],
      onProgress,
    });
  }
  return compilers[lang];
}

function cap(s, limit, marker) {
  if (s.length <= limit) return s;
  return s.slice(0, limit) + marker;
}

self.onmessage = async (event) => {
  const message = event.data;

  if (message.type === "ping") {
    self.postMessage({ type: "pong" });
    return;
  }

  if (message.type === "warm") {
    try {
      await compilerFor(message.lang, (value) => {
        self.postMessage({ type: "progress", value });
      });
      self.postMessage({ type: "progress", value: 1 });
      self.postMessage({ type: "warm-done" });
    } catch (error) {
      self.postMessage({
        type: "warm-error",
        error: error instanceof Error ? error.message : String(error),
      });
    }
    return;
  }

  if (message.type !== "run" || !message.request) return;

  const request = message.request;
  const started = performance.now();
  try {
    const compiler = await compilerFor(request.lang);
    const { stdout, stderr, exitCode, errors, compileMs, runMs } = await compiler.run(
      request.source,
      request.stdin,
    );

    const diagnostics = errors?.length ? errors.join("\n") : undefined;

    self.postMessage({
      type: "result",
      result: {
        stdout: cap(stdout ?? "", STDOUT_CAP_BYTES, STDOUT_TRUNCATE_MARKER),
        stderr: cap(stderr ?? "", STDERR_CAP_BYTES, STDERR_TRUNCATE_MARKER),
        exitCode: exitCode ?? null,
        compileMs: compileMs ?? 0,
        runMs: runMs ?? Math.max(0, performance.now() - started - (compileMs ?? 0)),
        timedOut: false,
        diagnostics,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    self.postMessage({
      type: "result",
      result: {
        stdout: "",
        stderr: cap(message, STDERR_CAP_BYTES, STDERR_TRUNCATE_MARKER),
        exitCode: 1,
        compileMs: 0,
        runMs: performance.now() - started,
        timedOut: false,
        diagnostics: message,
      },
    });
  }
};
