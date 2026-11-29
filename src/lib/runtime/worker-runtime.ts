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

const IDLE_DISPOSE_MS = 10 * 60 * 1000;
const COMPILE_TIMEOUT_MS = 60_000;

interface WorkerSlot {
  worker: Worker | null;
  busy: Promise<unknown> | null;
  warm: Promise<void> | null;
  lastUsedAt: number;
}

const slots: Partial<Record<Lang, WorkerSlot>> = {};
const lastCompiled: Partial<Record<Lang, string>> = {};

function slotFor(lang: Lang): WorkerSlot {
  let slot = slots[lang];
  if (!slot) {
    slot = { worker: null, busy: null, warm: null, lastUsedAt: 0 };
    slots[lang] = slot;
  }
  return slot;
}

function spawn(lang: Lang): Worker {
  // Literal new Worker(new URL(...)) so Turbopack bundles the worker into a
  // real JS chunk (a URL-only reference would emit a .ts media asset, which
  // the server mime-types as video/mp2t and module loading fails).
  switch (lang) {
    case "python":
      return new Worker(new URL("./py-worker.mjs", import.meta.url), { type: "module" });
    case "c":
    case "cpp":
      return new Worker(new URL("./clang-worker.mjs", import.meta.url), { type: "module" });
  }
}

/**
 * Warm the runtime for `lang` (C/C++ download+instantiate the clang assets;
 * python loads pyodide). Emits progress 0→1. Resolves when ready.
 * Idempotent: concurrent callers share one warm-up.
 */
export function warmWorker(lang: Lang, onProgress?: (value: number) => void): Promise<void> {
  const slot = slotFor(lang);
  if (slot.worker && slot.warm) return slot.warm;
  if (slot.warm) return slot.warm;
  if (slot.worker) {
    slot.warm = Promise.resolve();
    return slot.warm;
  }

  const worker = spawn(lang);
  slot.worker = worker;
  slot.lastUsedAt = Date.now();

  const done = new Promise<void>((resolve, reject) => {
    const onProgressMsg = (event: MessageEvent) => {
      const data = event.data as { type?: string; value?: number };
      if (data.type === "progress") {
        onProgress?.(data.value ?? 0);
      }
    };
    worker.addEventListener("message", onProgressMsg);
    worker.addEventListener("error", (event) => {
      slot.worker = null;
      slot.warm = null;
      reject(event.error ?? new Error("worker error"));
    });
    worker.postMessage({ type: "warm", lang });
    const checkReady = (event: MessageEvent) => {
      const data = event.data as { type?: string; error?: string };
      if (data.type === "warm-done") {
        worker.removeEventListener("message", onProgressMsg);
        worker.removeEventListener("message", checkReady);
        resolve();
      } else if (data.type === "warm-error") {
        worker.removeEventListener("message", onProgressMsg);
        worker.removeEventListener("message", checkReady);
        slot.worker = null;
        slot.warm = null;
        reject(new Error(data.error ?? "warm failed"));
      }
    };
    worker.addEventListener("message", checkReady);
  });

  slot.warm = done.finally(() => {
    slot.warm = null;
  });
  return slot.warm;
}

/**
 * Send one run message to a worker and wait for `result`. Enforces a hard kill
 * on the main thread: when `timeMs` elapses the worker is terminated and
 * recreated on the next request (the measured TLE cost — see
 * docs/runtime-numbers.md).
 */
function runWorker(lang: Lang, request: WorkerRunRequest, timeMs: number): Promise<RawRun> {
  const slot = slotFor(lang);

  const execute = (): Promise<RawRun> => {
    let worker = slot.worker;
    if (!worker) {
      worker = spawn(lang);
      slot.worker = worker;
    }
    slot.lastUsedAt = Date.now();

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
        console.info("[judge:run:result]", lang, JSON.stringify(data.result?.stdout ?? "").slice(0, 40));
        resolve(
          data.result ?? {
            stdout: "",
            stderr: "no result",
            exitCode: 1,
            compileMs: 0,
            runMs: 0,
            timedOut: false,
          },
        );
      };

      const onError = (event: ErrorEvent) => {
        if (settled) return;
        settled = true;
        cleanup();
        slot.busy = null;
        slot.worker = null;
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
        console.info("[judge:run:kill]", lang, timeMs);
        resolve({ stdout: "", stderr: "", exitCode: null, compileMs: 0, runMs: timeMs, timedOut: true });
      }, timeMs);

      console.info("[judge:run:post]", lang, timeMs);
      worker.postMessage({ type: "run", request });
    });
  };

  const pending = slot.busy ?? Promise.resolve();
  const run = pending.then(execute, execute);
  slot.busy = run;
  return run;
}

/** Run a single test in the worker for `lang`. */
export function runInWorker(lang: Lang, request: WorkerRunRequest, timeMs: number): Promise<RawRun> {
  return runWorker(lang, request, timeMs);
}

/** Did we already pre-compile this exact source for `lang`? */
export function isCompiled(lang: Lang, source: string): boolean {
  return lastCompiled[lang] === source;
}

/** Forget the compiled state (e.g. after a hard kill wiped the worker). */
export function markCompileDirty(lang: Lang): void {
  lastCompiled[lang] = undefined;
}

/**
 * Ensure a C/C++ source is compiled before the tests run. We trigger the
 * compilation with a dry run on empty stdin under a generous (60 s) timeout —
 * the clang runtime caches the artifact for byte-identical source, so every
 * real test then runs the cached artifact and stays inside the per-test time
 * limit. A dry run that itself times out (a program that loops forever before
 * reading input) just leaves the worker killed; the tests then report honest
 * TLEs.
 */
export async function ensureCompiled(lang: Lang, source: string): Promise<void> {
  if (lang === "python" || lastCompiled[lang] === source) return;
  console.info("[judge:precompile:start]", lang);
  const t0 = Date.now();
  const result = await runInWorker(lang, { lang, source, stdin: "" }, COMPILE_TIMEOUT_MS);
  console.info("[judge:precompile:end]", lang, Date.now() - t0, "timedOut=", result.timedOut, "diag=", Boolean(result.diagnostics));
  if (!result.timedOut) {
    lastCompiled[lang] = source;
  }
}

/** Dispose idle workers (kept warm across the session, released after 10 min). */
export function disposeIdleWorkers(now = Date.now()): void {
  for (const lang of Object.keys(slots) as Lang[]) {
    const slot = slots[lang]!;
    if (slot.worker && now - slot.lastUsedAt > IDLE_DISPOSE_MS) {
      slot.worker.terminate();
      slot.worker = null;
      slot.busy = null;
      slot.warm = null;
    }
  }
}

if (typeof window !== "undefined") {
  window.setInterval(() => disposeIdleWorkers(), 60_000);
}
