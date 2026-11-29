/**
 * Phase 3 §2 — WebLLM engine adapter (real).
 *
 * Lazy only: nothing here is in the initial bundle; `ensureEngine()` is called
 * only after the user explicitly wakes Mochi. If WebGPU / the web-llm model
 * download is unavailable, we throw EngineUnavailable and the tutor falls back
 * to TutorMode 'static'. The model lives upstream on Hugging Face (MLC
 * prebuilt artifacts from the pinned web-llm manifest), never on our origin.
 */
export interface LLMChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface LLMGenerateOptions {
  maxTokens: number;
  temperature: number;
  topP: number;
  stop: string[];
}

export interface LLMEngine {
  generate(
    messages: LLMChatMessage[],
    options: LLMGenerateOptions,
    onToken?: (delta: string) => void,
  ): Promise<string>;
  interrupt(): void;
  unload(): Promise<void>;
  /** The exact model id loaded from the web-llm manifest. */
  modelId: string;
}

export class EngineUnavailable extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EngineUnavailable";
  }
}

export interface EngineProgress {
  progress: number; // 0..1
  loadedBytes: number;
  totalBytes: number;
  speedBps: number;
}

const IDLE_UNLOAD_MS = 10 * 60 * 1000;

let engine: LLMEngine | null = null;
let enginePromise: Promise<LLMEngine> | null = null;
let idleTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleIdleUnload() {
  if (idleTimer !== null) clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    void engine?.unload().finally(() => {
      engine = null;
      enginePromise = null;
    });
  }, IDLE_UNLOAD_MS);
}

interface ModelEntry {
  model?: string;
  model_id?: string;
  model_lib?: string;
}

/**
 * Upstream hosts allowed for model bytes. Weights/shards come from Hugging
 * Face; the compiled wasm library comes from MLC's official binary host. Our
 * server never downloads, proxies or re-hosts any of it.
 */
function isAllowedUpstreamHost(url: string): boolean {
  try {
    const hostname = new URL(url).hostname;
    if (hostname === "huggingface.co" || hostname.endsWith(".huggingface.co")) {
      return true;
    }
    if (hostname === "raw.githubusercontent.com") {
      return url.includes("/mlc-ai/binary-mlc-llm-libs/");
    }
    return false;
  } catch {
    return false;
  }
}

function assertUpstreamOnly(entry: ModelEntry): void {
  const urls = [entry.model_lib].filter((u): u is string => Boolean(u));
  for (const url of urls) {
    if (!isAllowedUpstreamHost(url)) {
      throw new EngineUnavailable(`Refusing non-upstream model URL: ${url}`);
    }
  }
}

const DEEPSEEK_1_5B: ModelEntry = {
  model: "https://huggingface.co/mlc-ai/DeepSeek-R1-Distill-Qwen-1.5B-q4f16_1-MLC",
  model_id: "DeepSeek-R1-Distill-Qwen-1.5B-q4f16_1-MLC",
  model_lib:
    "https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/main/web-llm-models/v0_2_87/base/DeepSeek-R1-Distill-Qwen-1.5B-q4f16_1_cs1k-webgpu.wasm",
};

function pickModelEntry(list: readonly ModelEntry[]): ModelEntry {
  // Hard pin: DeepSeek-R1-Distill-Qwen-1.5B (q4f16_1) only. If the manifest
  // does not ship it, use our explicitly pinned upstream record — never a
  // smaller fallback.
  const found = list.find((m) =>
    String(m.model ?? "").includes("DeepSeek-R1-Distill-Qwen-1.5B-q4f16_1-MLC"),
  );
  return found ?? DEEPSEEK_1_5B;
}

function withTimeout<T>(promise: Promise<T>, ms: number, onTimeout: () => never): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(onTimeout());
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

const ENGINE_INIT_TIMEOUT_MS = 120_000;
const GENERATION_TIMEOUT_MS = 60_000;

