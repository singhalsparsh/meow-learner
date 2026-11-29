import { createCompiler } from "@live-codes/clang-wasm";
import {
  STDERR_CAP_BYTES,
  STDERR_TRUNCATE_MARKER,
  STDOUT_CAP_BYTES,
  STDOUT_TRUNCATE_MARKER,
} from "./types";

/**
 * Clang worker (C/C++) — compile-once / run-per-test protocol on top of the
 * high-level createCompiler runtime (the only path proven reliable inside the
 * Turbopack production bundle).
 *
 *  prepare {lang, source, flags} → {type:'prepared', compiledId, compileMs, diagnostics?}
 *  run    {compiledId, stdin}    → {type:'result', stdout, stderr, exitCode, runMs}
 *
 * `compiledId` = hash(lang | source | flags | toolchain version). The compiler
 * instance caches the compiled artifact for byte-identical source, so prepare
 * performs the compile (with empty stdin, so programs that wait on input exit
 * at EOF) and every subsequent run of the same source skips compilation and
 * only executes. Globals/statics are fresh per run because each compiler.run()
 * instantiates the wasm module anew.
 *
 * Compile is never charged to the run budget: the main thread guards prepare
 * with its own 30s-cold/10s-warm budget and turns an overrun into CE
 * ("Compilation timed out …"), never TLE.
 */
const TOOLCHAIN_VERSION = "0.3.0";
const TOOLCHAIN_BASE = "/wasm/clang-v0.3.0/";

const compilers = {};
const preparedSources = {}; // compiledId -> { source, compileMs, diagnostics }

function cap(s, limit, marker) {
  if (s.length <= limit) return s;
  return s.slice(0, limit) + marker;
}

function fnv1a(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function compiledIdFor(lang, source, flags) {
  return fnv1a([lang, source, flags.join(","), TOOLCHAIN_VERSION].join("|"));
}

async function compilerFor(lang, onProgress) {
  if (!compilers[lang]) {
    compilers[lang] = await createCompiler(lang, {
      baseUrl: TOOLCHAIN_BASE,
      std: lang === "cpp" ? "gnu++17" : "gnu17",
      compileArgs: ["-O0"],
      onProgress,
    });
  }
  return compilers[lang];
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
        self.postMessage({ type: "progress", kind: "prepare", value });
      });
      self.postMessage({ type: "ready" });
    } catch (error) {
      self.postMessage({
        type: "warm-error",
        error: error instanceof Error ? error.message : String(error),
      });
    }
    return;
  }

  if (message.type === "prepare") {
    const flags = message.flags ?? ["-O0"];
    const compiledId = compiledIdFor(message.lang, message.source, flags);
    try {
      const compiler = await compilerFor(message.lang);
      // Prepare = compile once. Empty stdin ⇒ programs that block on input end
      // at EOF; the compile cost is paid here, never inside a test's run limit.
      const result = await compiler.run(message.source, "");
      const diagnostics = result.errors?.length ? result.errors.join("\n") : undefined;
      preparedSources[compiledId] = {
        source: message.source,
        compileMs: result.compileMs ?? 0,
        diagnostics,
      };
      self.postMessage({
        type: "prepared",
        compiledId,
        compileMs: result.compileMs ?? 0,
        diagnostics,
      });
    } catch (error) {
      self.postMessage({
        type: "prepared-error",
        error: error instanceof Error ? error.message : String(error),
      });
    }
    return;
  }

  if (message.type !== "run" || !message.request) return;

  const request = message.request;
  const entry = preparedSources[request.compiledId];
  const started = performance.now();

  if (!entry) {
    self.postMessage({
      type: "result",
      result: {
        stdout: "",
        stderr: "",
        exitCode: null,
        compileMs: 0,
        runMs: 0,
        timedOut: false,
        diagnostics: "prepared source missing — prepare again",
      },
    });
    return;
  }

  try {
    const compiler = await compilerFor(request.lang);
    const result = await compiler.run(entry.source, request.stdin);
    const diagnostics = result.errors?.length ? result.errors.join("\n") : undefined;
    self.postMessage({
      type: "result",
      result: {
        stdout: cap(result.stdout ?? "", STDOUT_CAP_BYTES, STDOUT_TRUNCATE_MARKER),
        stderr: cap(result.stderr ?? "", STDERR_CAP_BYTES, STDERR_TRUNCATE_MARKER),
        exitCode: result.exitCode ?? null,
        compileMs: entry.compileMs,
        runMs: result.runMs ?? Math.max(0, performance.now() - started - entry.compileMs),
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
        compileMs: entry.compileMs,
        runMs: performance.now() - started,
        timedOut: false,
        diagnostics: message,
      },
    });
  }
};
