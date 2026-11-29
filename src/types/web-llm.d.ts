/**
 * Minimal ambient declarations for @mlc-ai/web-llm. The package is installed on
 * devices that actually run the model (it is not a build-time dependency);
 * the engine imports it lazily and degrades to TutorMode 'static' when it is
 * absent or WebGPU is unavailable.
 */
declare module "@mlc-ai/web-llm" {
  export interface ChatMessage {
    role: string;
    content: string;
  }

  export interface GenerateOptions {
    temperature?: number;
    top_p?: number;
    max_tokens?: number;
    stop?: string[];
    stream_interval?: number;
  }

  export interface MLCEngineInterface {
    generate(
      messages: ChatMessage[],
      options?: GenerateOptions,
    ): Promise<string>;
    interruptGenerate(): void;
    unload(): Promise<void>;
    getMaxStorageUsage?(): Promise<number>;
  }

  export class CreateWebWorkerMLCEngine implements MLCEngineInterface {
    constructor(
      worker: Worker,
      appConfig: unknown,
      engineConfig?: unknown,
    );
    generate(messages: ChatMessage[], options?: GenerateOptions): Promise<string>;
    interruptGenerate(): void;
    unload(): Promise<void>;
    static reload(...args: unknown[]): Promise<unknown>;
  }
}
