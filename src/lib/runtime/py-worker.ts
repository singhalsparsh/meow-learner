/// <reference lib="webworker" />
import { loadPyodide, type PyodideInterface } from "pyodide";
import { STDOUT_CAP_BYTES, STDOUT_TRUNCATE_MARKER } from "./types";

export interface WorkerRunRequest {
  source: string; // combined harness + user code
  stdin: string;
}

/**
 * Pyodide worker — one per tab, reused across runs. Runs `source` with the
 * given stdin (injected via StringIO so `input()` works under pyodide's
 * `__name__ == "__main__"` eval). Compile/run time is measured here; a hard
 * time kill is enforced on the main thread via Worker.terminate().
 */
let pyodide: PyodideInterface | null = null;

async function ensurePyodide(): Promise<PyodideInterface> {
  if (!pyodide) {
    pyodide = await loadPyodide({ indexURL: "/pyodide/" });
  }
  return pyodide;
}

self.onmessage = async (event: MessageEvent) => {
  const message = event.data as
    | { type: "ping" }
    | { type: "warm" }
    | { type: "run"; request: WorkerRunRequest };

  if (message.type === "ping") {
    (self as unknown as Worker).postMessage({ type: "pong" });
    return;
  }

  if (message.type === "warm") {
    try {
      await ensurePyodide();
      (self as unknown as Worker).postMessage({ type: "warm-done" });
    } catch (error) {
      (self as unknown as Worker).postMessage({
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
    const py = await ensurePyodide();
    const stdout: string[] = [];
    py.setStdout({ batched: (s: string) => stdout.push(s) });

    const injected = `import sys\nfrom io import StringIO\nsys.stdin = StringIO(${JSON.stringify(request.stdin)})\n${request.source}`;

    let runMs = 0;
    const runStart = performance.now();
    await py.runPythonAsync(injected);
    runMs = performance.now() - runStart;

    let out = stdout.join("");
    if (out.length > STDOUT_CAP_BYTES) {
      out = out.slice(0, STDOUT_CAP_BYTES) + STDOUT_TRUNCATE_MARKER;
    }

    (self as unknown as Worker).postMessage({
      type: "result",
      result: {
        stdout: out,
        stderr: "",
        exitCode: 0,
        compileMs: 0,
        runMs,
        timedOut: false,
        diagnostics: undefined,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    (self as unknown as Worker).postMessage({
      type: "result",
      result: {
        stdout: "",
        stderr: message,
        exitCode: 1,
        compileMs: 0,
        runMs: performance.now() - started,
        timedOut: false,
        diagnostics: message,
      },
    });
  }
};