async function createEngine(onProgress?: (p: EngineProgress) => void): Promise<LLMEngine> {
  const { CreateWebWorkerMLCEngine, prebuiltAppConfig } = await import("@mlc-ai/web-llm");
  // Static classic worker (bundled via esbuild to public/workers/llm.worker.js)
  // — avoids Turbopack worker-bundling quirks entirely.
  const worker = new Worker("/workers/llm.worker.js");
  const manifest = prebuiltAppConfig as unknown as { model_list?: ModelEntry[] };
  const entry = pickModelEntry(manifest.model_list ?? []);
  assertUpstreamOnly(entry);

  // Preflight the wasm library so a missing upstream artifact fails loudly and
  // clearly instead of a cryptic Cache.add("Request failed") error.
  if (entry.model_lib) {
    try {
      const head = await fetch(entry.model_lib, { method: "HEAD" });
      if (!head.ok) {
        throw new EngineUnavailable(
          `DeepSeek-R1-1.5B webgpu library is not published by MLC for this web-llm build (HTTP ${head.status}). ` +
            `No fallback is used; the model can't load until this artifact exists upstream.`,
        );
      }
    } catch (error) {
      if (error instanceof EngineUnavailable) throw error;
      // transient network failure during preflight — let the real load attempt
      // report it with its own error.
    }
  }

  let lastLoaded = 0;
  let lastAt = 0;
  const handle = await withTimeout(
    CreateWebWorkerMLCEngine(worker, String(entry.model_id ?? entry.model), {
      appConfig: { model_list: [entry] as never },
      initProgressCallback: (report: { progress?: number; loaded?: number; total?: number }) => {
        const now = performance.now();
        const loaded = report.loaded ?? 0;
        const speedBps =
          lastAt > 0 && now > lastAt ? ((loaded - lastLoaded) / ((now - lastAt) / 1000)) : 0;
        lastLoaded = loaded;
        lastAt = now;
        onProgress?.({
          progress: report.progress ?? (report.total ? loaded / report.total : 0),
          loadedBytes: loaded,
          totalBytes: report.total ?? 0,
          speedBps: Math.max(0, speedBps),
        });
      },
    } as never),
    ENGINE_INIT_TIMEOUT_MS,
    () => {
      worker.terminate();
      throw new EngineUnavailable(
        `Model download timed out after ${ENGINE_INIT_TIMEOUT_MS / 1000}s — check the network/GPU.`,
      );
    },
  );

  const complete = async (messages: LLMChatMessage[], options: LLMGenerateOptions) => {
    const response = await handle.chat.completions.create({
      messages: messages as never,
      temperature: options.temperature,
      top_p: options.topP,
      max_tokens: options.maxTokens,
      stop: options.stop,
    } as never);
    return (response.choices?.[0]?.message?.content as string | undefined) ?? "";
  };

  return {
    modelId: String(entry.model_id ?? entry.model),
    async generate(messages, options, onToken) {
      const run = async () => {
        if (onToken) {
          let acc = "";
          const stream = (await handle.chat.completions.create({
            messages: messages as never,
            temperature: options.temperature,
            top_p: options.topP,
            max_tokens: options.maxTokens,
            stop: options.stop,
            stream: true,
          } as never)) as unknown as AsyncIterable<{
            choices?: Array<{ delta?: { content?: string } }>;
          }>;
          for await (const chunk of stream) {
            const delta = chunk.choices?.[0]?.delta?.content ?? "";
            if (delta) {
              acc += delta;
              onToken(delta);
            }
          }
          return acc;
        }
        return complete(messages, options);
      };
      return withTimeout(
        run(),
        GENERATION_TIMEOUT_MS,
        () => {
          handle.interruptGenerate();
          throw new EngineUnavailable(
            `Generation timed out after ${GENERATION_TIMEOUT_MS / 1000}s.`,
          );
        },
      );
    },
    interrupt() {
      handle.interruptGenerate();
    },
    async unload() {
      try {
        await handle.unload();
      } finally {
        worker.terminate();
      }
    },
  };
}

/** Lazily create/reuse the engine. Throws EngineUnavailable on any failure. */
export async function ensureEngine(options?: { onProgress?: (p: EngineProgress) => void }): Promise<LLMEngine> {
  if (engine) return engine;
  if (enginePromise) return enginePromise;
  enginePromise = createEngine(options?.onProgress)
    .then((created) => {
      engine = created;
      scheduleIdleUnload();
      return created;
    })
    .catch((error) => {
      enginePromise = null;
      throw new EngineUnavailable(error instanceof Error ? error.message : String(error));
    });
  return enginePromise;
}

export function getEngine(): LLMEngine | null {
  return engine;
}

export function interruptEngine(): void {
  engine?.interrupt();
}
