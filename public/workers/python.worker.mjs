/* ESM worker for the Python runtime (Pyodide). Served as a static asset
 * (public/workers/python.worker.mjs) — no bundler involved; pyodide is
 * imported from the same-origin /pyodide/ files directly.
 *
 * Protocol (same shape for all languages):
 *   warm   → progress {kind:'prepare'} → ready
 *   prepare {lang, source} → prepared {compiledId, compileMs}
 *   run    {compiledId, stdin} → result {stdout, stderr, exitCode, compileMs, runMs}
 */
import { loadPyodide } from "/pyodide/pyodide.mjs";

const STDERR_CAP = 32 * 1024;
const STDOUT_CAP = 64 * 1024;
const STDERR_MARKER = "\n… [stderr truncated at 32 KB]";
const STDOUT_MARKER = "\n… [output truncated at 64 KB]";

let pyodide = null;
const prepared = {};

function fnv1a(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}
function compiledIdFor(source) {
  return fnv1a("python|" + source);
}
function cap(s, limit, marker) {
  if (s.length <= limit) return s;
  return s.slice(0, limit) + marker;
}
async function ensurePyodide() {
  if (!pyodide) pyodide = await loadPyodide({ indexURL: "/pyodide/" });
  return pyodide;
}

self.onmessage = async (event) => {
  const message = event.data;
  if (message.type === "ping") {
    self.postMessage({ type: "pong" });
    return;
  }
  if (message.type === "warm") {
    try {
      self.postMessage({ type: "progress", kind: "prepare", value: 0.05 });
      const py = await ensurePyodide();
      self.postMessage({ type: "progress", kind: "prepare", value: 0.9 });
      await py.runPythonAsync("1+1");
      self.postMessage({ type: "progress", kind: "prepare", value: 1 });
      self.postMessage({ type: "ready" });
    } catch (error) {
      self.postMessage({ type: "warm-error", error: error instanceof Error ? error.message : String(error) });
    }
    return;
  }
  if (message.type === "prepare") {
    const compiledId = compiledIdFor(message.source);
    prepared[compiledId] = message.source;
    self.postMessage({ type: "prepared", compiledId, compileMs: 0 });
    return;
  }
  if (message.type !== "run" || !message.request) return;

  const request = message.request;
  const source = prepared[request.compiledId];
  const started = performance.now();
  const stdout = [];
  const stderr = [];

  if (source === undefined) {
    self.postMessage({ type: "result", result: { stdout: "", stderr: "", exitCode: null, compileMs: 0, runMs: 0, timedOut: false, diagnostics: "prepared source missing — prepare again" } });
    return;
  }

  try {
    const py = await ensurePyodide();
    py.setStdout({ batched: (s) => stdout.push(s) });
    py.setStderr({ batched: (s) => stderr.push(s) });
    const code = [
      "import sys",
      "from io import StringIO",
      "sys.stdin = StringIO(" + JSON.stringify(request.stdin) + ")",
      "ns = {'__name__': '__main__'}",
      "exec(compile(" + JSON.stringify(source) + ", '<solution>', 'exec'), ns)",
    ].join("\n");
    const runStart = performance.now();
    await py.runPythonAsync(code);
    const runMs = performance.now() - runStart;
    self.postMessage({
      type: "result",
      result: {
        stdout: cap(stdout.join(""), STDOUT_CAP, STDOUT_MARKER),
        stderr: cap(stderr.join(""), STDERR_CAP, STDERR_MARKER),
        exitCode: 0,
        compileMs: 0,
        runMs,
        timedOut: false,
        diagnostics: undefined,
      },
    });
  } catch (error) {
    const errText = error instanceof Error ? error.message : String(error);
    self.postMessage({
      type: "result",
      result: {
        stdout: cap(stdout.join(""), STDOUT_CAP, STDOUT_MARKER),
        stderr: cap(stderr.join("") + "\n" + errText, STDERR_CAP, STDERR_MARKER),
        exitCode: 1,
        compileMs: 0,
        runMs: performance.now() - started,
        timedOut: false,
        diagnostics: errText,
      },
    });
  }
};
