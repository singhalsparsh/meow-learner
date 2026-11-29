import { loadPyodide } from "pyodide";
import {
  STDERR_CAP_BYTES,
  STDERR_TRUNCATE_MARKER,
  STDOUT_CAP_BYTES,
  STDOUT_TRUNCATE_MARKER,
} from "./types";

/**
 * Pyodide worker — same compile-once / run-per-test shape as the Clang worker
 * for symmetry. "Compile" for Python is a no-op (there is nothing to build);
 * `prepare` just records the source under a computed compiledId and `run`
 * executes it with fresh globals per test (module-level state cannot leak
 * between tests; imports stay warm in sys.modules).
 */
let pyodide = null;
const prepared = {}; // compiledId -> source

function fnv1a(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function compiledIdFor(source) {
  return fnv1a(`python|${source}`);
}

async function ensurePyodide() {
  if (!pyodide) {
    pyodide = await loadPyodide({ indexURL: "/pyodide/" });
  }
  return pyodide;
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
      self.postMessage({ type: "progress", kind: "prepare", value: 0.15 });
      await ensurePyodide();
      self.postMessage({ type: "progress", kind: "prepare", value: 1 });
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
    const py = await ensurePyodide();
    py.setStdout({ batched: (s) => stdout.push(s) });
    py.setStderr({ batched: (s) => stderr.push(s) });

    const code = [
      "import sys",
      "from io import StringIO",
      `sys.stdin = StringIO(${JSON.stringify(request.stdin)})`,
      "ns = {'__name__': '__main__'}",
      `exec(compile(${JSON.stringify(source)}, '<solution>', 'exec'), ns)`,
    ].join("\n");

    let runMs = 0;
    const runStart = performance.now();
    await py.runPythonAsync(code);
    runMs = performance.now() - runStart;

    self.postMessage({
      type: "result",
      result: {
        stdout: cap(stdout.join(""), STDOUT_CAP_BYTES, STDOUT_TRUNCATE_MARKER),
        stderr: cap(stderr.join(""), STDERR_CAP_BYTES, STDERR_TRUNCATE_MARKER),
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
        stdout: cap(stdout.join(""), STDOUT_CAP_BYTES, STDOUT_TRUNCATE_MARKER),
        stderr: cap(
          stderr.join("") + "\n" + errText,
          STDERR_CAP_BYTES,
          STDERR_TRUNCATE_MARKER,
        ),
        exitCode: 1,
        compileMs: 0,
        runMs: performance.now() - started,
        timedOut: false,
        diagnostics: errText,
      },
    });
  }
};
