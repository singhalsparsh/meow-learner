/**
 * Phase 3 §2 — WebLLM engine adapter.
 *
 * Lazy only: nothing here is in the initial bundle; `ensureEngine()` is called
 * only after the user explicitly wakes Mochi. If WebGPU / the web-llm package
 * / the model download is unavailable, we throw EngineUnavailable and the tutor
 * falls back to TutorMode 'static'. The model lives upstream on Hugging Face
 * (MLC prebuilt artifacts, pinned commit), never on our origin.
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
  generate(messages: LLMChatMessage[], options: LLMGenerateOptions): Promise<string>;
  interrupt(): void;
  unload(): Promise<void>;
}

export class EngineUnavailable extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EngineUnavailable";
  }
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

async function createEngine(): Promise<LLMEngine> {
  const { CreateWebWorkerMLCEngine } = await import("@mlc-ai/web-llm");
  const worker = new Worker(new URL("./llm.worker.mjs", import.meta.url));
  const engineHandle = new CreateWebWorkerMLCEngine(worker, {
    model_list: [
      {
        model: "Qwen2.5-0.5B-Instruct-q4f16_1-MLC",
        model_id: "Qwen2.5-0.5B-Instruct-q4f16_1-MLC",
        model_lib:
          "https://huggingface.co/mlc-ai/Qwen2.5-0.5B-Instruct-q4f16_1-MLC/resolve/<commit-sha>/Qwen2.5-0.5B-Instruct-q4f16_1.wasm",
        // weight shards are discovered by WebLLM from the same HF repo's
        // ndarray-cache.json (also pinned to <commit-sha>).
      },
    ],
  });

  return {
    async generate(messages, options) {
      return engineHandle.generate(messages, {
        temperature: options.temperature,
        top_p: options.topP,
        max_tokens: options.maxTokens,
        stop: options.stop,
        stream_interval: 30,
      });
    },
    interrupt() {
      engineHandle.interruptGenerate();
    },
    async unload() {
      await engineHandle.unload();
      worker.terminate();
    },
  };
}

/** Lazily create/reuse the engine. Throws EngineUnavailable on any failure. */
export async function ensureEngine(): Promise<LLMEngine> {
  if (engine) return engine;
  if (enginePromise) return enginePromise;
  enginePromise = createEngine()
    .then((created) => {
      engine = created;
      scheduleIdleUnload();
      return created;
    })
    .catch((error) => {
      enginePromise = null;
      throw new EngineUnavailable(
        error instanceof Error ? error.message : String(error),
      );
    });
  return enginePromise;
}

export function getEngine(): LLMEngine | null {
  return engine;
}

export function interruptEngine(): void {
  engine?.interrupt();
}
