import { loadPyodide } from "pyodide";
import {
  STDERR_CAP_BYTES,
  STDERR_TRUNCATE_MARKER,
  STDOUT_CAP_BYTES,
  STDOUT_TRUNCATE_MARKER,
} from "./types";

let pyodide = null;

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
      self.postMessage({ type: "progress", value: 0.15 });
      await ensurePyodide();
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
  const stdout = [];
  const stderr = [];
  console.info("[judge:worker:run-start] python");
  try {
    const py = await ensurePyodide();
    py.setStdout({ batched: (s) => stdout.push(s) });
    py.setStderr({ batched: (s) => stderr.push(s) });

    // Fresh namespace per run: user module-level state cannot leak between
    // tests. `__name__` is '__main__' so `if __name__ == "__main__"` guards
    // in the starter style keep working.
    const code = [
      "import sys",
      "from io import StringIO",
      `sys.stdin = StringIO(${JSON.stringify(request.stdin)})`,
      "ns = {'__name__': '__main__'}",
      `exec(compile(${JSON.stringify(request.source)}, '<solution>', 'exec'), ns)`,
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
