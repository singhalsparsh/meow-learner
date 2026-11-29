import type { Lang } from "./types";

/**
 * Raw worker result — the verdict is derived by the judge, not the worker.
 */
export interface RawRun {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  compileMs: number;
  runMs: number;
  timedOut: boolean;
  diagnostics?: string;
}

interface WorkerRunRequest {
  lang: Lang;
  source: string;
  stdin: string;
}

const WORKER_URLS: Record<Lang, string> = {
  python: new URL("./py-worker.ts", import.meta.url).toString(),
  c: new URL("./clang-worker.ts", import.meta.url).toString(),
  cpp: new URL("./clang-worker.ts", import.meta.url).toString(),
};

interface WorkerSlot {
  worker: Worker | null;
  busy: Promise<unknown> | null;
}

const slots: Partial<Record<Lang, WorkerSlot>> = {};

function slotFor(lang: Lang): WorkerSlot {
  let slot = slots[lang];
  if (!slot) {
    slot = { worker: null, busy: null };
    slots[lang] = slot;
  }
  return slot;
}

function spawn(lang: Lang): Worker {
  const worker = new Worker(WORKER_URLS[lang]!, { type: "module" });
  return worker;
}

/**
 * Warm the runtime for `lang` (C/C++ download+instantiate the clang assets;
 * python loads pyodide). Emits progress 0→1. Resolves when ready.
 */
export function warmWorker(lang: Lang, onProgress?: (value: number) => void): Promise<void> {
  const slot = slotFor(lang);
  if (slot.worker) return Promise.resolve();

  const worker = spawn(lang);
  slot.worker = worker;

  const done = new Promise<void>((resolve, reject) => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; value?: number; error?: string };
      if (data.type === "progress") {
        onProgress?.(data.value ?? 0);
      }
    };
    worker.addEventListener("message", onMessage);
    worker.addEventListener("error", (event) => reject(event.error ?? new Error("worker error")));
    worker.postMessage({ type: "warm", lang });
    const checkReady = (event: MessageEvent) => {
      const data = event.data as { type?: string; error?: string };
      if (data.type === "warm-done") {
        worker.removeEventListener("message", checkReady);
        resolve();
      } else if (data.type === "warm-error") {
        worker.removeEventListener("message", checkReady);
        reject(new Error(data.error ?? "warm failed"));
      }
    };
    worker.addEventListener("message", checkReady);
  });

  return done;
}

/**
 * Run a single test in the worker for `lang`. A hard kill is enforced on the
 * main thread: when `timeMs` elapses the worker is terminated and recreated on
 * the next request (Python/Clang re-init ~2.4 s is the TLE cost).
 */
export function runInWorker(lang: Lang, request: WorkerRunRequest, timeMs: number): Promise<RawRun> {
  const slot = slotFor(lang);

  const execute = (): Promise<RawRun> => {
    let worker = slot.worker;
    if (!worker) {
      worker = spawn(lang);
      slot.worker = worker;
    }

    return new Promise<RawRun>((resolve) => {
      let settled = false;
      let timer: ReturnType<typeof setTimeout> | null = null;

      const cleanup = () => {
        if (timer !== null) clearTimeout(timer);
        worker.removeEventListener("message", onResult);
        worker.removeEventListener("error", onError);
      };

      const onResult = (event: MessageEvent) => {
        const data = event.data as { type?: string; result?: RawRun };
        if (data.type !== "result") return;
        if (settled) return;
        settled = true;
        cleanup();
        slot.busy = null;
        resolve(data.result ?? { stdout: "", stderr: "no result", exitCode: 1, compileMs: 0, runMs: 0, timedOut: false });
      };

      const onError = (event: ErrorEvent) => {
        if (settled) return;
        settled = true;
        cleanup();
        slot.busy = null;
        resolve({
          stdout: "",
          stderr: event.error?.message ?? "worker crashed",
          exitCode: 1,
          compileMs: 0,
          runMs: 0,
          timedOut: false,
        });
      };

      worker.addEventListener("message", onResult);
      worker.addEventListener("error", onError);

      timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        worker.terminate();
        slot.worker = null;
        slot.busy = null;
        resolve({ stdout: "", stderr: "", exitCode: null, compileMs: 0, runMs: timeMs, timedOut: true });
      }, timeMs);

      worker.postMessage({ type: "run", request });
    });
  };

  const pending = slot.busy ?? Promise.resolve();
  const run = pending.then(execute, execute);
  slot.busy = run;
  return run;
}
