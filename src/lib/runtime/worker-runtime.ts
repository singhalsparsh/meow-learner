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

/** Result of the compile-once step (Defect 1 contract). */
export interface PreparedRun {
  compiledId: string;
  compileMs: number;
  diagnostics?: string;
  /** Set when the compile budget was exceeded or the worker died. */
  error?: string;
}

const IDLE_DISPOSE_MS = 10 * 60 * 1000;
const WARM_TIMEOUT_MS = 20_000;
const WARM_COLD_TIMEOUT_MS = 120_000;
const COMPILE_COLD_TIMEOUT_MS = 60_000;
const COMPILE_WARM_TIMEOUT_MS = 10_000;

export interface WarmProgress {
  kind: "download" | "prepare";
  value?: number;
  loadedBytes?: number;
  totalBytes?: number;
}

interface WorkerSlot {
  worker: Worker | null;
  busy: Promise<unknown> | null;
  warm: Promise<void> | null;
  lastUsedAt: number;
  generation: number;
}

const slots: Partial<Record<Lang, WorkerSlot>> = {};
const lastCompiled: Partial<Record<Lang, string>> = {};
const lastPreparedAt: Partial<Record<Lang, number>> = {};
const lastWarmedAt: Partial<Record<Lang, number>> = {};

function slotFor(lang: Lang): WorkerSlot {
  let slot = slots[lang];
  if (!slot) {
    slot = { worker: null, busy: null, warm: null, lastUsedAt: 0, generation: 0 };
    slots[lang] = slot;
  }
  return slot;
}

function spawn(lang: Lang): Worker {
  // Static classic workers under public/workers/ — no Turbopack bundling, one
  // code path in dev and prod, served as real JavaScript.
  switch (lang) {
    case "python":
      return new Worker("/workers/python.worker.mjs", { type: "module" });
    case "c":
    case "cpp":
      return new Worker("/workers/clang.worker.js");
  }
}

/**
 * Warm the runtime for `lang` (C/C++ download+instantiate the clang assets;
 * python loads pyodide). Emits progress 0→1. Resolves when the worker sends an
 * explicit {type:'ready'} handshake. Idempotent: concurrent callers share one
 * warm-up, and a worker is only ever spawned once per slot — a second request
 * reuses it (no StrictMode/HMR double-spawn).
 */
export function warmWorker(lang: Lang, onProgress?: (progress: WarmProgress) => void): Promise<void> {
  const slot = slotFor(lang);
  if (slot.worker && slot.warm) return slot.warm;
  if (slot.warm) return slot.warm;
  if (slot.worker) {
    slot.warm = Promise.resolve();
    return slot.warm;
  }

  const worker = spawn(lang);
  slot.worker = worker;
  slot.generation += 1;
  slot.lastUsedAt = Date.now();
  console.info("[judge:spawn]", lang, "gen=", slot.generation);

  // Cold init (first load of a language) downloads the runtime assets and can
  // take well over 20s (pyodide cold measured ~12–18s); warm re-init after an
  // idle dispose is fast. Budget accordingly so a cold load isn't killed.
  const cold = !lastWarmedAt[lang];
  const warmTimeoutMs = cold ? WARM_COLD_TIMEOUT_MS : WARM_TIMEOUT_MS;

  const done = new Promise<void>((resolve, reject) => {
    const watchdog: ReturnType<typeof setTimeout> | null = setTimeout(() => {
      cleanup();
      slot.worker?.terminate();
      slot.worker = null;
      slot.warm = null;
      reject(new Error(`runtime init timed out after ${Math.round(warmTimeoutMs / 1000)}s`));
    }, warmTimeoutMs);

    const cleanup = () => {
      if (watchdog !== null) clearTimeout(watchdog);
      worker.removeEventListener("message", onMessage);
      worker.removeEventListener("error", onError);
      worker.removeEventListener("messageerror", onMessageError);
    };

    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; kind?: "download" | "prepare"; value?: number; loadedBytes?: number; totalBytes?: number; error?: string };
      if (data.type === "progress") {
        console.info("[judge:warm:progress]", lang, data.kind ?? "prepare", data.value ?? "", data.loadedBytes ?? "", data.totalBytes ?? "");
        onProgress?.({
          kind: data.kind ?? "prepare",
          value: data.value,
          loadedBytes: data.loadedBytes,
          totalBytes: data.totalBytes,
        });
        return;
      }
      if (data.type === "ready") {
        cleanup();
        lastWarmedAt[lang] = Date.now();
        resolve();
        return;
      }
      if (data.type === "warm-error") {
        cleanup();
        slot.worker = null;
        slot.warm = null;
        reject(new Error(data.error ?? "warm failed"));
      }
    };

    const onError = (event: ErrorEvent) => {
      cleanup();
      slot.worker = null;
      slot.warm = null;
      reject(event.error ?? new Error("worker error"));
    };

    const onMessageError = () => {
      cleanup();
      slot.worker = null;
      slot.warm = null;
      reject(new Error("worker message deserialization failed"));
    };

    worker.addEventListener("message", onMessage);
    worker.addEventListener("error", onError);
    worker.addEventListener("messageerror", onMessageError);
    worker.postMessage({ type: "warm", lang });
  });

  slot.warm = done.finally(() => {
    slot.warm = null;
  });
  return slot.warm;
}

