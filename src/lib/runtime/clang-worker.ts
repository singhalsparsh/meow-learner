/// <reference lib="webworker" />
import { createCompiler } from "@live-codes/clang-wasm";
import { STDOUT_CAP_BYTES, STDOUT_TRUNCATE_MARKER } from "./types";

export interface WorkerRunRequest {
  lang: "c" | "cpp";
  source: string;
  stdin: string;
}

type Compiler = Awaited<ReturnType<typeof createCompiler>>;

/**
 * Clang worker — one per tab, serving both C (lang 'c') and C++ ('cpp').
 * Assets are loaded same-origin from /clang/ (vendored by
 * scripts/copy-runtime-assets.ts); the main thread enforces hard time kills
 * via Worker.terminate().
 */
const compilers: { c?: Compiler; cpp?: Compiler } = {};

async function compilerFor(lang: "c" | "cpp", onProgress?: (v: number) => void): Promise<Compiler> {
  if (!compilers[lang]) {
    compilers[lang] = await createCompiler(lang, {
      baseUrl: "/clang/",
      std: lang === "cpp" ? "gnu++17" : "gnu17",
      compileArgs: ["-O2"],
      onProgress,
    });
  }
  return compilers[lang]!;
}

self.onmessage = async (event: MessageEvent) => {
  const message = event.data as
    | { type: "ping" }
    | { type: "warm"; lang: "c" | "cpp" }
    | { type: "run"; request: WorkerRunRequest };

  if (message.type === "ping") {
    (self as unknown as Worker).postMessage({ type: "pong" });
    return;
  }

  if (message.type === "warm") {
    try {
      await compilerFor(message.lang, (value) => {
        (self as unknown as Worker).postMessage({ type: "progress", value });
      });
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
    const compiler = await compilerFor(request.lang);
    const compileStart = performance.now();
    const { stdout, stderr, exitCode, errors } = await compiler.run(
      request.source,
      request.stdin,
    );
    const compileMs = performance.now() - compileStart;

    let out = stdout ?? "";
    if (out.length > STDOUT_CAP_BYTES) {
      out = out.slice(0, STDOUT_CAP_BYTES) + STDOUT_TRUNCATE_MARKER;
    }

    const hasCompileError = (errors?.length ?? 0) > 0;

    (self as unknown as Worker).postMessage({
      type: "result",
      result: {
        stdout: out,
        stderr: stderr ?? "",
        exitCode: exitCode ?? (hasCompileError ? 1 : 0),
        compileMs,
        runMs: 0,
        timedOut: false,
        diagnostics: errors?.length ? errors.join("\n") : undefined,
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
