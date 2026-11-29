/* Classic worker for the C/C++ runtime (Clang/WASI via @live-codes). Loaded
 * as static assets (public/workers/clang.worker.js + clang-toolchain.global.js)
 * — no bundler involved.
 *
 * Protocol (same shape for all languages):
 *   warm   → progress {kind:'prepare'} → ready
 *   prepare {lang, source, flags} → prepared {compiledId, compileMs, diagnostics?}
 *   run    {compiledId, stdin} → result {stdout, stderr, exitCode, compileMs, runMs}
 */
importScripts("/workers/clang-toolchain.global.js");

const TOOLCHAIN_VERSION = "0.3.0";
// Phase 3 Task 0: the toolchain ships from upstream (jsDelivr npm CDN, exact
// pinned version) — our origin serves zero compiler bytes. On-device caching
// under our Cache-API key will be wired via src/lib/assets/registry.ts.
const TOOLCHAIN_BASE = "https://cdn.jsdelivr.net/npm/@live-codes/clang-wasm@0.3.0/assets/";
const STDERR_CAP = 32 * 1024;
const STDOUT_CAP = 64 * 1024;
const STDERR_MARKER = "\n… [stderr truncated at 32 KB]";
const STDOUT_MARKER = "\n… [output truncated at 64 KB]";

const toolchains = {};
const artifacts = {};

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
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}
function compiledIdFor(lang, source, flags) {
  return fnv1a([lang, source, flags.join(","), TOOLCHAIN_VERSION].join("|"));
}
async function ensureToolchain(lang) {
  if (!toolchains[lang]) {
    toolchains[lang] = await self.clangWasmToolchain.createToolchain({
      baseUrl: TOOLCHAIN_BASE,
      onProgress: (value) => self.postMessage({ type: "progress", kind: "prepare", value }),
    });
  }
  return toolchains[lang];
}
async function prepare(lang, source, flags) {
  const compiledId = compiledIdFor(lang, source, flags);
  if (artifacts[compiledId]) return artifacts[compiledId];
  const tc = await ensureToolchain(lang);
  const t0 = performance.now();
  // The raw toolchain expects clang's language token: 'C' or 'CPP'.
  const compilerLanguage = lang === "cpp" ? "CPP" : "C";
  const compiled = await tc.lock(() =>
    tc.captureCompilerOutput(() =>
      tc.runtime.compileArtifact(source, {
        language: compilerLanguage,
        fileName: lang === "cpp" ? "main.cpp" : "main.c",
        compileArgs: ["-std=" + (lang === "cpp" ? "gnu++17" : "gnu17"), "-O0"].concat(flags),
      }),
    ),
  );
  const compileMs = performance.now() - t0;
  if (compiled.error) {
    const errors = (compiled.raw || "")
      .replace(/\u001b\[[0-9;]*[A-Za-z]/g, "")
      .split(/\r?\n/)
      .map((l) => l.replace(/\s+$/, ""))
      .filter((l) => l && !/^\s*>/.test(l) && !/^done\.?\s*$/.test(l));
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
      await ensureToolchain(message.lang);
      self.postMessage({ type: "progress", kind: "prepare", value: 1 });
      self.postMessage({ type: "ready" });
    } catch (error) {
      self.postMessage({ type: "warm-error", error: error instanceof Error ? error.message : String(error) });
    }
    return;
  }
  if (message.type === "prepare") {
    const flags = message.flags ?? ["-O0"];
    const compiledId = compiledIdFor(message.lang, message.source, flags);
    try {
      const entry = await prepare(message.lang, message.source, flags);
      self.postMessage({ type: "prepared", compiledId, compileMs: entry.compileMs, diagnostics: entry.diagnostics });
    } catch (error) {
      self.postMessage({ type: "prepared-error", error: error instanceof Error ? error.message : String(error) });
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
      stdout: (c) => stdout.push(c),
      stderr: (c) => stderr.push(c),
    });
    const runMs = performance.now() - runStart;
    self.postMessage({
      type: "result",
      result: {
        stdout: cap(stdout.join(""), STDOUT_CAP, STDOUT_MARKER),
        stderr: cap(stderr.join(""), STDERR_CAP, STDERR_MARKER),
        exitCode: res.exitCode ?? null,
        compileMs: entry.compileMs,
        runMs,
        timedOut: false,
        diagnostics: undefined,
      },
    });
  } catch (error) {
    const text = error instanceof Error ? error.message : String(error);
    self.postMessage({
      type: "result",
      result: {
        stdout: "",
        stderr: cap(text, STDERR_CAP, STDERR_MARKER),
        exitCode: 1,
        compileMs: entry.compileMs,
        runMs: performance.now() - started,
        timedOut: false,
        diagnostics: text,
      },
    });
  }
};