/**
 * Generic request/response against a worker with a hard main-thread kill.
 * `expect` selects the reply message type; a timeout terminates the worker and
 * calls `onTimeout` (the caller decides what the timeout means — run vs
 * compile budget).
 */
function requestWorker<T>(
  lang: Lang,
  payload: { type: string; expect: string; args: Record<string, unknown> },
  timeMs: number,
  onTimeout: () => T,
): Promise<T> {
  const slot = slotFor(lang);

  const execute = (): Promise<T> => {
    let worker = slot.worker;
    if (!worker) {
      worker = spawn(lang);
      slot.worker = worker;
      slot.generation += 1;
      console.info("[judge:spawn]", lang, "gen=", slot.generation);
    }
    slot.lastUsedAt = Date.now();

    return new Promise<T>((resolve) => {
      let settled = false;
      let timer: ReturnType<typeof setTimeout> | null = null;

      const cleanup = () => {
        if (timer !== null) clearTimeout(timer);
        worker.removeEventListener("message", onMessage);
        worker.removeEventListener("error", onError);
        worker.removeEventListener("messageerror", onMessageError);
      };

      const onMessage = (event: MessageEvent) => {
        const data = event.data as { type?: string; result?: T };
        if (data.type !== payload.expect) return;
        if (settled) return;
        settled = true;
        cleanup();
        slot.busy = null;
        // 'result' replies carry the payload under `result`; other reply types
        // (prepared, compile-result) ARE the payload.
        resolve(payload.expect === "result" ? (data.result as T) : (data as unknown as T));
      };

      const onError = () => {
        if (settled) return;
        settled = true;
        cleanup();
        slot.busy = null;
        slot.worker = null;
        resolve(onTimeout());
      };

      const onMessageError = () => {
        if (settled) return;
        settled = true;
        cleanup();
        slot.busy = null;
        slot.worker = null;
        resolve(onTimeout());
      };

      worker.addEventListener("message", onMessage);
      worker.addEventListener("error", onError);
      worker.addEventListener("messageerror", onMessageError);

      timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        worker.terminate();
        slot.worker = null;
        slot.busy = null;
        resolve(onTimeout());
      }, timeMs);

      worker.postMessage({ type: payload.type, ...payload.args });
    });
  };

  const pending = slot.busy ?? Promise.resolve();
  const run = pending.then(execute, execute);
  slot.busy = run;
  return run as Promise<T>;
}

/** Run one test against a prepared artifact (run-only budget). */
export function runInWorker(lang: Lang, compiledId: string, stdin: string, timeMs: number): Promise<RawRun> {
  return requestWorker<RawRun>(
    lang,
    { type: "run", expect: "result", args: { request: { compiledId, stdin } } },
    timeMs,
    () => ({
      stdout: "",
      stderr: "",
      exitCode: null,
      compileMs: 0,
      runMs: timeMs,
      timedOut: true,
    }),
  );
}

/**
 * Compile-once step. Budget: 30 s cold (first compile for a language),
 * 10 s warm. A compile that exceeds its budget is reported as `error` — the
 * judge turns it into CE, never TLE.
 */
export function prepareInWorker(lang: Lang, source: string, flags: readonly string[] = ["-O0"]): Promise<PreparedRun> {
  const cold = !lastPreparedAt[lang];
  const budget = cold ? COMPILE_COLD_TIMEOUT_MS : COMPILE_WARM_TIMEOUT_MS;
  const started = Date.now();
  return requestWorker<PreparedRun>(
    lang,
    { type: "prepare", expect: "prepared", args: { lang, source, flags: [...flags] } },
    budget,
    () => ({
      compiledId: "",
      compileMs: Date.now() - started,
      error: `Compilation timed out after ${Math.round(budget / 1000)}s`,
    }),
  ).then((result) => {
    if ((result as { error?: string }).error) {
      // worker or network failure — keep the error visible
      return { compiledId: "", compileMs: result.compileMs ?? 0, error: (result as { error: string }).error };
    }
    lastPreparedAt[lang] = Date.now();
    return result;
  });
}

/** Are we compiled up to date for `lang`? */
export function isCompiled(lang: Lang, source: string): boolean {
  return lastCompiled[lang] === source;
}

/** Forget the compiled state (e.g. after a hard kill wiped the worker). */
export function markCompileDirty(lang: Lang): void {
  lastCompiled[lang] = undefined;
  delete lastPreparedAt[lang];
}

/**
 * Convenience for the store: ensure a source is prepared, caching the
 * compiledId per language+source so repeated Run/Submit compile zero times.
 */
export async function ensurePrepared(
  lang: Lang,
  source: string,
  flags: readonly string[] = ["-O0"],
): Promise<PreparedRun> {
  if (lastCompiled[lang] === source) {
    return { compiledId: lastCompiled[lang]!, compileMs: 0 };
  }
  const prepared = await prepareInWorker(lang, source, flags);
  if (!prepared.error && prepared.compiledId) {
    lastCompiled[lang] = prepared.compiledId;
  }
  return prepared;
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
