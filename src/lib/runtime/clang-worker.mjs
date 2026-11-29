import {
  createToolchain,
  compilerDiagnostics,
  CLANG_DRIVER_DEFAULT_ARGS,
} from "@live-codes/clang-wasm/toolchain";
import {
  STDERR_CAP_BYTES,
  STDERR_TRUNCATE_MARKER,
  STDOUT_CAP_BYTES,
  STDOUT_TRUNCATE_MARKER,
} from "./types";

/**
 * Clang worker (C/C++) — compile-once / run-per-test protocol.
 *
 *  prepare {lang, source, flags} → {type:'prepared', compiledId, compileMs, diagnostics?}
 *  run    {compiledId, stdin}    → {type:'result', stdout, stderr, exitCode, runMs}
 *
 * `compiledId` is a hash of (lang, source, flags, toolchain version). The
 * compiled artifact is kept in worker memory, so a repeated Run/Submit on an
 * unchanged source compiles zero times. Each `run` executes the artifact by
 * instantiating the wasm module fresh (execute()) — globals, statics and the
 * malloc heap never leak between tests. Re-instantiation is milliseconds.
 *
 * The compile step is never charged to the run budget (B2 contract): time
 * limits apply to `run` only. The main thread guards `prepare` with its own
 * budget and turns an overrun into CE ("Compilation timed out…"), never TLE.
 */
const TOOLCHAIN_VERSION = "0.3.0";

const toolchains = {};
const artifacts = {}; // compiledId -> { artifact, compileMs, diagnostics }

function cap(s, limit, marker) {
  if (s.length <= limit) return s;
  return s.slice(0, limit) + marker;
}

function makeStdin(input) {
  if (!input || input.length === 0) return () => null;
  let sent = false;
  return () => {
    if (sent) return null;
    sent = true;
    return input;
  };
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

async function ensureToolchain(lang, onProgress) {
  if (!toolchains[lang]) {
    toolchains[lang] = await createToolchain({
      baseUrl: "/clang/",
      onProgress,
    });
  }
  return toolchains[lang];
}

async function prepare(lang, source, flags) {
  const compiledId = compiledIdFor(lang, source, flags);
  if (artifacts[compiledId]) return artifacts[compiledId];

  const tc = await ensureToolchain(lang);
  const t0 = performance.now();
  const compiled = await tc.lock(() =>
    tc.captureCompilerOutput(() =>
      tc.runtime.compileArtifact(source, {
        language: lang,
        fileName: lang === "cpp" ? "main.cpp" : "main.c",
        compileArgs: [
          ...CLANG_DRIVER_DEFAULT_ARGS,
          `-std=${lang === "cpp" ? "gnu++17" : "gnu17"}`,
          ...flags,
        ],
      }),
    ),
  );
  const compileMs = performance.now() - t0;

  if (compiled.error) {
    const errors = compilerDiagnostics(compiled.raw);
    if (!errors.length) errors.push(String(compiled.error?.message ?? compiled.error));
    artifacts[compiledId] = { lang, artifact: null, compileMs, diagnostics: errors.join("\n") };
    return artifacts[compiledId];
  }

  artifacts[compiledId] = { lang, artifact: compiled.result, compileMs, diagnostics: undefined };
  return artifacts[compiledId];
}

self.onmessage = async (event) => {
  const message = event.data;

  if (message.type === "ping") {
    self.postMessage({ type: "pong" });
    return;
  }

  if (message.type === "warm") {
    try {
      await ensureToolchain(message.lang, (value) => {
        self.postMessage({ type: "progress", value });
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
    try {
      const entry = await prepare(message.lang, message.source, message.flags ?? ["-O0"]);
      self.postMessage({
        type: "prepared",
        compiledId: compiledIdFor(message.lang, message.source, message.flags ?? ["-O0"]),
        compileMs: entry.compileMs,
        diagnostics: entry.diagnostics,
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
  const entry = artifacts[request.compiledId];
  const started = performance.now();

  if (!entry || !entry.artifact) {
    self.postMessage({
      type: "result",
      result: {
        stdout: "",
        stderr: "",
        exitCode: null,
        compileMs: entry?.compileMs ?? 0,
        runMs: 0,
        timedOut: false,
        diagnostics: entry?.diagnostics ?? "compiled artifact missing — prepare again",
      },
    });
    return;
  }

  try {
    const tc = toolchains[entry.lang];
    const stdout = [];
    const stderr = [];
    const runStart = performance.now();
    const res = await tc.execute(entry.artifact, {
      args: [],
      stdin: makeStdin(request.stdin),
      stdout: (chunk) => stdout.push(chunk),
      stderr: (chunk) => stderr.push(chunk),
    });
    const runMs = performance.now() - runStart;

    self.postMessage({
      type: "result",
      result: {
        stdout: cap(stdout.join(""), STDOUT_CAP_BYTES, STDOUT_TRUNCATE_MARKER),
        stderr: cap(stderr.join(""), STDERR_CAP_BYTES, STDERR_TRUNCATE_MARKER),
        exitCode: res.exitCode ?? null,
        compileMs: entry.compileMs,
        runMs,
        timedOut: false,
        diagnostics: undefined,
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
